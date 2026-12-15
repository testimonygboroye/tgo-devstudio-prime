# TGO DevStudio Prime — Vercel / Render migration inventory

> Read-only configuration inventory captured 15 December 2026. Environment variable values and encrypted payloads are deliberately excluded. Do not delete the Vercel account/project until the actual values and all platform settings have been safely exported to a private password manager or encrypted offline vault.

## Hosting configuration

| Setting | Vercel | Render |
|---|---|---|
| Project / service | tgo-devstudio-prime (prj_ZIe8oQRJKT28Bxs9M6UW7kNkZqE0) | tgo-devstudio-prime (srv-d9qiekss728c739upmqg) |
| Framework / runtime | nextjs; Node 24.x | Node runtime |
| Production domains | tgo-devstudio-prime.vercel.app, tgo-devstudio-prime-testimonygboroye.vercel.app | https://tgo-devstudio-prime.onrender.com |
| Source repository | testimonygboroye/tgo-devstudio-prime | https://github.com/testimonygboroye/tgo-devstudio-prime |
| Branch | main (latest production deployments) | main |
| Build command | Vercel-managed Next.js build | npm install; npm run build |
| Start command | Vercel-managed | npm start |
| Plan / region | Hobby team plan | free; frankfurt |
| Automatic deploys | Project metadata reports live=false | yes; previews off |
| Latest Vercel production deployment | READY (dpl_GHDpojNqYJSLqigtRao1WChofjBY; 2026-12-03T12:18:58.285Z) | — |

Vercel's project metadata returned a latest production deployment in `READY` state while `live` was `false`. That does not, by itself, prove whether the account-level build-limit pause is currently active; verify the account billing/usage banner in the Vercel dashboard before making any account-level decision.

## Environment variable comparison

- Vercel unique variable names: **43** (some keys have separate target entries).
- Render service variable names: **36** (Render's list excludes linked Environment Group values).
- Names present in Vercel but not in the Render service list: **8**.
- Names present only in Render: **PORT**.

| Variable | Vercel target(s) | Vercel type | Listed on Render? | Notes |
|---|---|---|---|---|
| `ADMIN_PATH` | production, preview | sensitive | Yes |  |
| `AI_ENCRYPTION_KEY` | production, preview, development | sensitive | Yes | AES-256-GCM key for encrypting AI provider credentials. Keep stable; rotation requires re-encrypting stored credentials. |
| `BREVO_API_KEY` | production, preview | sensitive | Yes |  |
| `BREVO_SENDER_EMAIL` | production, preview | sensitive | Yes |  |
| `CLOUDINARY_API_KEY` | production, preview | sensitive | Yes |  |
| `CLOUDINARY_API_SECRET` | production, preview | sensitive | Yes |  |
| `CLOUDINARY_CLOUD_NAME` | production, preview | sensitive | Yes |  |
| `CRON_SECRET` | production, preview | sensitive | Yes |  |
| `FOUNDER_NOTIFICATION_EMAIL` | production, preview | sensitive | Yes |  |
| `GEMINI_API_KEY` | production, preview | sensitive | **No** | Gemini API key supplied by project owner for AI-assisted support testing. |
| `GOOGLE_CLIENT_ID` | production, preview, development | encrypted | Yes | Google Identity Services audience validation for TGO admin login and invitation signup. |
| `GOOGLE_OAUTH_REDIRECT_URI` | production, preview | plain | Yes | Canonical Google Analytics and Search Console OAuth callback for TGO DevStudio Prime. |
| `INTEGRATION_CREDENTIALS_KEY` | production, preview, development | sensitive | Yes | AES-256-GCM master key for encrypting shared integration credentials. Keep stable; changing it requires re-encrypting stored integration credentials. |
| `JWT_ACCESS_SECRET` | production, preview | sensitive | Yes |  |
| `JWT_REFRESH_SECRET` | production, preview | sensitive | Yes |  |
| `JWT_TEMP_2FA_SECRET` | production, preview | sensitive | Yes |  |
| `MONGODB_URI` | preview, production | sensitive | Yes | Isolated Preview-only database user and database for TGO Business Operating System validation. Do not reuse for production. |
| `NEWSLETTER_BROADCAST_ENABLED` | production | encrypted | Yes |  |
| `NEXT_PUBLIC_GOOGLE_CLIENT_ID` | production, preview, development | plain | Yes | Google Identity Services browser client ID. |
| `NEXT_PUBLIC_NEWSLETTER_BROADCAST_ENABLED` | production | encrypted | Yes |  |
| `NEXT_PUBLIC_TURNSTILE_ENABLED` | production, preview | plain | Yes | Enable the configured Cloudflare Turnstile widget for TGO DevStudio Prime. |
| `NEXT_PUBLIC_TURNSTILE_SITE_KEY` | production, preview | plain | Yes | Public Cloudflare Turnstile site key for TGO DevStudio Prime. |
| `NEXT_PUBLIC_VAPID_PUBLIC_KEY` | production | encrypted | Yes |  |
| `OG_IMAGES_ENABLED` | production | encrypted | Yes |  |
| `PAYSTACK_SECRET_KEY` | production, preview | sensitive | **No** | Paystack live secret key supplied by project owner; server-side only. |
| `PAYSTACK_WEBHOOK_SECRET` | production, preview | sensitive | **No** | Paystack webhook signing secret supplied by project owner; verified against Paystack-Signature header. |
| `PLATFORM_AUTOMATION_CRON_SECRET` | production, preview, development | sensitive | Yes | Shared bearer secret for the Cloudflare TGO platform automation worker. |
| `PRELAUNCH_ACCESS_KEY` | production, preview, development | sensitive | Yes | Private key for authorised TGO DevStudio team and collaborators to access the original website during prelaunch. |
| `PRELAUNCH_ACCESS_SECRET` | production, preview, development | sensitive | Yes | Retired: founder device access now uses the existing JWT_ACCESS_SECRET. |
| `PRELAUNCH_GATE_ENABLED` | production, preview, development | plain | Yes | Keep all non-campaign pages redirected to the public prelaunch page until official launch. |
| `SETUP_SECRET_KEY` | production, preview | sensitive | Yes |  |
| `SITE_URL` | production, preview, development | encrypted | Yes | Canonical public TGO DevStudio website URL during the prelaunch campaign. |
| `SUPPORT_WHATSAPP_TO` | production, preview | sensitive | **No** | TGO internal support WhatsApp alert destination; clients' own numbers remain dynamically sourced from their client profiles. |
| `TGO_BUSINESS_PLATFORM_ENABLED` | production, preview, development | plain | Yes | Enable the TGO business platform rollout consistently across hosted environments. |
| `TURNSTILE_ENABLED` | production, preview | plain | Yes | Enable the configured Cloudflare Turnstile widget for TGO DevStudio Prime. |
| `TURNSTILE_SECRET_KEY` | production, preview | encrypted | Yes | Server-side Cloudflare Turnstile verification secret for TGO DevStudio Prime. |
| `TWILIO_ACCOUNT_SID` | production, preview | sensitive | **No** | Twilio Account SID supplied by project owner. |
| `TWILIO_AUTH_TOKEN` | production, preview | sensitive | **No** | Twilio credential supplied by project owner. |
| `TWILIO_SMS_FROM` | production, preview | sensitive | **No** | Twilio trial sender shown in the owner's Twilio console screenshots; testing only until production sender is approved. |
| `TWILIO_WHATSAPP_FROM` | production, preview | sensitive | **No** | Twilio trial sender shown in the owner's Twilio console screenshots; testing only until production sender is approved. |
| `TWO_FACTOR_ENABLED` | production | encrypted | Yes |  |
| `VAPID_PRIVATE_KEY` | production | sensitive | Yes |  |
| `VAPID_SUBJECT` | production | sensitive | Yes |  |

### Vercel variables absent from the Render service list

- `GEMINI_API_KEY`
- `PAYSTACK_SECRET_KEY`
- `PAYSTACK_WEBHOOK_SECRET`
- `SUPPORT_WHATSAPP_TO`
- `TWILIO_ACCOUNT_SID`
- `TWILIO_AUTH_TOKEN`
- `TWILIO_SMS_FROM`
- `TWILIO_WHATSAPP_FROM`

### Render-only variable

- `PORT` — platform-provided by Render; it is expected not to be a Vercel project variable.

### `.env.example` drift

- .env.example contains 24 variable names.
- Present in .env.example but not in the current Vercel project inventory: `GOOGLE_CLIENT_SECRET`, `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET`.
- Present in Vercel but absent from .env.example: `AI_ENCRYPTION_KEY`, `CRON_SECRET`, `FOUNDER_NOTIFICATION_EMAIL`, `INTEGRATION_CREDENTIALS_KEY`, `NEWSLETTER_BROADCAST_ENABLED`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID`, `NEXT_PUBLIC_NEWSLETTER_BROADCAST_ENABLED`, `NEXT_PUBLIC_TURNSTILE_ENABLED`, `NEXT_PUBLIC_TURNSTILE_SITE_KEY`, `NEXT_PUBLIC_VAPID_PUBLIC_KEY`, `OG_IMAGES_ENABLED`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `PLATFORM_AUTOMATION_CRON_SECRET`, `SUPPORT_WHATSAPP_TO`, `TGO_BUSINESS_PLATFORM_ENABLED`, `TURNSTILE_ENABLED`, `TURNSTILE_SECRET_KEY`, `TWILIO_WHATSAPP_FROM`, `TWO_FACTOR_ENABLED`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`.

The sample file is not a complete source of truth for the live deployment configuration and should be reconciled after the hosting migration plan is approved.

## Account/team-wide impact

The authenticated Vercel user currently has one **Hobby** team, **testimonygboroye's projects** (`team_8gLEOPDY55G05Kl69vyruKh3`). A user-scope project listing returned exactly two projects in that team:

| Project | Project ID | Domains | Latest deployment |
|---|---|---|---|
| `tgo-devstudio-prime` | `prj_ZIe8oQRJKT28Bxs9M6UW7kNkZqE0` | `tgo-devstudio-prime.vercel.app`, `tgo-devstudio-prime-testimonygboroye.vercel.app` | READY |
| `airmark-app` | `prj_qoudaKrGVSFt1ffuMupAot8a6g0L` | `airmark-app.vercel.app`, `airmark-app-testimonygboroye.vercel.app`, `airmark-app-git-main-testimonygboroye.vercel.app` | READY |

No custom domains were returned by the Vercel team/user domain listing. The TGO project has one verified project alias, `tgo-devstudio-prime.vercel.app`; deployment-specific URLs are also generated under `.vercel.app`.

**Important:** deleting the whole Vercel team/account rather than only the TGO project would also affect `airmark-app`. Airmark is a separate Vercel-hosted project and needs its own preservation/migration decision before any account-wide deletion. The team is on the **Hobby** plan; do not assume that deleting and recreating an account will reset usage/build quotas. Confirm the account-limit outcome with Vercel support before taking a destructive action.

### Airmark environment-variable names (values not retrieved)

The Airmark project currently has 19 unique production variable names:

`BCRYPT_SALT_ROUNDS`, `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`, `CLIENT_URL`, `COOKIE_SECRET`, `JWT_ACCESS_EXPIRES_IN`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_EXPIRES_IN`, `JWT_REFRESH_SECRET`, `MONGODB_URI`, `NODE_ENV`, `OBS_BRIDGE_SECRET`, `SUPER_ADMIN_EMAIL`, `SUPER_ADMIN_NAME`, `TWO_FACTOR_ENFORCEMENT_ENABLED`, `VAPID_PRIVATE_KEY`, `VAPID_PUBLIC_KEY`, `VAPID_SUBJECT`.

## Migration-critical checks before deleting Vercel

1. Export the real values for every production and preview variable directly from the Vercel dashboard into a secure private vault. Do not paste secrets into chat, issues, pull requests, source files, or this document.
2. Preserve the exact existing values of `MONGODB_URI`, `JWT_ACCESS_SECRET`, `JWT_REFRESH_SECRET`, `JWT_TEMP_2FA_SECRET`, `SETUP_SECRET_KEY`, `AI_ENCRYPTION_KEY`, `INTEGRATION_CREDENTIALS_KEY`, `PLATFORM_AUTOMATION_CRON_SECRET`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`, and the matching VAPID public key. Rotating database, token, encryption, automation or push credentials can break sessions, stored encrypted integrations, scheduled workers, or push subscriptions.
3. Vercel has separate production and preview `MONGODB_URI` entries; Render reports only one service-level `MONGODB_URI`. Confirm that Render points to the intended production database and never copy the isolated preview database URI into production.
4. The eight Vercel names missing from Render include Gemini, Paystack, Twilio and support WhatsApp configuration. Confirm whether each is still consumed as an environment-variable fallback or has been superseded by credentials stored in the platform's encrypted integration settings before adding or retiring it.
5. `PRELAUNCH_ACCESS_SECRET` is explicitly marked retired in Vercel metadata; do not reintroduce it without a code-level reason.
6. Verify the Google OAuth callback URI against the final canonical host before moving or recreating the project.
7. Verify Cloudflare Turnstile, push notifications, Paystack webhooks, Twilio messaging, AI provider routing, Cloudflare automation, email delivery, Cloudinary media and scheduled tasks against the destination environment.
8. Capture project settings not represented by environment variables: domains and DNS, Git integration and branch, build settings, Node version, redirects/rewrites, deployment protection, analytics, environment groups, integrations, webhooks, cron/automation endpoints, and any project-specific secrets.
9. Keep the existing Render service as the currently working production path during the Vercel recovery. No account deletion, project deletion, environment mutation, merge, or deployment is part of this inventory.

## Current comparison results

- Missing on Render: `GEMINI_API_KEY`, `PAYSTACK_SECRET_KEY`, `PAYSTACK_WEBHOOK_SECRET`, `SUPPORT_WHATSAPP_TO`, `TWILIO_ACCOUNT_SID`, `TWILIO_AUTH_TOKEN`, `TWILIO_SMS_FROM`, `TWILIO_WHATSAPP_FROM`.
- Render-only: `PORT`.
- Secret values were not retrieved, decrypted, copied, changed or exposed.