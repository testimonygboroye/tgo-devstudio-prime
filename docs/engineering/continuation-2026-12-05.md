# Engineering continuation — 2026-12-05

**Run time:** 15:40 Africa/Lagos (UTC+1)  
**Repository:** `testimonygboroye/tgo-devstudio-prime`  
**Default branch inspected:** `main` at [`365f40c5878abcbc11b16934428325f69733a835`](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/365f40c5878abcbc11b16934428325f69733a835)  
**Review branch:** `fix/verify-vercel-render-redirect-20261205` at [`89edd9a332cc345c62b5571e2703afe4b802dd07`](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/89edd9a332cc345c62b5571e2703afe4b802dd07)  
**Pull request:** [#164 — verify Vercel compatibility redirect to Render](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/164)

## Work completed

Inspected README, root package scripts, architecture docs, recent commits, open PRs, CI workflow, the current Vercel routing configuration and deployment state.

Implemented a CI-only correction in `.github/workflows/ci.yml`:
- Replaced the obsolete expectation that Vercel itself serves the prelaunch HTML with a contract check for the configured redirect to Render.
- Accepts only HTTP 301/302/307/308 and the expected Render `/prelaunch` destination.
- Fails immediately and explicitly on HTTP 402 or an unexpected status/destination rather than retrying for ten minutes.
- Both public-page E2E content probes now follow redirects, so the Vercel compatibility URL is checked against the canonical Render response after redirect.

This is maintenance of an existing deployment check, not a new product feature. It does not deploy or change production configuration.

## Verification

- New PR CI [#47532171810](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47532171810): **passed**.
- New PR Semgrep [#47532171819](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47532171819): **passed**.
- Existing main CI [#47518040996](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47518040996): install, unit tests, targeted ESLint and production build passed; Render prelaunch smoke check passed; Vercel production readiness step failed.
- Exact main CI commands observed: `npm ci --no-audit --no-fund --prefer-offline`, `npm test -- --runInBand`, targeted `npx eslint`, `npm run build`. The Vercel check then received HTTP 402. Browser E2E steps were not reached.
- No local test suite was run in this runtime.

## Vercel / Render state

Read-only Vercel inspection found:
- Project: `tgo-devstudio-prime`, project ID `prj_ZIe8oQRJKT28Bxs9M6UW7kNkZqE0`.
- Project API reports `live: false`.
- The latest recorded production deployment is READY, but it is on older commit `6e4ee75d322f967b76f4cbb5d12ebb6e2da750fa`, not current main.
- Fetching `https://tgo-devstudio-prime.vercel.app/prelaunch` returned HTTP 402, `Payment Required`, with Vercel header `x-vercel-error: DEPLOYMENT_DISABLED`.

This is not evidence of a source build failure or proof of a payment charge. Vercel has explicitly disabled the deployment. The current main redirect configuration cannot work through that domain until the project is enabled and the redirect configuration is deployed. Render's prelaunch smoke check passed in the same main CI run.

**Owner action needed:** open the [Vercel TGO DevStudio Prime project](https://vercel.com/testimonygboroye/tgo-devstudio-prime), review the deployment-disabled notice and re-enable/unpause the project if Vercel offers that control. If the dashboard does not provide a self-service action, follow the notice/support path shown by Vercel. Do not buy a plan or approve a charge merely to clear this report.

## Other review state

- [PR #161](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/161) checks pass, but its base is stale and GitHub reports it non-mergeable against current main; refresh/revalidate before merge review.
- [PR #164](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/164) is draft, unmerged and undeployed. Its CI and Semgrep pass.
- No open issues were returned by the current GitHub issue search.

## Security and deployment

- No secrets were read, printed or changed.
- No production database, customer record, migration or payment data was touched.
- No PR was merged and no deployment was initiated.
- Current main is committed but the new redirect change is not deployed to Vercel. The older Vercel production deployment is marked READY but its project/domain is disabled. Render prelaunch responded successfully; this run did not establish its exact deployed commit SHA.

## Next actions

1. Owner resolves the Vercel `DEPLOYMENT_DISABLED` state.
2. On the separate weekly release cycle, deploy only the merged current-main redirect after checking the Vercel target and rollback path.
3. Refresh stale PR #161 and revalidate its checks.
4. Keep daily changes on review branches and do not treat a green CI-only PR as a production release.


## Final report-head verification
- After publishing the report/log/portfolio, the final branch head `8e0541421b8d622572916c4e76b2a100b1ebb42d` passed CI [#47532480409](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47532480409) and Semgrep [#47532480375](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47532480375).
- This PR check does not execute the main-only live deployment probes. The main-branch Vercel domain remains independently blocked by HTTP 402 `DEPLOYMENT_DISABLED` until Vercel is re-enabled.


## Additional PWA maintenance found during the same run
- Inspected the current PWA install capture, portal install button, service worker, manifest and offline page after the recent PWA-related main commits.
- Found that `appinstalled` persisted a per-portal `confirmed-installed` marker indefinitely. If the PWA is later removed and the browser offers `beforeinstallprompt` again, the stale marker could keep the UI showing `Installed` and suppress the new install offer.
- Opened test-backed maintenance [PR #165](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/165), head [`c58d44e`](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/c58d44ebd5f767048edddb296556267bce05eadc). It clears the marker when a fresh browser offer arrives (unless the page is already standalone), synchronizes the global and portal install controls, and adds pure state-resolution tests.
- PR #165 CI [#47533032409](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533032409) and Semgrep [#47533032348](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533032348) subsequently passed. PR #165 is draft, unmerged and undeployed.


## Final PWA and redirect PR verification
- [PR #164](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/164) final report head [`699c1806`](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/699c18069f935caaa9c5436b434187d01d438e51) passed CI [#47533148773](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533148773) and Semgrep [#47533148610](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533148610).
- [PR #165](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/165) PWA reinstall-state fix at [`c58d44eb`](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/c58d44ebd5f767048edddb296556267bce05eadc) passed CI [#47533032409](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533032409) and Semgrep [#47533032348](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533032348). The tests cover standalone mode, persisted marker, and a fresh browser install offer.
- Both PRs remain draft/open, unmerged and undeployed. The Vercel project remains disabled with `DEPLOYMENT_DISABLED`; these PR CI results do not re-enable or deploy the production redirect.


## Latest final-head checks
- [PR #164](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/164) current report head [`f63fcce9`](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/f63fcce9380a397bf17c9d7babc4752e4a9aab85) passed CI [#47533826210](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533826210) and Semgrep [#47533826256](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533826256). The live Render/Vercel checks are intentionally skipped on PR events; the main-only Vercel domain remains disabled.
- [PR #165](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/165) PWA reinstall-state fix remains green on [CI #47533032409](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533032409) and [Semgrep #47533032348](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/47533032348).

## Follow-up — 5 December 2026, 16:07 Africa/Lagos

Rechecked current main, the two new maintenance PRs, the notification PR, CI runs and the deployment smoke-test state. No application source file was changed in this follow-up; the work was verification, PR evidence updates and portfolio reporting.

### Branches and review state
- Main: 365f40c5878abcbc11b16934428325f69733a835.
- PR #164 branch fix/verify-vercel-render-redirect-20261205: 22 commits ahead, 0 behind main; head aa29ca2408d0b4c97c47fcfca7f269f842178d18; draft, open, unmerged, undeployed.
- PR #165 branch fix/pwa-reinstall-state-20261205: 4 commits ahead, 0 behind main; head c58d44ebd5f767048edddb296556267bce05eadc; draft, open, unmerged, undeployed.
- PR #161 notification work: head 069f8101114e8b1badfbae3bb7d27597a670e2a3; 17 commits ahead and 23 behind current main, so refresh/revalidation is required before merge review.

### Verification
- PR #164 CI #47534198494 passed unit tests, targeted ESLint, TypeScript and production build. Semgrep #47534198467 passed. PR-only live deployment/browser steps were skipped.
- PR #165 CI #47533032409 passed unit tests, targeted ESLint, TypeScript and production build. Semgrep #47533032348 passed.
- PR #161 CI #47366975174 and Semgrep #47366975184 passed on its report-updated head, but those results do not validate the current main base after 23 commits of divergence.
- Main CI #47518040996 passed the Render prelaunch smoke check but the Vercel compatibility check received HTTP 402 with DEPLOYMENT_DISABLED. The current Vercel project is disabled; the source build itself passed.

### Security, privacy and release state
No credentials, production data, migrations or deployment configuration were changed. No merge or production deployment was initiated. The Vercel 402 is an account/project availability blocker, not evidence of a code-build failure or a reason to purchase a paid plan.

### Next actions
Refresh PR #161 against current main and re-run checks. The owner must decide whether to keep the Vercel compatibility domain and re-enable the project only if a no-cost/self-service path exists; otherwise keep Render as the canonical live destination and document Vercel as unavailable.
