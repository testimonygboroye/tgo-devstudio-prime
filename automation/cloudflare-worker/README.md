# TGO portable automation scheduler

This Worker is already deployed as tgo-platform-automation and runs every five minutes on Cloudflare Workers. It is independent of Render/Vercel application compute and does not require a paid Render Cron Job.

## Production bindings

The deployed Worker currently has:
- APP_BASE_URL: the Vercel production alias serving TGO DevStudio Prime.
- PLATFORM_AUTOMATION_CRON_SECRET: a Cloudflare secret matched to the application's protected cron secret.
- MANUAL_TRIGGER_SECRET: a separate secret used only for manual runs.

Secret values are intentionally not stored in this repository.

## Jobs

The Worker calls these protected routes on each five-minute tick:
- webhook delivery
- sales follow-ups
- executive reports
- marketing campaigns
- support escalation
- engagement expiry
- analytics snapshot
- AI employee schedule execution
- chatbot and AI employee chat recovery

Each route is called with the protected bearer secret. The Worker requires a JSON API response (so an HTML 404 page returned with HTTP 200 cannot be mistaken for success), checks HTTP and application-level failure states, and logs only status/path summaries. Raw endpoint response bodies are never written to Worker logs.

## Deploy and operate

The repository uses the existing Wrangler configuration in this directory. To deploy a source update, use the repository's pinned Wrangler version and authenticated Cloudflare account from this directory. Do not copy secrets into source code or terminal history.

- Worker health endpoint: /health
- Protected manual trigger: POST /run with Authorization: Bearer MANUAL_TRIGGER_SECRET
- Cron cadence: */5 * * * * (UTC)

Change APP_BASE_URL only when the production application origin changes. Keep PLATFORM_AUTOMATION_CRON_SECRET synchronized between the app and Worker.
