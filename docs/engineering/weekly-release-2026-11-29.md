# Weekly release gate — 29 November 2026

**Review time:** 29 November 2026, 15:34 Africa/Lagos (14:34 UTC)  
**Repository:** testimonygboroye/tgo-devstudio-prime  
**Inspected default branch:** main  
**Default-branch commit:** [bfc976827a72ca86fae436ecdd5ba1b081c635a5](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/bfc976827a72ca86fae436ecdd5ba1b081c635a5)

## Release decision

**No deployment was performed by this review.** No merged-but-undeployed release candidate was identified. All current open PRs remain unmerged, and the two additional TGO DevStudio Prime release-named branches are diverged from main. No PR was merged, no production setting was changed, no migration or production-data operation was run, and no secret value was read.

The existing production deployment of TGO DevStudio Prime was already live before this review. Its post-deployment checks are not completely green; see the project section below.

## Repository discovery and evidence limits

The connected GitHub account returned seven repositories. Six are active product repositories in this release cycle:

1. [TGO DevStudio Prime](https://github.com/testimonygboroye/tgo-devstudio-prime)
2. [TGO Flow](https://github.com/testimonygboroye/tgo-flow)
3. [Airmark](https://github.com/testimonygboroye/airmark-app)
4. [TruVote](https://github.com/testimonygboroye/truvote-election-platform)
5. [TGO Inkorbit](https://github.com/testimonygboroye/tgo-inkorbit)
6. [Camverse](https://github.com/TGO-DevStudio/camverse)

The Supabase repository was excluded as infrastructure. Render also references testimonygboroye/tgo-devstudio-backend, but that repository was not returned in the accessible GitHub list and a direct repository lookup returned 404; it was not treated as an accessible product repository.

GitHub does not expose local working trees. Therefore, uncommitted workstation changes cannot be verified in this run. The inventory below covers visible remote branches, commits, PRs, checks and deployment records only.

All six inspected main branches currently report branch protection disabled (protected=false). This weakens the release gate and is recorded as a portfolio blocker.

## Release inventory

### 1. TGO DevStudio Prime

- Main: [bfc9768](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/bfc976827a72ca86fae436ecdd5ba1b081c635a5).
- Open, unmerged PRs: [#127](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/127), [#123](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/123), [#106](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/106), [#101](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/101), [#97](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/97), [#95](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/95), [#89](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/89), [#88](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/88), [#87](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/87), [#86](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/86), [#84](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/84), [#77](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/77), [#45](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/45), [#44](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/44), [#43](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/43), [#42](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/42), [#15](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/15), and [#14](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/14).
- Main CI run [46265904476](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/46265904476): 36/36 unit suites passed; configured lint passed; TypeScript/production build passed; Semgrep passed; deploy job succeeded; Vercel browser E2E passed. The Render browser E2E failed on the public commercial-catalogue assertion: the test expected 62 package-price entries but received 65. This is a post-deploy release-check failure and may be a stale hard-coded test expectation rather than a product defect; it must be reconciled before the next release.
- PR #127 quality failed at unit tests (one failure in platform-activity-learning.test.ts; 146 other tests passed). PR #123 passed unit tests/lint but failed TypeScript build, including missing TaskItem.operationPayload typing and a strict Mongoose filter type mismatch in communicationsTaskRunner. PR #101 has failed Netlify preview checks. PRs #95, #89, #88, #84 and #15 have failing quality checks; #45 has a failing public-smoke check. PRs #106, #97, #87, #86, #77, #44, #43, #42 and #14 have successful core quality checks; #43 public-smoke also passed. All remain unmerged and are not deployment candidates.
- Two additional committed branches have no open PR: [fix/notifications-support-ux-final-release](https://github.com/testimonygboroye/tgo-devstudio-prime/tree/fix/notifications-support-ux-final-release), head be15a35182aa956e6d6a5443a9260a160e893669, is 12 commits ahead and 7 behind main; [fix/notifications-support-ux-release](https://github.com/testimonygboroye/tgo-devstudio-prime/tree/fix/notifications-support-ux-release), head 04c800474df90298c389fb79f4644cd37d4d8ca8, is 19 ahead and 7 behind. Both are diverged and were left untouched.
- Deployment: Render service [tgo-devstudio-prime](https://dashboard.render.com/web/srv-d9qiekss728c739upmqg) and Vercel production are on main commit bfc9768. Vercel production deployment was created at 2026-11-29 13:08:49 UTC. Vercel smoke checks returned HTTP 200 for the homepage, /services and /api/health; health returned status=ok and database=connected. The Render service metadata was updated at 13:11:36 UTC; direct Render HTTP smoke was not available through the web-fetch path used in this review.
- Merged-but-undeployed: none identified. The deployed commit matches main.
- Release blocker: the Render E2E package-count mismatch remains unresolved. Also, Render auto-deploys on every commit to main and the GitHub CI workflow has a deploy job on main pushes; this does not enforce the requested weekly-only deployment policy.

### 2. TGO Flow

- Main: [3c5bda5](https://github.com/testimonygboroye/tgo-flow/commit/3c5bda54aed2526a71bd7179ab4588ebf8147ff9).
- Open, unmerged PRs: [#3](https://github.com/testimonygboroye/tgo-flow/pull/3), [#2](https://github.com/testimonygboroye/tgo-flow/pull/2), [#1](https://github.com/testimonygboroye/tgo-flow/pull/1).
- PR #3 frontend tests/lint/production build and backend tests/TypeScript build passed. PR #2 frontend and backend checks are failed. PR #1 backend test check passed.
- Main's existing workflow runs backend tests; its latest visible main check is successful but dates from 7 August. Frontend quality gates are present on PR #3 but are not yet merged into main.
- Deployment: Render frontend [tgo-flow](https://dashboard.render.com/static/srv-d9gsmh6rnols73ema2o0) is on main commit 3c5bda5. Render API [tgo-flow-api](https://dashboard.render.com/web/srv-d9glsau1a83c73f1ffgg) is on 16261ca. Comparing 16261ca to main shows the eight later commits change README/client files only; no server-root change is waiting for backend deployment.
- Merged-but-undeployed: none identified. No deployment performed.

### 3. Airmark

- Main: [417e81d](https://github.com/testimonygboroye/airmark-app/commit/417e81d2fb4967f80503e17f8211b113dca624d0).
- Open, unmerged PR: [#1](https://github.com/testimonygboroye/airmark-app/pull/1).
- PR #1 backend and frontend quality jobs both passed. The visible main-branch backend check from 13 October failed while its frontend check passed; that result is old and is not a fresh failure against the current PR head.
- Deployment: Vercel production is on main commit 417e81d. Legacy Render frontend [airmark-frontend](https://dashboard.render.com/static/srv-da2oi6lg1s2s73d4ukhg) is on 6ab49b4; comparing it with main shows the intervening changes are root package/Vercel configuration and backend Dockerfile, not frontend source. Render backend [airmark-backend](https://dashboard.render.com/web/srv-da2oc5s9v7es73cn3ns0) is on 417e81d.
- Deployment-policy conflict: the user's Vercel-only Airmark preference is not reflected by Render; both Render services still have auto-deploy enabled on main. No settings were changed.
- Merged-but-undeployed: none identified. PR #1 remains unmerged and was not deployed.

### 4. TruVote

- Main: [b74ff51](https://github.com/testimonygboroye/truvote-election-platform/commit/b74ff5150ab74f1a1a92c1b14b6072ad4d5fedc2).
- Open, draft, unmerged PR: [#1](https://github.com/testimonygboroye/truvote-election-platform/pull/1).
- Main has no workflow directory. PR #1 adds quality gates, but both backend TypeScript build and frontend lint/production-build jobs failed. GitHub's job-log endpoint returned BlobNotFound for both jobs, so the actual failing commands and causes could not be verified.
- Deployment: Render frontend [truvote-frontend](https://dashboard.render.com/static/srv-daf8b8tg1s2s73df0dtg) is on main b74ff51. Render backend [truvote-backend](https://dashboard.render.com/web/srv-daf88m740ujc73a3jps0) is on 022db7b. Comparing that backend commit with main shows the later commit changes frontend files only; no backend-root code is waiting for deployment.
- Release blocker: PR #1 must produce diagnosable passing backend and frontend checks before merge/release consideration. No deployment performed.

### 5. TGO Inkorbit

- Main: [410e938](https://github.com/testimonygboroye/tgo-inkorbit/commit/410e9384d77e90591b0787d9574d70bc99beb24d).
- Open, unmerged PRs: [#13](https://github.com/testimonygboroye/tgo-inkorbit/pull/13), [#12](https://github.com/testimonygboroye/tgo-inkorbit/pull/12), [#11](https://github.com/testimonygboroye/tgo-inkorbit/pull/11), [#10](https://github.com/testimonygboroye/tgo-inkorbit/pull/10), and [#2](https://github.com/testimonygboroye/tgo-inkorbit/pull/2).
- Main has repeated failed encrypted-mirror runs: 16 mirror failures, two skipped build-worker checks and one failed verify check are visible in the current check history. The mirror workflow runs root-level npm ci and npm run backup:sync, while main has no root package.json or package-lock.json. This is a strong source-level mismatch and likely cause, but the failed job logs were unavailable, so the exact failing step is not confirmed.
- PR #13 has seven failed checks; PR #12 verify failed; PR #11 source detection failed and its build/install jobs were skipped; PR #10 verify failed; PR #2 has failed verify/build-worker/mirror and preview checks. The PR #12 and PR #10 job logs were unavailable.
- The Inkorbit project blueprint was not found in the available Library search. No roadmap assumptions or new product development were made in this release review.
- Security/operations concern: main's quality workflow requests contents:write and merges main into the PR head, then pushes the generated lockfile back to that branch. This is broader write access than a normal verification job needs and should be redesigned as a least-privilege workflow before relying on it as a release gate.
- Deployment: Render services [tgo-inkorbit](https://dashboard.render.com/static/srv-dbt6vrs9v7es73ccm9b0) and [tgo-inkorbit-web](https://dashboard.render.com/web/srv-dbt6g3uc6qcc73asd0dg) are both configured to auto-deploy from foundation/phase-0-final. Their latest deployed commit is c23eab19, which is the head of open, unmerged PR #2. The branch comparison reports 2,275 commits ahead and 25 behind main. The service metadata does not identify whether these are production or staging, so the current exposure cannot be classified confidently.
- Critical owner action: confirm whether those two Render services are intended staging/preview environments. If they are production, the release source must be reconciled with main and the unmerged branch must not be treated as an approved release. No service setting or deployment was changed.

### 6. Camverse

- Main: [4cab3a7](https://github.com/TGO-DevStudio/camverse/commit/4cab3a701363524134292bf119c5658884ee53ba).
- Open, draft, unmerged PRs: [#2 — admin permission-scope isolation](https://github.com/TGO-DevStudio/camverse/pull/2) and [#3 — academic timetable](https://github.com/TGO-DevStudio/camverse/pull/3).
- Main CI passed server TypeScript build, lint and tests plus client typecheck/production build. Both PR #2 and PR #3 have successful server and client checks.
- Deployment: Render [camverse-client](https://dashboard.render.com/static/srv-d9mdrgijnfac7390pq50) and [camverse-server](https://dashboard.render.com/web/srv-d9m8j695efls73cmvib0) are configured to deploy main; both are on main commit 4cab3a7.
- The Camverse Flagship Blueprint v1.2 was found in Library. It says deployment requires a separate explicit product-owner instruction. No merged release candidate exists in this cycle, so no Camverse deployment was attempted. Keep that stricter approval gate for future releases.
- Merged-but-undeployed: none identified.

## Cross-project release and deployment controls

- No open PR was merged or deployed. All listed PRs are unmerged; no uncommitted working tree was accessible.
- No merged-but-undeployed code change was identified after comparing deployed commits with each service's relevant source root. TGO Inkorbit is an exception in the opposite direction: its Render services currently follow an unmerged PR branch.
- Render reports autoDeploy=yes with autoDeployTrigger=commit for the inspected services across all six products. A main-branch merge can therefore trigger an immediate deployment rather than waiting for the weekly release cycle. TGO DevStudio Prime also has a main-push deploy job. The requested weekly-only deployment policy is not technically enforced by the current platform settings.
- All six main branches report branch protection disabled. Required PR reviews and required quality checks are therefore not enforced at the branch level.
- No deployment candidate required migration or environment-variable inspection. No production secret values were read, no production settings were changed and no rollback was initiated.
- No local lint/typecheck/test/build commands were run in this release-only runtime. The report records observable GitHub Actions results; unavailable job logs are explicitly marked as such.

## Owner actions required before the next release window

1. Disable or replace commit-triggered auto-deploy for the Render services (and the TGO Prime main-push deploy job) with an explicit weekly promotion process. This review did not change production settings.
2. Enable main-branch rulesets requiring reviewed PRs and successful required checks for all six product repositories.
3. Resolve the TGO DevStudio Prime Render smoke mismatch (62 expected vs 65 received) and the failing PR #127/#123 checks before selecting further changes for release.
4. Make TGO Flow PR #2 checks green and merge-order dependencies clear; merge PR #3 only through the normal owner review process.
5. Confirm Airmark's intended deployment target and disable/retire the still-auto-deploying Render services if Vercel is the sole intended target.
6. Restore diagnosable TruVote CI and pass both backend and frontend quality jobs.
7. Confirm whether TGO Inkorbit's Render services are staging or production; fix the root backup-runtime mismatch and reduce CI workflow write permissions.
8. Keep Camverse deployment approval separate and explicit under its blueprint.

## Status classification

| Project | Uncommitted | Committed but unmerged | Merged but undeployed | Deployed state |
|---|---|---|---|---|
| TGO DevStudio Prime | Not observable | 18 open PRs plus two diverged release-named branches | None identified | Render and Vercel main bfc9768 |
| TGO Flow | Not observable | PRs #1–#3 | None identified for service roots | Render frontend main 3c5bda5; backend 16261ca with no later server-root changes |
| Airmark | Not observable | PR #1 | None identified | Vercel production main 417e81d; legacy Render components have no later relevant source-root changes |
| TruVote | Not observable | Draft PR #1 | None identified for backend root | Render frontend main b74ff51; backend 022db7b with later frontend-only changes |
| TGO Inkorbit | Not observable | PRs #2 and #10–#13 | None identified | Render static/web services on unmerged PR #2 head c23eab19 |
| Camverse | Not observable | Draft PRs #2–#3 | None identified | Render client/server main 4cab3a7 |

---

This is a documentation-only release record. It does not authorize a merge, change deployment settings, or replace the separate approval required for Camverse.


## Reporting delivery

- The required model-visible parent notification was attempted after this report was committed.
- The notification action returned HTTP 404 (Action not found) before invocation, so no parent notification was delivered.
- This delivery failure is recorded here; the report and portfolio remain available through [PR #130](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/130).


### Documentation review PR status

- The report and portfolio update are in [PR #130](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/130), branch docs/weekly-release-2026-11-29, head 61cb77fa484db9f8973e43e555f333afbe60c52d.
- PR #130 remains open and unmerged. Its quality and Semgrep checks were still in progress at the final check.
