# Cross-project portfolio status — 29 November 2026

**Updated:** 29 November 2026, 15:34 Africa/Lagos  
**Release decision:** No deployment performed; no merged-but-undeployed release candidate identified.  
**Full dated release report:** [Weekly release gate — 29 November 2026](weekly-release-2026-11-29.md)

## Active product repositories

| Project | Main commit | Open PRs | Current CI/release signal | Deployment |
|---|---|---:|---|---|
| [TGO DevStudio Prime](https://github.com/testimonygboroye/tgo-devstudio-prime) | [bfc9768](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/bfc976827a72ca86fae436ecdd5ba1b081c635a5) | 18 | Main tests/lint/build/Semgrep passed; Render browser E2E failed because the test expected 62 package prices but observed 65. PR #127 unit test and #123 typecheck fail. | Render + Vercel on main bfc9768; Vercel homepage/services/health returned 200 and database connected. |
| [TGO Flow](https://github.com/testimonygboroye/tgo-flow) | [3c5bda5](https://github.com/testimonygboroye/tgo-flow/commit/3c5bda54aed2526a71bd7179ab4588ebf8147ff9) | 3 | PR #3 frontend/backend checks pass; PR #2 checks fail; PR #1 backend test passes. | Render frontend on main; backend commit 16261ca has no later server-root changes. |
| [Airmark](https://github.com/testimonygboroye/airmark-app) | [417e81d](https://github.com/testimonygboroye/airmark-app/commit/417e81d2fb4967f80503e17f8211b113dca624d0) | 1 | PR #1 backend/frontend checks pass; old main backend check failure is from 13 October. | Vercel production on main 417e81d; legacy Render services still auto-deploy main despite Vercel-only preference. |
| [TruVote](https://github.com/testimonygboroye/truvote-election-platform) | [b74ff51](https://github.com/testimonygboroye/truvote-election-platform/commit/b74ff5150ab74f1a1a92c1b14b6072ad4d5fedc2) | 1 | Draft PR #1 backend and frontend jobs fail; GitHub job logs unavailable. Main has no workflow directory. | Render frontend main b74ff51; backend 022db7b with later frontend-only changes. |
| [TGO Inkorbit](https://github.com/testimonygboroye/tgo-inkorbit) | [410e938](https://github.com/testimonygboroye/tgo-inkorbit/commit/410e9384d77e90591b0787d9574d70bc99beb24d) | 5 | Repeated main backup-mirror failures; all current PR checks have failures/skips. Root backup workflow references npm commands while main has no root package manifest. | Render static/web services currently track unmerged PR #2 branch foundation/phase-0-final at c23eab19. Confirm staging vs production. |
| [Camverse](https://github.com/TGO-DevStudio/camverse) | [4cab3a7](https://github.com/TGO-DevStudio/camverse/commit/4cab3a701363524134292bf119c5658884ee53ba) | 2 | Main and both PR #2/#3 server/client CI checks pass. | Render client/server on main 4cab3a7; blueprint requires separate explicit owner deployment instruction. |

## Release inventory

- All visible open PRs remain unmerged; none was merged or deployed by this review.
- No merged-but-undeployed changes were found after comparing each deployed service's relevant source root with main.
- Two TGO DevStudio Prime release-named branches are committed but unmerged and diverged: final-release branch be15a35 (12 ahead, 7 behind) and release branch 04c8004 (19 ahead, 7 behind).
- Uncommitted workstation changes are not observable through GitHub's repository/PR APIs.
- Supabase was excluded as infrastructure. Render references testimonygboroye/tgo-devstudio-backend, but GitHub did not expose that repository (404); it is not included in this six-project inventory.

## Portfolio-wide release blockers

1. All six main branches report branch protection disabled.
2. Render services are configured with autoDeploy=yes and autoDeployTrigger=commit. TGO DevStudio Prime also has a main-push deploy job. This does not enforce weekly-only deployment.
3. TGO DevStudio Prime post-deploy Render E2E is red on a 62-versus-65 package-count assertion.
4. TGO Inkorbit Render services track an unmerged branch; owner must confirm whether they are staging or production.
5. Airmark's Render services remain auto-deploying despite the Vercel-only deployment preference.
6. TruVote CI failures are not diagnosable because GitHub job logs are unavailable.
7. Camverse deployment requires the separate explicit approval specified in its blueprint.

## Reporting references

- TGO DevStudio Prime previous engineering report: [PR #87](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/87).
- TGO Flow previous engineering report: [PR #2](https://github.com/testimonygboroye/tgo-flow/pull/2).
- Airmark previous engineering report: [PR #1](https://github.com/testimonygboroye/airmark-app/pull/1).
- TruVote previous engineering report: [PR #1](https://github.com/testimonygboroye/truvote-election-platform/pull/1).
- TGO Inkorbit previous engineering report: [PR #10](https://github.com/testimonygboroye/tgo-inkorbit/pull/10).
- Camverse previous engineering report: [PR #2](https://github.com/TGO-DevStudio/camverse/pull/2).

No application code, production settings, credentials, migrations or user data were changed in this release review.


## Notification delivery

- A model-visible parent notification was attempted after publishing the report.
- The notification action returned HTTP 404 (Action not found) before invocation; no separate parent notification was delivered.
- Full report and review links remain in [PR #130](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/130).


## Documentation review PR

- Weekly report and portfolio update are proposed in [PR #130](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/130), head 61cb77fa484db9f8973e43e555f333afbe60c52d.
- PR #130 remains open and unmerged; quality and Semgrep checks were still running at the final status check.
