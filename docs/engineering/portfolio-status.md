# Engineering portfolio status

**Last updated:** 10 December 2026, 15:05 Africa/Lagos (UTC+1)  
**Latest consolidated report:** [Portfolio engineering report — 10 December 2026](portfolio-report-2026-12-10.md)

## Active products

| Repository | Current status | Latest report |
|---|---|---|
| [TGO DevStudio Prime](https://github.com/testimonygboroye/tgo-devstudio-prime) | PWA install-state PR #165; CI and Semgrep passed; live redirect smoke test not run | [Continuation](continuation-2026-12-10.md) |
| [TGO Flow](https://github.com/testimonygboroye/tgo-flow) | PR #1/#2/#3 checks passed; PR #2/#3 diverged and require reconciliation | [Continuation](https://github.com/testimonygboroye/tgo-flow/blob/docs/engineering-status-2026-12-10/docs/engineering/continuation-2026-12-10.md) |
| [Airmark](https://github.com/testimonygboroye/airmark-app) | Public socket/WebRTC security PR #4 checks passed; stacked on PR #1 | [Continuation](https://github.com/testimonygboroye/airmark-app/blob/docs/engineering-status-2026-12-10/docs/engineering/continuation-2026-12-10.md) |
| [TruVote](https://github.com/testimonygboroye/truvote-election-platform) | 2FA and quality-gate PR #1 checks passed; unmerged | [Continuation](https://github.com/testimonygboroye/truvote-election-platform/blob/docs/engineering-status-2026-12-10/docs/engineering/continuation-2026-12-10.md) |
| [TGO Inkorbit](https://github.com/testimonygboroye/tgo-inkorbit) | GridFS first-write backup fix PR #35 checks passed; backup integrity still unverified | [Continuation](https://github.com/testimonygboroye/tgo-inkorbit/blob/fix/inkorbit-gridfs-backup-first-run-20261210/docs/engineering/continuation-2026-12-10.md) |
| [Camverse](https://github.com/TGO-DevStudio/camverse) | Blueprint-led Phase 0 security PR #8 checks passed; deployment authorization outstanding | [Continuation](https://github.com/TGO-DevStudio/camverse/blob/docs/engineering-status-2026-12-10/docs/engineering/continuation-2026-12-10.md) |

## Portfolio rules

- Daily runs implement, test and publish reviewable changes only; no production deployment.
- Weekly release cycle is separate and must verify merged/release-ready status, checks, migrations, secrets, target and rollback before deployment.
- Camverse deployment additionally requires its blueprint-specific explicit authorization.
- No PR is merged by this automation.
- `testimonygboroye/supabase` is excluded because it is a fork of upstream `supabase/supabase`, not an active user-owned product.
