-- Meet Expert — the whole backend, as PostgreSQL
--
-- Paste this into the Supabase SQL editor to set up a fresh project, or run it against
-- any PostgreSQL 15 or newer that has the shims in tests/harness.sql.
--
-- Two rules hold everywhere below, and tests/test_policies.py checks both on a real
-- PostgreSQL:
--
--   1. Nothing a signed-in user sends can be trusted. Anyone can read the app's anon key
--      out of the bundle and talk to the database directly, so every rule that matters is
--      written here and not in the app.
--   2. A table with row level security switched on and no policy is not locked down, it is
--      broken: nobody can read or write it at all.

create extension if not exists "pgcrypto";

-- 1. Users / Profiles
create table if not exists public.users (
  id uuid primary key references auth.users (id) on delete cascade,
  first_name text not null default 'Unknown',
  last_name text not null default 'Unknown',
  dob date,
  company_name text,
  occupation text,
  bio text,
  location text,
  availability text,
  profile_picture_url text,
  is_expert boolean not null default false,
  expert_since timestamptz,
  is_verified boolean not null default false,
  is_admin boolean not null default false,
  has_onboarded boolean not null default false,
  coins integer not null default 50,
  chat_subscription_bdt integer not null default 50,
  rating numeric(3, 2) not null default 0,
  total_reviews integer not null default 0,
  score integer not null default 0,
  rank text not null default 'Bronze',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 2. Skills & Interests Taxonomy
create table if not exists public.skills (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists public.interests (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table if not exists public.user_skills (
  user_id uuid not null references public.users (id) on delete cascade,
  skill_id uuid not null references public.skills (id) on delete cascade,
  primary key (user_id, skill_id)
);

create table if not exists public.user_interests (
  user_id uuid not null references public.users (id) on delete cascade,
  interest_id uuid not null references public.interests (id) on delete cascade,
  primary key (user_id, interest_id)
);

-- 3. Mentoring Events
create table if not exists public.events (
  id uuid primary key default gen_random_uuid(),
  creator_id uuid not null references public.users (id) on delete cascade,
  title text not null,
  description text,
  location text,
  latitude double precision,
  longitude double precision,
  start_at timestamptz not null,
  end_at timestamptz,
  cover_url text,
  created_at timestamptz not null default now()
);

-- 4. Chat Requests, Rooms & Messages
create table if not exists public.chat_rooms (
  id uuid primary key default gen_random_uuid(),
  participant_a uuid not null references public.users (id) on delete cascade,
  participant_b uuid not null references public.users (id) on delete cascade,
  last_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (participant_a, participant_b)
);

create table if not exists public.chat_requests (
  id bigint generated always as identity primary key,
  requester_id uuid not null references public.users (id) on delete cascade,
  expert_id uuid not null references public.users (id) on delete cascade,
  plan text,
  status text not null default 'pending' check (status in ('pending', 'accepted', 'rejected', 'canceled')),
  room_id uuid references public.chat_rooms (id) on delete set null,
  created_at timestamptz not null default now()
);

create unique index if not exists chat_requests_unique_pending
  on public.chat_requests (requester_id, expert_id)
  where status = 'pending';

create table if not exists public.chat_messages (
  id bigint generated always as identity primary key,
  room_id uuid not null references public.chat_rooms (id) on delete cascade,
  sender_id uuid not null references public.users (id) on delete cascade,
  content text not null,
  created_at timestamptz not null default now()
);

-- 5. Notifications
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users (id) on delete cascade,
  actor_id uuid references public.users (id) on delete set null,
  type text not null default 'system',
  message text not null,
  is_read boolean not null default false,
  created_at timestamptz not null default now()
);

-- 6. Reviews & Complaints
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  reviewer_id uuid not null references public.users (id) on delete cascade,
  expert_id uuid not null references public.users (id) on delete cascade,
  rating integer not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users (id) on delete cascade,
  room_id uuid references public.chat_rooms (id) on delete set null,
  reason text not null,
  details text,
  status text not null default 'pending' check (status in ('pending', 'resolved', 'rejected')),
  created_at timestamptz not null default now()
);

-- 7. Expert Verification Requests
create table if not exists public.verification_requests (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  full_name text,
  document_url text,
  nid_image_path text,
  live_image_path text,
  doc_image_path text,
  decided_by uuid references public.users (id) on delete set null,
  decided_at timestamptz,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);


-- Storage buckets (make these in the Supabase dashboard, under Storage):
--   profiles           user pictures, public
--   event-covers       event pictures, public
--   verification-docs  identity documents. Keep this one private and read it with signed
--                      URLs: it holds photographs of people's ID cards.

-- ============================================================================
-- Who is asking
-- ============================================================================

-- Used by the policies below. It has to be "security definer" so that reading the admin
-- flag is not itself subject to the policies on that table.
create or replace function public.is_admin() returns boolean
  language sql stable security definer set search_path = public as $$
  select coalesce((select u.is_admin from public.users u where u.id = auth.uid()), false)
$$;

create or replace function public.shares_room(room uuid) returns boolean
  language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from public.chat_rooms r
    where r.id = room and auth.uid() in (r.participant_a, r.participant_b)
  )
$$;

-- ============================================================================
-- What a user may change about themselves
-- ============================================================================
-- A policy can say which rows may be updated, but not which columns, so the columns are
-- handled by the grant below. Without it, "update your own row" means a user can set
-- their own is_admin, is_verified, coins and rating, which is what version 1 allowed.

revoke update on public.users from anon, authenticated;
grant update (
  first_name, last_name, dob, company_name, occupation, bio, location, availability,
  profile_picture_url, is_expert, expert_since, has_onboarded, chat_subscription_bdt,
  has_onboarded, updated_at
) on public.users to authenticated;

-- ============================================================================
-- Coins
-- ============================================================================
-- The balance is never written by the app. It goes up through this one function, which
-- decides the size of a top-up itself, so the price list cannot be argued with.

create table if not exists public.coin_packages (
  id text primary key,
  coins integer not null check (coins > 0),
  price_usd numeric(6, 2) not null check (price_usd > 0),
  label text not null
);

insert into public.coin_packages (id, coins, price_usd, label) values
  ('starter', 100, 1.99, 'Starter'),
  ('popular', 500, 4.99, 'Popular'),
  ('pro', 1000, 8.99, 'Pro')
on conflict (id) do update set coins = excluded.coins, price_usd = excluded.price_usd, label = excluded.label;

create table if not exists public.coin_ledger (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.users (id) on delete cascade,
  change integer not null,
  reason text not null,
  package_id text references public.coin_packages (id),
  created_at timestamptz not null default now()
);

-- NOTE: no money changes hands here. Wire a real payment provider up to this function
-- (check its webhook signature, then call add_coins) before taking anybody's money.
create or replace function public.add_coins(package text) returns integer
  language plpgsql security definer set search_path = public as $$
declare
  buying public.coin_packages%rowtype;
  now_has integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  select * into buying from public.coin_packages where id = package;
  if not found then
    raise exception 'there is no package called %', package;
  end if;
  update public.users set coins = coins + buying.coins, updated_at = now()
    where id = auth.uid() returning coins into now_has;
  insert into public.coin_ledger (user_id, change, reason, package_id)
    values (auth.uid(), buying.coins, 'top-up', buying.id);
  return now_has;
end $$;

create or replace function public.spend_coins(amount integer, why text) returns integer
  language plpgsql security definer set search_path = public as $$
declare
  left_over integer;
begin
  if auth.uid() is null then
    raise exception 'not signed in';
  end if;
  if amount is null or amount <= 0 then
    raise exception 'amount must be above zero';
  end if;
  update public.users set coins = coins - amount, updated_at = now()
    where id = auth.uid() and coins >= amount returning coins into left_over;
  if not found then
    raise exception 'not enough coins';
  end if;
  insert into public.coin_ledger (user_id, change, reason) values (auth.uid(), -amount, why);
  return left_over;
end $$;

-- ============================================================================
-- Becoming a verified expert
-- ============================================================================
-- Version 1 had the admin screen write is_verified straight into the users table. Nothing
-- stopped an ordinary user doing the same, and nothing let a real admin do it either,
-- because no policy allowed it. Both go through this function now.

create or replace function public.decide_verification(request bigint, decision text) returns void
  language plpgsql security definer set search_path = public as $$
declare
  whose uuid;
begin
  if not public.is_admin() then
    raise exception 'only an admin may decide a verification request';
  end if;
  if decision not in ('approved', 'rejected') then
    raise exception 'decision must be approved or rejected';
  end if;
  update public.verification_requests
    set status = decision, decided_by = auth.uid(), decided_at = now()
    where id = request returning user_id into whose;
  if not found then
    raise exception 'no such request';
  end if;
  if decision = 'approved' then
    update public.users set is_verified = true, updated_at = now() where id = whose;
  end if;
end $$;

create or replace function public.decide_report(report uuid, decision text) returns void
  language plpgsql security definer set search_path = public as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin may decide a report';
  end if;
  if decision not in ('resolved', 'rejected') then
    raise exception 'decision must be resolved or rejected';
  end if;
  update public.reports set status = decision where id = report;
  if not found then
    raise exception 'no such report';
  end if;
end $$;

-- ============================================================================
-- Ratings, kept by the database
-- ============================================================================
-- An expert's rating is worked out from the reviews, not sent by whoever is looking.

create or replace function public.recount_rating() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  whose uuid := coalesce(new.expert_id, old.expert_id);
begin
  update public.users u set
    rating = coalesce((select round(avg(r.rating)::numeric, 2) from public.reviews r where r.expert_id = whose), 0),
    total_reviews = (select count(*) from public.reviews r where r.expert_id = whose),
    updated_at = now()
  where u.id = whose;
  return null;
end $$;

drop trigger if exists reviews_recount_rating on public.reviews;
create trigger reviews_recount_rating
  after insert or update or delete on public.reviews
  for each row execute function public.recount_rating();

-- ============================================================================
-- Notifications, also kept by the database
-- ============================================================================
-- Nobody may write a notification into somebody else's list by hand, so the events that
-- should produce one do it themselves.

create or replace function public.tell(who uuid, about text, kind text, actor uuid) returns void
  language sql security definer set search_path = public as $$
  insert into public.notifications (user_id, actor_id, type, message)
  select who, actor, kind, about where who is distinct from actor
$$;

create or replace function public.notify_chat_request() returns trigger
  language plpgsql security definer set search_path = public as $$
declare
  asker text;
begin
  select coalesce(first_name, 'Someone') || ' ' || coalesce(last_name, '') into asker
    from public.users where id = new.requester_id;
  if tg_op = 'INSERT' then
    perform public.tell(new.expert_id, trim(asker) || ' would like to chat with you.', 'chat_request', new.requester_id);
  elsif new.status is distinct from old.status and new.status in ('accepted', 'rejected') then
    perform public.tell(new.requester_id, 'Your chat request was ' || new.status || '.', 'chat_request', new.expert_id);
  end if;
  return null;
end $$;

drop trigger if exists chat_requests_notify on public.chat_requests;
create trigger chat_requests_notify
  after insert or update on public.chat_requests
  for each row execute function public.notify_chat_request();

create or replace function public.touch_room() returns trigger
  language plpgsql security definer set search_path = public as $$
begin
  update public.chat_rooms set last_message_at = new.created_at where id = new.room_id;
  return null;
end $$;

drop trigger if exists chat_messages_touch_room on public.chat_messages;
create trigger chat_messages_touch_room
  after insert on public.chat_messages
  for each row execute function public.touch_room();

-- ============================================================================
-- Row level security
-- ============================================================================

alter table public.users enable row level security;
alter table public.skills enable row level security;
alter table public.interests enable row level security;
alter table public.user_skills enable row level security;
alter table public.user_interests enable row level security;
alter table public.events enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.chat_requests enable row level security;
alter table public.chat_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.verification_requests enable row level security;
alter table public.coin_packages enable row level security;
alter table public.coin_ledger enable row level security;

-- Profiles
drop policy if exists "Profiles are viewable by authenticated users" on public.users;
create policy "Anyone signed in can read profiles"
  on public.users for select to authenticated using (true);
drop policy if exists "Users can update own profile" on public.users;
create policy "A user may edit their own profile"
  on public.users for update to authenticated
  using (auth.uid() = id) with check (auth.uid() = id);
drop policy if exists "Users can insert own profile" on public.users;
create policy "A user may create their own profile"
  on public.users for insert to authenticated with check (auth.uid() = id);

-- The taxonomy: everyone reads it, onboarding adds to it, nobody changes it
create policy "Anyone signed in can read the skill list"
  on public.skills for select to authenticated using (true);
create policy "Anyone signed in can add a skill"
  on public.skills for insert to authenticated with check (true);
create policy "Anyone signed in can read the interest list"
  on public.interests for select to authenticated using (true);
create policy "Anyone signed in can add an interest"
  on public.interests for insert to authenticated with check (true);

create policy "Anyone signed in can see who has which skill"
  on public.user_skills for select to authenticated using (true);
create policy "A user may set their own skills"
  on public.user_skills for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "Anyone signed in can see who has which interest"
  on public.user_interests for select to authenticated using (true);
create policy "A user may set their own interests"
  on public.user_interests for all to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Events
drop policy if exists "Events are viewable by authenticated users" on public.events;
create policy "Anyone signed in can read events"
  on public.events for select to authenticated using (true);
drop policy if exists "Authenticated users can create events" on public.events;
create policy "A user may create an event"
  on public.events for insert to authenticated with check (auth.uid() = creator_id);
create policy "Whoever made an event may change it"
  on public.events for update to authenticated
  using (auth.uid() = creator_id) with check (auth.uid() = creator_id);
create policy "Whoever made an event may delete it"
  on public.events for delete to authenticated using (auth.uid() = creator_id);

-- Chats
drop policy if exists "Participants can read chat rooms" on public.chat_rooms;
create policy "The two people in a room can read it"
  on public.chat_rooms for select to authenticated
  using (auth.uid() in (participant_a, participant_b));
drop policy if exists "Participants can create chat rooms" on public.chat_rooms;
create policy "A room must include whoever makes it"
  on public.chat_rooms for insert to authenticated
  with check (auth.uid() in (participant_a, participant_b));
create policy "The two people in a room may touch it"
  on public.chat_rooms for update to authenticated
  using (auth.uid() in (participant_a, participant_b))
  with check (auth.uid() in (participant_a, participant_b));

drop policy if exists "Users can view own chat requests" on public.chat_requests;
create policy "Both sides of a request can read it"
  on public.chat_requests for select to authenticated
  using (auth.uid() in (requester_id, expert_id));
drop policy if exists "Users can create chat requests" on public.chat_requests;
create policy "A request must come from whoever sends it"
  on public.chat_requests for insert to authenticated with check (auth.uid() = requester_id);
drop policy if exists "Experts can update incoming requests" on public.chat_requests;
create policy "The expert answers the request"
  on public.chat_requests for update to authenticated
  using (auth.uid() = expert_id) with check (auth.uid() = expert_id);
create policy "Whoever asked may take it back"
  on public.chat_requests for delete to authenticated using (auth.uid() = requester_id);

-- Messages. Version 1 switched row level security on here and wrote no policy at all,
-- so nobody could read or send anything and the chat simply did not work.
create policy "Only the two people in a room can read its messages"
  on public.chat_messages for select to authenticated using (public.shares_room(room_id));
create policy "A message must come from somebody in the room, under their own name"
  on public.chat_messages for insert to authenticated
  with check (public.shares_room(room_id) and auth.uid() = sender_id);

-- Notifications: read and mark as read, nothing else. The triggers above write them.
drop policy if exists "Users can read own notifications" on public.notifications;
create policy "A user reads their own notifications"
  on public.notifications for select to authenticated using (auth.uid() = user_id);
drop policy if exists "Users can update own notifications" on public.notifications;
create policy "A user marks their own notifications as read"
  on public.notifications for update to authenticated
  using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- Reviews
drop policy if exists "Reviews are viewable by authenticated users" on public.reviews;
create policy "Anyone signed in can read reviews"
  on public.reviews for select to authenticated using (true);
drop policy if exists "Users can create reviews" on public.reviews;
create policy "A review must come from whoever writes it"
  on public.reviews for insert to authenticated
  with check (auth.uid() = reviewer_id and auth.uid() <> expert_id);
create policy "A user may edit their own review"
  on public.reviews for update to authenticated
  using (auth.uid() = reviewer_id) with check (auth.uid() = reviewer_id);
create policy "A user may take their own review back"
  on public.reviews for delete to authenticated using (auth.uid() = reviewer_id);

-- Reports
drop policy if exists "Users can submit reports" on public.reports;
create policy "A report must come from whoever makes it"
  on public.reports for insert to authenticated with check (auth.uid() = reporter_id);
create policy "A user sees their own reports, an admin sees them all"
  on public.reports for select to authenticated
  using (auth.uid() = reporter_id or public.is_admin());

-- Verification requests
drop policy if exists "Users can submit verification requests" on public.verification_requests;
create policy "A request must come from whoever makes it"
  on public.verification_requests for insert to authenticated with check (auth.uid() = user_id);
drop policy if exists "Users can view own verification requests" on public.verification_requests;
create policy "A user sees their own requests, an admin sees them all"
  on public.verification_requests for select to authenticated
  using (auth.uid() = user_id or public.is_admin());

-- Coins
create policy "Anyone signed in can read the price list"
  on public.coin_packages for select to authenticated using (true);
create policy "A user sees their own coin history"
  on public.coin_ledger for select to authenticated using (auth.uid() = user_id);

-- The two functions that hand out or take coins are the only way the balance moves, so
-- nothing is granted on the column itself.
revoke all on function public.add_coins(text), public.spend_coins(integer, text),
  public.decide_verification(bigint, text), public.decide_report(uuid, text), public.tell(uuid, text, text, uuid) from public, anon;
grant execute on function public.add_coins(text), public.spend_coins(integer, text),
  public.decide_verification(bigint, text), public.decide_report(uuid, text) to authenticated;
grant execute on function public.is_admin(), public.shares_room(uuid) to authenticated;
