# TGO DevStudio — Prelaunch private preview access

## Behaviour

During the prelaunch period, every normal site page is gated at the request layer. Visitors without a valid private preview session first see the branded `/page-locked` explanation for three seconds, including public content routes, blog posts, sign-in routes, admin routes and client/workforce portals. The notice explains that the requested page exists, is temporarily locked and opens on 1 January 2027, then automatically sends visitors to `/prelaunch`. API endpoints remain governed by their existing authentication and authorization controls; the public newsletter and access endpoints remain usable. The interstitial response is marked noindex.

The following remain reachable without signing in:
- `/prelaunch` — the public campaign landing page
- `/preview-access` — the private access-key screen
- `/api/prelaunch-access` — the access-key verification/logout endpoint
- Next.js static/image assets and public metadata assets

An authorised reviewer enters the private key at `/preview-access`. The server issues a signed, HTTP-only, 12-hour cookie. The browser can then use the real site normally, including admin and development/testing routes. The key is never placed in a URL. A logout request to `DELETE /api/prelaunch-access` removes the preview session.

## Required production environment variables

Set both variables in the hosting provider's production environment and redeploy:

- `PRELAUNCH_ACCESS_KEY`: a long, random private passphrase known only to authorised site reviewers.
- `PRELAUNCH_ACCESS_SECRET`: a separate random secret of at least 32 bytes used to sign the session cookie.
- `PRELAUNCH_GATE_ENABLED`: set to `true` during prelaunch. It defaults to enabled unless explicitly set to `false`.

Do not commit either value to Git, put them in client-side variables, share them in campaign materials, or use a public `NEXT_PUBLIC_` prefix. Use different values for preview/staging and production. If either variable is missing, private access remains closed and visitors are still redirected to the public prelaunch page.

## Launch-day switch

On the official launch date, set `PRELAUNCH_GATE_ENABLED=false` in the production environment and redeploy. The request gate and prelaunch-only sitemap will then stop applying, restoring normal access and sitemap discovery without deleting code. Keep the access-key and signing-secret values stored securely; they are no longer used while the gate is disabled.

## Operational notes

- Existing admin/client/workforce authentication remains in place; this gate is an additional temporary outer layer, not a replacement.
- The preview cookie expires after 12 hours. Re-enter the access key when it expires.
- To end a preview session immediately, send `DELETE` to `/api/prelaunch-access` from the browser session or clear the `tgo_prelaunch_preview` cookie.
- Keep private access keys out of screenshots, public posts, and shared devices.

## Access-key rotation

To rotate access, replace PRELAUNCH_ACCESS_KEY with a newly generated random value and redeploy. Replacing PRELAUNCH_ACCESS_SECRET invalidates all existing preview cookies immediately. Keep the two values independent and store them only in the hosting provider's encrypted environment-variable manager.


## Public launch-list form

The prelaunch form requires an explicit consent flag on both client and server. The subscriber record stores the consent timestamp, source (`prelaunch-page`) and notice version (`2026-12-01`). The current TGO project has no Turnstile site or secret key configured, so the two Turnstile feature flags are set to `false` in Vercel until a project-approved bot-verification provider is configured. The form still uses its honeypot field and existing submission throttling. Do not represent the form as Turnstile-protected while those flags are disabled.
