# TGO outbound email gateway

Deploy this service on a VPS with a dedicated static public IPv4 address. Point a DNS name such as `mail-gateway.tgodevstudio.com` to that address and terminate HTTPS at a reverse proxy (Caddy/Nginx). Do not expose the service over plaintext internet.

Required gateway environment variables: `TGO_EMAIL_GATEWAY_SECRET` (long random secret), `BREVO_API_KEY` (Brevo v3 API key), `BREVO_SENDER_EMAIL` (verified Brevo sender), `PORT=8080`.

Application environment variables on every TGO host: `TGO_EMAIL_GATEWAY_URL=https://mail-gateway.tgodevstudio.com/v1/email` and the same `TGO_EMAIL_GATEWAY_SECRET`. Authorize only the VPS static IP in Brevo Authorized IPs. Never authorize the current Vercel/Render dynamic egress IPs. Restrict inbound traffic to HTTPS and rotate the gateway secret if exposed.

Health check: `GET /health`. The gateway does not store message bodies or credentials. Keep gateway access logs free of request bodies and secrets.
