<div align="center">

# Meet Expert

**A mentoring marketplace for phones: find someone who knows the thing, ask for a chat, pay in coins, rate them afterwards.**

React Native 0.81 &middot; Expo SDK 54 &middot; Expo Router &middot; Supabase &middot; TypeScript &middot; Gemini

**[What it is and what went wrong ↗](https://naafiu28.github.io/MeetxExpert/)**

</div>

---

## A phone app cannot keep a secret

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

The fifth row is the other half of it. Row level security was switched on for `chat_messages` and no policy was ever written for it, which does not lock a table down — it closes it. Nobody could read or send a message. The chat, which is the point of the app, did not work at all.

### What changed

- **Columns, not just rows.** A policy can say which rows may be updated, not which columns, so `update` on `public.users` is revoked and granted back column by column. `is_admin`, `is_verified`, `coins`, `rating` and `total_reviews` are not in that list.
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

21 tests. They load the real schema into a real PostgreSQL, become an ordinary signed-in user, and try. [`tests/README.md`](tests/README.md) explains the Supabase pieces the harness supplies. CI runs them on every push, along with `tsc --noEmit` over the app.

> **No payment provider is connected.** The coin top-up adds coins without taking money, and the screen says so. Wire a provider's webhook up to `add_coins` before taking anybody's.

---

## Key Features

| Module | Capabilities |
| :--- | :--- |
| **Auth & 10-Step Onboarding** | Email/password sign-up & login via Supabase Auth, persistent sessions via `AsyncStorage`, and a Lottie-animated onboarding wizard for profile info, skills, interests, avatar upload, birthdate, and expert role setup. |
| **Expert Discovery & Search** | Debounced search across experts (name, occupation) and events (title, location), horizontal expert cards with live rating & rank badges, and pull-to-refresh paginated feeds. |
| **Mentoring Events & RSVP** | Create events with date/time pickers, duration chips (including custom duration), cover photo uploads to Supabase Storage, gradient event cards, host attribution, and interactive RSVP confirmation. |
| **Real-Time 1-on-1 Chat** | Consultation request workflow (Basic, Popular, Premium, or Custom plan with dynamic calendar & time picker), accept/reject queue, Supabase Realtime WebSocket messaging, optimistic sends with deduplication, and in-chat review/report actions. |
| **Meet AI Career Assistant** | Built-in career mentoring chatbot powered by **Google Gemini 2.5 Flash** with multi-turn conversation history, structured markdown-friendly guidance, and graceful fallback when the API key is not set. |
| **Ratings, Reviews & Ranks** | Star ratings, written reviews, coin rewards for submitted reviews, live wallet chip synced in real time, and an animated rank progression modal (`Bronze` → `Silver` → `Gold` → `Diamond` → `Conqueror`). |
| **Verification & Moderation** | Expert KYC submission (ID, supporting documents, live camera face capture), plus admin-gated **Verification Requests** and **Complaints & Reports** review panels. |
| **Localization & Theming** | Instant **English / Bangla (`বাংলা`)** language toggle and persistent **Light / Dark theme** switching powered by React Native Paper MD3 and React Navigation. |

---

## App Preview

![Meet Expert App Showcase](assets/images/app-showcase.png)

---

## System Architecture

![Meet Expert System Architecture](assets/images/architecture.png)

### Tech Stack

- **Mobile Framework:** React Native `0.81.4`, React `19.1.0`, Expo `~54.0.7`, Expo Router `~6.0.5`
- **Language:** TypeScript `~5.9.2` (strict mode)
- **UI & Media:** React Native Paper (MD3), Expo Linear Gradient, Expo Vector Icons, Lottie animations, Expo Image Picker
- **Backend & Realtime:** Supabase (`@supabase/supabase-js` v2) — Auth, PostgreSQL with Row Level Security (RLS), Realtime Channels, Storage
- **AI Assistant:** Google Gemini API (`gemini-2.5-flash`)
- **CI/CD:** GitHub Actions workflow validating JSON configs and running `tsc --noEmit`

---

## Quick Start

### Prerequisites

- **Node.js** 18+ (20 LTS recommended)
- **npm** (bundled with Node.js)
- **Expo Go** on Android/iOS, an emulator, or a modern web browser
- A **Supabase** project and a **Google Gemini API key** (optional for Meet AI)

### 1. Clone & Install

```bash
git clone https://github.com/Naafiu28/MeetxExpert.git
cd Meet-Expert
npm install --legacy-peer-deps
```

### 2. Configure Environment Variables

```bash
cp .env.example .env
```

Edit `.env` with your own credentials:

```env
EXPO_PUBLIC_SUPABASE_URL=https://your-project-ref.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-supabase-anon-key
EXPO_PUBLIC_GEMINI_API_KEY=your-gemini-api-key
EXPO_PUBLIC_ADMIN_EMAIL=admin@example.com
```

### 3. Bootstrap the Database

Open your Supabase project's **SQL Editor** and run [`supabase/schema.sql`](supabase/schema.sql) to create all required tables, constraints, indexes, and baseline Row Level Security (RLS) policies.

Create these Storage buckets in **Supabase Dashboard → Storage**:

| Bucket | Purpose | Recommended Access |
| :--- | :--- | :--- |
| `profiles` | User profile avatars | Public read, authenticated upload |
| `event-covers` | Mentoring event cover images | Public read, authenticated upload |
| `verification-docs` | Expert ID & live face KYC photos | Restricted / signed URLs in production |

### 4. Run the App

```bash
npx expo start
```

| Command | Action |
| :--- | :--- |
| `npm start` | Launch Expo Dev Server |
| `npm run android` | Start on Android Emulator / Device |
| `npm run ios` | Start on iOS Simulator / Device |
| `npm run web` | Start Web build |
| `npm run typecheck` | Run strict TypeScript validation (`tsc --noEmit`) |

---

## Project Structure

```text
Meet-Expert/
├── app/
│   ├── (auth)/                  # Auth flow (login, signup, 10-step onboarding)
│   ├── (drawer)/
│   │   ├── _layout.tsx          # Drawer navigation wrapper
│   │   └── (tabs)/
│   │       ├── _layout.tsx      # Bottom tabs (Home, Chat, Profile)
│   │       ├── home.tsx         # Expert discovery & paginated events feed
│   │       ├── chat.tsx         # Incoming/outgoing chat requests
│   │       ├── profile.tsx      # User/expert profile, packages & custom booking
│   │       ├── chats/[id].tsx   # Real-time 1-on-1 chat room + review/report menu
│   │       └── user/[id].tsx    # Dynamic expert profile route
│   ├── event/[id].tsx           # Event details & RSVP
│   ├── payment/index.tsx        # Coin wallet & demo top-up checkout
│   ├── reviews/[id].tsx         # Ratings summary & review list
│   ├── lib/                     # Supabase client, Auth, Notifications, i18n, Theme
│   ├── navigation/              # Custom Drawer content (theme, language, admin links)
│   ├── ai-chat.tsx              # Meet AI career assistant (Gemini 2.5 Flash)
│   ├── CreateEvent.tsx          # Create mentoring event screen
│   ├── edit-profile.tsx         # Edit profile & availability screen
│   ├── notifications.tsx        # Realtime localized notifications feed
│   ├── report.tsx               # Session complaint / report form
│   ├── verificationExpert.tsx   # KYC document & live face upload
│   ├── admin-requests.tsx       # Admin verification review panel
│   ├── admin-complain.tsx       # Admin complaints moderation panel
│   ├── _layout.tsx              # Root providers & stack navigator
│   └── index.tsx                # Session & onboarding entry redirect
├── component/
│   ├── PaymentModal.tsx         # Checkout modal for chat packages
│   ├── RankModal.tsx            # Animated rank tier & progress modal
│   ├── Walletchip.tsx           # Live coin balance header chip
│   └── WritereviewModal.tsx     # Star rating & review submission modal
├── assets/
│   ├── animation/               # Lottie JSON animations
│   ├── badges/                  # Local SVG status & stack badges
│   └── images/                  # Logo, hero banner, app showcase, architecture
├── supabase/
│   └── schema.sql               # Complete PostgreSQL schema + baseline RLS
├── .github/
│   ├── ISSUE_TEMPLATE/          # Bug report & feature request YAML templates
│   ├── PULL_REQUEST_TEMPLATE.md # PR checklist template
│   └── workflows/ci.yml         # Automated config & TypeScript CI
├── .env.example                 # Environment variable template
├── CITATION.cff                 # Academic/portfolio citation metadata
├── CODE_OF_CONDUCT.md           # Community guidelines
├── CONTRIBUTING.md              # Contribution guide
├── SECURITY.md                  # Vulnerability reporting & secret hygiene
└── LICENSE                      # MIT License
```

---

## Localization & Theming

- **Languages:** Instant toggle in the navigation drawer between **English (`en`)** and **Bangla (`bn` / বাংলা)** covering navigation, discovery, notifications, chat states, and settings.
- **Themes:** Persistent **Light** and **Dark** modes saved via `AsyncStorage`, automatically harmonized between React Native Paper (MD3) and React Navigation.

---

## Security & Demo Notes

- Previously hardcoded Supabase/Gemini keys have been removed from the source code and replaced with `EXPO_PUBLIC_*` environment variables. If you forked this repository with older keys, **rotate them in your Supabase and Google AI Studio dashboards**.
- The **Coin Wallet Top-Up** and **PaymentModal** implement a client-side sandbox flow for demonstration purposes. Integrate a verified server-side payment gateway (e.g., SSLCommerz, Stripe, or bKash server webhooks) before accepting real transactions.
- Admin access to `Verification Requests` and `Complaints & Reports` is gated in the drawer by `EXPO_PUBLIC_ADMIN_EMAIL` or the `users.is_admin` flag. Always enforce matching authorization rules with Supabase RLS policies on the backend.

---

## Contributors

- **[Showmic20](https://github.com/Showmic20)**
- **[g59Horhe](https://github.com/g59Horhe)**
- **[Naafiu28](https://github.com/Naafiu28)**

---

## Contributing & Support

- Found a bug or want to suggest a feature? Open an issue using the [Bug Report](.github/ISSUE_TEMPLATE/bug_report.yml) or [Feature Request](.github/ISSUE_TEMPLATE/feature_request.yml) template.
- Pull requests are welcome — please read [CONTRIBUTING.md](CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md).
- For security issues, follow [SECURITY.md](SECURITY.md).

## License

Released under the [MIT License](LICENSE).
