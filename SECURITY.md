# Security Policy

## Reporting a Vulnerability

If you discover a security vulnerability in **Meet Expert** (such as an auth bypass, storage exposure, or leaked credential), **please do not open a public issue**.

Instead, use GitHub's **Private Vulnerability Reporting** feature on the repository's **Security** tab (`Security → Advisories → Report a vulnerability`), or contact the repository owner directly.

## Configuration Hygiene

- Never commit `.env` files or API keys to Git.
- Always use `EXPO_PUBLIC_SUPABASE_ANON_KEY` (never the Supabase `service_role` key) in client builds.
- Rotate any API key that was ever committed to a public repository history.
- Keep `verification-docs` storage restricted and use signed URLs in production deployments.
