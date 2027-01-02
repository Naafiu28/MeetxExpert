# Meet Expert

A mentoring app for phones. Find an expert, ask for a chat, pay in coins and leave a rating afterwards. Built by a team of three with React Native, Expo, TypeScript and Supabase.

**[Read about the project](https://naafiu28.github.io/MeetxExpert/)**

## Security: the rules live in the database

Supabase works by giving the app a key and letting it talk to the database directly. That key ships inside the app, so everybody who installs it has it. Every rule that matters has to be written in the database, where the app cannot reach it.

Version 1 had one rule for profiles: *a user may update their own row*. A row has columns, and three of them were `is_admin`, `is_verified` and `coins`.

The same attempts, run as an ordinary signed-in user against both versions of [`supabase/schema.sql`](supabase/schema.sql) on a real PostgreSQL:

| Attempt | Version 1 | Now |
| :--- | :--- | :--- |
| Set your own `is_admin` | **allowed** | refused |
| Set your own `is_verified` | **allowed** | refused |
| Give yourself 999,999 coins | **allowed** | refused |
| Give yourself a 5-star rating | **allowed** | refused |
| Read your own chat | **broken**, 0 of 2 messages | works |
| Read a chat you are not in | refused | refused |

The chat had a different problem. Row level security was switched on for `chat_messages` and no policy was ever written for it, so nobody could read or send a message and the chat did not work at all.

### What changed

- **Columns are protected as well as rows.** A policy can say which rows may be updated, not which columns, so `update` on `public.users` is revoked and granted back column by column. `is_admin`, `is_verified`, `coins`, `rating` and `total_reviews` are not in that list.
- **Coins move through one function.** `add_coins(package)` looks the package up in the database and adds that many coins to whoever is signed in. The app used to read the balance, add to it locally and write it back, which loses a concurrent top-up and trusts a number the client chose.
- **Admin decisions are checked server-side.** `decide_verification` and `decide_report` check `is_admin()` themselves. The old admin screen wrote `is_verified` straight into the users table, which an ordinary user could also have done, and which no policy allowed a real admin to do.
- **Ratings are computed by the database** from the reviews, by trigger, rather than sent by whoever is looking.
- **Notifications are written by triggers**, so nobody can put a notification in somebody else's list.
- **Every table with row level security on has a policy behind it.** A test fails if one does not.

### Checking it yourself

```bash
pip install pytest
TEST_DATABASE_URL=postgresql://postgres@localhost/postgres pytest tests/test_policies.py
```

The 21 tests load the real schema into a real PostgreSQL, become an ordinary signed-in user, and try. [`tests/README.md`](tests/README.md) explains the Supabase pieces the harness supplies. CI runs them on every push, along with `tsc --noEmit` over the app.

> **No payment provider is connected.** The coin top-up adds coins without taking money, and the screen says so. Wire a provider's webhook up to `add_coins` before taking anybody's.

## What is in the app

![Screens from the app](assets/images/app-showcase.png)

| Part | What it does |
| :--- | :--- |
| Sign-up | Email and password through Supabase Auth, then ten short steps for skills, interests, photo and expert role |
| Finding experts | Search by name or occupation, with ratings and ranks on each card |
| Events | Create one with a date, a duration and a cover photo; others can RSVP |
| Chat | Send a request with a plan, and talk in real time once the expert accepts |
| Meet AI | A career assistant that uses Google Gemini 2.5 Flash |
| Reviews and ranks | Stars and written reviews, with ranks from Bronze to Conqueror |
| Verification | Experts send an ID, documents and a face photo; an admin approves or refuses |
| Settings | English or Bangla, light or dark |

![How the app, Supabase and Gemini fit together](assets/images/architecture.png)

## Run it

You need Node.js 20, a [Supabase](https://supabase.com) project, and Expo Go on a phone or an emulator. A Gemini API key is only needed for Meet AI.

```bash
git clone https://github.com/Naafiu28/MeetxExpert.git
cd MeetxExpert
npm install --legacy-peer-deps
cp .env.example .env      # then fill in your own keys
npx expo start
```

Before the first start, run [`supabase/schema.sql`](supabase/schema.sql) in the Supabase SQL editor and create three storage buckets:

| Bucket | Holds | Access |
| :--- | :--- | :--- |
| `profiles` | Profile photos | Public read, signed-in upload |
| `event-covers` | Event photos | Public read, signed-in upload |
| `verification-docs` | IDs and face photos | Private, signed links only |

Older versions of this code had Supabase and Gemini keys in it. If you forked one of those, replace the keys.

## What is where

```text
app/(auth)/        sign in, sign up, onboarding
app/(drawer)/      home, chat and profile
app/event/         one event
app/payment/       the coin wallet (demo)
app/reviews/       ratings and reviews
app/admin-*.tsx    the two admin screens
app/lib/           Supabase client, signed-in user, notifications, language, theme
component/         pop-ups and the wallet chip
supabase/          the database: tables, rules, functions, triggers
tests/             tries to break the database rules
```

## Team

- [Showmic20](https://github.com/Showmic20), owner of the [original repository](https://github.com/Showmic20/Meet-Expert)
- [g59Horhe](https://github.com/g59Horhe)
- [Naafiu28](https://github.com/Naafiu28)

[CONTRIBUTING.md](CONTRIBUTING.md) explains how to help, and [SECURITY.md](SECURITY.md) how to report a problem. [MIT License](LICENSE).
