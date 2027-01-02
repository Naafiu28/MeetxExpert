"""Do the row-level policies actually hold?

Supabase runs on PostgreSQL, so these start a real PostgreSQL, load supabase/schema.sql
into it, and then try things as ordinary signed-in users. A policy that is missing, or
that allows a column it should not, fails here.
"""

import os
import subprocess
import uuid
from pathlib import Path

import pytest

ROOT = Path(__file__).resolve().parent.parent
DSN = os.environ.get("TEST_DATABASE_URL", "postgresql://postgres@/postgres?host=/tmp&port=5433")


def psql(sql: str, database: str) -> subprocess.CompletedProcess:
    return subprocess.run(["psql", database, "-v", "ON_ERROR_STOP=1", "-q", "-t", "-A", "-c", sql],
                          capture_output=True, text=True)


class Database:
    """One throwaway database with the schema in it."""

    def __init__(self, name: str) -> None:
        self.name = name
        self.url = DSN.replace("/postgres?", f"/{name}?") if "?" in DSN else f"{DSN.rsplit('/', 1)[0]}/{name}"

    def run(self, sql: str) -> subprocess.CompletedProcess:
        return psql(sql, self.url)

    def as_user(self, who: str | None, sql: str, role: str = "authenticated") -> subprocess.CompletedProcess:
        """Runs one statement the way a signed-in app user would: their role, their id."""
        claim = f"set local request.jwt.claim.sub = '{who}';" if who else ""
        return self.run(f"begin; set local role {role}; set local request.jwt.claim.role = '{role}'; {claim} {sql}; commit;")


@pytest.fixture(scope="module")
def db():
    name = f"meet_{uuid.uuid4().hex[:10]}"
    made = psql(f'create database "{name}"', DSN)
    if made.returncode:
        # Skipping is right on a laptop with no PostgreSQL. On a build server it
        # is not: every test below would be skipped, the job would report green,
        # and nobody would learn that the security rules went unchecked.
        reason = f"no PostgreSQL to test against: {made.stderr.strip()}"
        if os.environ.get("CI"):
            pytest.fail(f"{reason}\nThese tests are the only thing standing behind the database rules, so a build server must run them.")
        pytest.skip(reason)
    database = Database(name)
    for path in (ROOT / "tests" / "harness.sql", ROOT / "supabase" / "schema.sql", ROOT / "tests" / "grants.sql"):
        loaded = subprocess.run(["psql", database.url, "-v", "ON_ERROR_STOP=1", "-q", "-f", str(path)], capture_output=True, text=True)
        assert not loaded.returncode, f"{path.name}: {loaded.stderr}"
    yield database
    psql(f'drop database "{name}" with (force)', DSN)


ALICE = "11111111-1111-1111-1111-111111111111"
BOB = "22222222-2222-2222-2222-222222222222"
ADMIN = "33333333-3333-3333-3333-333333333333"
STRANGER = "44444444-4444-4444-4444-444444444444"


@pytest.fixture(scope="module", autouse=True)
def people(db):
    for who, name in ((ALICE, "Alice"), (BOB, "Bob"), (ADMIN, "Admin"), (STRANGER, "Stranger")):
        db.run(f"insert into auth.users (id, email) values ('{who}', '{name.lower()}@example.com') on conflict do nothing")
        db.run(f"insert into public.users (id, first_name, last_name) values ('{who}', '{name}', 'Test') on conflict do nothing")
    db.run(f"update public.users set is_admin = true where id = '{ADMIN}'")
    db.run(f"update public.users set is_expert = true where id = '{BOB}'")


def value(db, sql: str) -> str:
    done = db.run(sql)
    assert not done.returncode, done.stderr
    return done.stdout.strip()


# A signed-in user must not be able to promote themselves -------------------------------

@pytest.mark.parametrize(("column", "to"), [("is_admin", "true"), ("is_verified", "true"), ("coins", "999999"), ("rating", "5.0"), ("total_reviews", "500")])
def test_a_user_cannot_give_themselves(db, column, to):
    before = value(db, f"select {column} from public.users where id = '{ALICE}'")
    db.as_user(ALICE, f"update public.users set {column} = {to} where id = '{ALICE}'")
    assert value(db, f"select {column} from public.users where id = '{ALICE}'") == before, f"{column} could be set by the user"


def test_a_user_can_still_edit_their_own_details(db):
    db.as_user(ALICE, "update public.users set bio = 'Teaches maths', occupation = 'Tutor' where id = '" + ALICE + "'")
    assert value(db, f"select bio from public.users where id = '{ALICE}'") == "Teaches maths"


def test_a_user_cannot_edit_anybody_else(db):
    db.as_user(BOB, f"update public.users set bio = 'Hacked' where id = '{ALICE}'")
    assert value(db, f"select bio from public.users where id = '{ALICE}'") != "Hacked"


# Coins come from the one function that is allowed to hand them out -------------------------

def test_coins_only_move_through_the_top_up_function(db):
    before = int(value(db, f"select coins from public.users where id = '{ALICE}'"))
    done = db.as_user(ALICE, "select public.add_coins('popular')")
    assert not done.returncode, done.stderr
    assert int(value(db, f"select coins from public.users where id = '{ALICE}'")) == before + 500


def test_the_top_up_function_refuses_a_package_that_does_not_exist(db):
    before = value(db, f"select coins from public.users where id = '{ALICE}'")
    done = db.as_user(ALICE, "select public.add_coins('free_million')")
    assert done.returncode, "an unknown package was accepted"
    assert value(db, f"select coins from public.users where id = '{ALICE}'") == before


def test_the_top_up_function_only_ever_touches_the_caller(db):
    before = value(db, f"select coins from public.users where id = '{BOB}'")
    db.as_user(ALICE, "select public.add_coins('starter')")
    assert value(db, f"select coins from public.users where id = '{BOB}'") == before


# Chat: the feature that row-level security had switched off entirely -------------------------

@pytest.fixture(scope="module")
def room(db):
    name = value(db, f"insert into public.chat_rooms (participant_a, participant_b) values ('{ALICE}', '{BOB}') returning id")
    db.run(f"insert into public.chat_messages (room_id, sender_id, content) values ('{name}', '{ALICE}', 'Hello Bob')")
    return name


def test_both_people_in_a_chat_can_read_it(db, room):
    for who in (ALICE, BOB):
        done = db.as_user(who, f"select count(*) from public.chat_messages where room_id = '{room}'")
        assert done.stdout.strip().splitlines()[-1] == "1", f"{who} cannot read the chat"


def test_nobody_else_can_read_a_chat(db, room):
    done = db.as_user(STRANGER, f"select count(*) from public.chat_messages where room_id = '{room}'")
    assert done.stdout.strip().splitlines()[-1] == "0"


def test_a_person_in_a_chat_can_send_to_it(db, room):
    done = db.as_user(BOB, f"insert into public.chat_messages (room_id, sender_id, content) values ('{room}', '{BOB}', 'Hello Alice')")
    assert not done.returncode, done.stderr
    assert value(db, f"select count(*) from public.chat_messages where room_id = '{room}'") == "2"


def test_nobody_can_send_to_a_chat_they_are_not_in(db, room):
    done = db.as_user(STRANGER, f"insert into public.chat_messages (room_id, sender_id, content) values ('{room}', '{STRANGER}', 'Let me in')")
    assert done.returncode, "a stranger could write into the chat"


def test_nobody_can_put_words_in_somebody_else_mouth(db, room):
    done = db.as_user(BOB, f"insert into public.chat_messages (room_id, sender_id, content) values ('{room}', '{ALICE}', 'I agree to everything')")
    assert done.returncode, "a message could be sent under another name"


# Verification: the screen the admin uses had no policy behind it ------------------------------

@pytest.fixture(scope="module")
def request_id(db):
    return value(db, f"insert into public.verification_requests (user_id, full_name, document_url) values ('{BOB}', 'Bob Test', 'https://example.com/id.png') returning id")


def test_an_admin_can_approve_a_verification_request(db, request_id):
    done = db.as_user(ADMIN, f"select public.decide_verification('{request_id}', 'approved')")
    assert not done.returncode, done.stderr
    assert value(db, f"select status from public.verification_requests where id = '{request_id}'") == "approved"
    assert value(db, f"select is_verified from public.users where id = '{BOB}'") == "t"


def test_an_ordinary_user_cannot_approve_anything(db):
    second = value(db, f"insert into public.verification_requests (user_id, full_name, document_url) values ('{ALICE}', 'Alice Test', 'https://example.com/id.png') returning id")
    done = db.as_user(ALICE, f"select public.decide_verification('{second}', 'approved')")
    assert done.returncode, "a user approved their own verification"
    assert value(db, f"select is_verified from public.users where id = '{ALICE}'") == "f"


def test_an_ordinary_user_cannot_read_other_peoples_requests(db, request_id):
    done = db.as_user(ALICE, f"select count(*) from public.verification_requests where id = '{request_id}'")
    assert done.stdout.strip().splitlines()[-1] == "0"


def test_an_admin_can_read_every_request(db, request_id):
    done = db.as_user(ADMIN, "select count(*) from public.verification_requests")
    assert int(done.stdout.strip().splitlines()[-1]) >= 2


# Everything that is switched on has something behind it ----------------------------------------

def test_no_table_is_locked_with_no_way_in(db):
    """A table with row-level security on and no policy is not secure, it is broken:
    nobody can read or write it at all. chat_messages was in that state."""
    locked = value(db, """
      select string_agg(c.relname, ', ')
      from pg_class c
      join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relrowsecurity
        and not exists (select 1 from pg_policies p where p.schemaname = 'public' and p.tablename = c.relname)
    """)
    assert locked == "", f"row-level security is on with no policy for: {locked}"


def test_every_table_with_private_rows_has_row_level_security_on(db):
    off = value(db, """
      select string_agg(c.relname, ', ')
      from pg_class c join pg_namespace n on n.oid = c.relnamespace
      where n.nspname = 'public' and c.relkind = 'r' and not c.relrowsecurity
    """)
    assert off in ("", None) or set(off.split(", ")) <= {"skills", "interests"}, f"no row-level security on: {off}"
