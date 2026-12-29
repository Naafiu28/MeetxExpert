# Contributing to Meet Expert

Thank you for your interest in contributing to **Meet Expert**! Contributions that fix bugs, improve UI/UX, enhance localization, or strengthen security are welcome.

## Getting Started

1. Fork the repository and create a feature branch from `master`:
   ```bash
   git checkout -b feat/your-feature-name
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in your Supabase and Gemini credentials.
4. Run the app locally:
   ```bash
   npx expo start
   ```

## Before Opening a Pull Request

- Ensure TypeScript passes cleanly:
  ```bash
  npm run typecheck
  ```
- Never commit `.env` files, API keys, service role keys, or personal credentials.
- Keep pull requests focused and describe what changed and how you tested it.
- Follow existing React Native / Expo Router conventions under `app/` and `component/`.

## Reporting Issues

Use the [GitHub Issue templates](../../issues/new/choose) to report bugs or propose new features.
