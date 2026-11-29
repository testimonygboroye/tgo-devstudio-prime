# TGO AI Employee Automation

## Execution model

TGO uses two complementary execution paths:

- **Event-triggered work** runs after a customer action is durably saved. The HTTP request returns without waiting for the model call; the Next.js post-response task prepares a draft and stores its state on the related record.
- **Recurring work** is checked by the protected platform automation workflow every five minutes. The cron route provisions default schedules for enabled, readiness-verified AI employees and executes due schedules with an atomic schedule claim.

The scheduler is portable at the application layer. The current production workflow calls the Render production origin; Vercel remains the second production deployment and browser-smoke target.

## Default role cadence (Africa/Lagos)

| Role | Default cadence | Execution path |
| --- | --- | --- |
| Customer support / customer service | On every new ticket or client reply | Event-triggered draft |
| Sales / business development | On client enquiry and sales follow-up events | Event-triggered draft + existing sales follow-up job |
| Security / cybersecurity | Hourly | Scheduled review |
| QA / testing / site quality | Every 6 hours | Scheduled review |
| Project delivery / project management | Every 4 hours | Scheduled review |
| SEO | Daily at 08:00 | Scheduled review |
| HR / workforce | Daily at 09:30 | Scheduled review |
| Marketing / content | Daily at 10:00 | Scheduled review |
| Finance / accounting | Daily at 17:00 | Scheduled review |
| Business intelligence | Daily at 18:00 | Scheduled review |
| General operations | Daily at 07:00 | Scheduled review |

A manually configured schedule takes precedence. Employees must be enabled and readiness-verified before a recurring schedule is provisioned. Daily token limits, concurrency limits and existing provider routing are preserved.

## Live evidence available to scheduled reviews

The scheduled AI workforce receives a read-only, privacy-safe snapshot containing public HTTP checks for /, /robots.txt and /sitemap.xml; aggregate counts for support, enquiries, contacts, projects, leads, invoice and expense records, analytics events and active staff; and recent audit-event action/module/outcome metadata.

The snapshot intentionally excludes customer message bodies, names, contact details, payment details, credentials and other private content. Connected Google Search Console, advertising, social and external security telemetry are not represented unless a dedicated authorised integration executor supplies them. Employees must clearly state when data is unavailable and must not invent inspection results.

## Customer response workflow

New client support tickets, customer replies to existing support tickets and client enquiries (including project/service enquiries) trigger a draft after the record is saved. The draft is stored with status, generation timestamp, source-message version and provider/model metadata. The founder/staff user reviews and edits it before sending. A draft is never sent automatically.

## Approved learning

Staff support and client-enquiry responses can be reviewed for reusable communication principles. The learning reviewer rejects unprofessional, unsafe, sensitive or low-quality material; identifiers and references are redacted before review; only abstract reusable principles are stored as company-approved shared memories. Future support and enquiry drafts retrieve these approved memories. This is provider-independent retrieval memory, not model-weight fine-tuning.

## Text refinement

The staff-only refinement endpoint is invoked only when a person clicks the refinement control. It preserves the original intent and factual claims, does not send the message, and records a minimal audit event. Current integrations include the support reply composer, client enquiry response composer and unified internal communications composer.

## Safety boundaries

Scheduled reviews are read-only and reporting-focused. AI customer responses remain drafts. Financial transactions, contracts, external communications, permission changes, security-sensitive changes, destructive operations and production deployments remain approval-gated unless a separate explicit bounded permission and executor is implemented and verified. AI output is not evidence that an external action has occurred.
