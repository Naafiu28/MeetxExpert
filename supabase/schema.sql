-- Meet Expert — Supabase PostgreSQL Schema
-- Run this in Supabase SQL Editor to bootstrap a fresh backend instance.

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
  sender_id text not null,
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
  nid_image_path text not null,
  live_image_path text not null,
  doc_image_path text,
  status text not null default 'pending' check (status in ('pending', 'approved', 'rejected')),
  created_at timestamptz not null default now()
);

-- Storage Buckets (create in Supabase Dashboard -> Storage, set Public as needed):
--   - profiles           (user avatars)
--   - event-covers       (event cover images)
--   - verification-docs  (admin-restricted KYC documents; prefer signed URLs in production)

-- Enable Row Level Security (adjust policies for your deployment)
alter table public.users enable row level security;
alter table public.events enable row level security;
alter table public.chat_rooms enable row level security;
alter table public.chat_requests enable row level security;
alter table public.chat_messages enable row level security;
alter table public.notifications enable row level security;
alter table public.reviews enable row level security;
alter table public.reports enable row level security;
alter table public.verification_requests enable row level security;

-- Sample baseline RLS policies
create policy "Profiles are viewable by authenticated users"
  on public.users for select to authenticated using (true);
create policy "Users can update own profile"
  on public.users for update to authenticated using (auth.uid() = id);
create policy "Users can insert own profile"
  on public.users for insert to authenticated with check (auth.uid() = id);

create policy "Events are viewable by authenticated users"
  on public.events for select to authenticated using (true);
create policy "Authenticated users can create events"
  on public.events for insert to authenticated with check (auth.uid() = creator_id);

create policy "Participants can read chat rooms"
  on public.chat_rooms for select to authenticated
  using (auth.uid() = participant_a or auth.uid() = participant_b);
create policy "Participants can create chat rooms"
  on public.chat_rooms for insert to authenticated
  with check (auth.uid() = participant_a or auth.uid() = participant_b);

create policy "Users can view own chat requests"
  on public.chat_requests for select to authenticated
  using (auth.uid() = requester_id or auth.uid() = expert_id);
create policy "Users can create chat requests"
  on public.chat_requests for insert to authenticated
  with check (auth.uid() = requester_id);
create policy "Experts can update incoming requests"
  on public.chat_requests for update to authenticated
  using (auth.uid() = expert_id);

create policy "Users can read own notifications"
  on public.notifications for select to authenticated using (auth.uid() = user_id);
create policy "Users can update own notifications"
  on public.notifications for update to authenticated using (auth.uid() = user_id);

create policy "Reviews are viewable by authenticated users"
  on public.reviews for select to authenticated using (true);
create policy "Users can create reviews"
  on public.reviews for insert to authenticated with check (auth.uid() = reviewer_id);

create policy "Users can submit reports"
  on public.reports for insert to authenticated with check (auth.uid() = reporter_id);

create policy "Users can submit verification requests"
  on public.verification_requests for insert to authenticated with check (auth.uid() = user_id);
create policy "Users can view own verification requests"
  on public.verification_requests for select to authenticated using (auth.uid() = user_id);
