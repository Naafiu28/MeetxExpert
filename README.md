<div align="center">

![Meet Expert — Expert Mentoring, Events & AI Career Assistant](assets/images/hero-banner.png)

# Meet Expert

**Cross-Platform Expert Mentoring, Events, Real-Time Consultation & AI Career Assistant**

[![CI](https://github.com/Naafiu28/Meet-Expert/actions/workflows/ci.yml/badge.svg?branch=master)](https://github.com/Naafiu28/Meet-Expert/actions/workflows/ci.yml)
[![Release](assets/badges/release.svg)](https://github.com/Naafiu28/Meet-Expert/releases/latest)
[![License: MIT](assets/badges/license.svg)](LICENSE)
[![Expo SDK 54](assets/badges/expo.svg)](https://expo.dev/)
[![React Native 0.81](assets/badges/react-native.svg)](https://reactnative.dev/)
[![TypeScript 5.9](assets/badges/typescript.svg)](https://www.typescriptlang.org/)
[![Supabase](assets/badges/supabase.svg)](https://supabase.com/)
[![Gemini 2.5 Flash](assets/badges/gemini.svg)](https://ai.google.dev/)
[![Language: EN / BN](assets/badges/i18n.svg)](#-localization--theming)

**[Live Showcase (GitHub Pages) ↗](https://naafiu28.github.io/MeetxExpert/)** • **[Features](#-key-features)** • **[App Preview](#-app-preview)** • **[Architecture](#-system-architecture)** • **[Quick Start](#-quick-start)** • **[Database Setup](#-database-setup)** • **[Release Notes](https://github.com/Naafiu28/Meet-Expert/releases/tag/v1.0.0)** • **[Contributing](CONTRIBUTING.md)** • **[Security](SECURITY.md)**

</div>

---

**Meet Expert** is a full-featured cross-platform mobile application built with **React Native**, **Expo Router (SDK 54)**, **Supabase**, and **Google Gemini 2.5 Flash**. It connects learners and professionals with verified industry experts for 1-on-1 consultations, community mentoring events, real-time messaging, gamified rankings, and AI-powered career guidance.

> [!NOTE]
> **Security First:** All Supabase and Gemini credentials are loaded from environment variables (`.env` / `EXPO_PUBLIC_*`) and are never hardcoded in source control. Copy [`.env.example`](.env.example) to `.env` before launching the app.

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
git clone https://github.com/Naafiu28/Meet-Expert.git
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
