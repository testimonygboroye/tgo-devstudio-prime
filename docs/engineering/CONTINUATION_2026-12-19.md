# TGO DevStudio Prime — engineering continuation (2026-12-19)

**Run time:** 2026-12-19 15:45 WAT  
**Default branch baseline:** [main — 6b9d0fb54bd01eefe74d7b3e08bd168515eca729](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/6b9d0fb54bd01eefe74d7b3e08bd168515eca729)  
**Review branch:** `fix/prime-public-smoke-contracts-20261219`  
**Latest code head:** [9ab7aa1980ad3b1e28aa8ef72c0d5453a6cda338](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/9ab7aa1980ad3b1e28aa8ef72c0d5453a6cda338)  
**PR:** [#187 — preserve legal footer links and align browser regression checks](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/187)

## Inspection

Maintenance-only scope. Reviewed README, package scripts, relevant public-site docs and implementation, recent main commit, open PRs/issues, CI workflow, Playwright failures, and the Vercel project/deployment state. No open GitHub issues were returned. The Vercel project has no preview deployment for this review branch; production remains on main commit 6b9d0fb.

## Reproducible findings and implementation

The latest main CI browser run [#50476316334](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50476316334) reached the live Render target but failed four public smoke assertions because the suite no longer matched the current app:
- the service catalogue test expected removed `/services/catalogue/family` and legacy service-card selectors/counts, while the current route redirects to `/service-packages`;
- the capabilities test expected the removed `.services-card` markup and a fixed count of 41;
- the homepage media test expected `object-fit: cover`, while the current image component intentionally uses `contain` to keep the full artwork visible;
- the admin-route test treated the unauthenticated `/admin/login` screen as a protected dashboard leak, although it is only the sign-in boundary.

A separate footer issue was confirmed in `SiteFooter.tsx`: custom footer settings replaced fallback sections wholesale, so required legal/privacy routes could disappear when a Founder saved a shorter custom footer.

**Changed files**
- `src/lib/publicSite/footerLinks.ts` — added a pure, non-mutating helper that restores missing required legal links without duplicating configured links.
- `src/lib/publicSite/__tests__/footerLinks.test.ts` — added tests for custom sections, duplicate prevention and empty footer configuration.
- `src/components/public/SiteFooter.tsx` — preserve all five existing legal/privacy routes while retaining custom footer links and the current layout.
- `e2e/public-smoke.spec.ts` — follow the current service-package route hierarchy, test the current category/service structure without hard-coded counts, assert the existing image-fit contract, and treat an unauthenticated sign-in screen as the authentication boundary rather than an authenticated admin page.
- `.github/workflows/ci.yml` — run live-production Playwright checks only through explicit `workflow_dispatch` against a selected already-deployed host. Daily source-only pushes continue to run unit tests, scoped lint and production build without waiting on a production deployment.
- `README.md` — document the manual post-release browser verification contract.

## Verification

PR [#187](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/187), latest code head [9ab7aa19](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/9ab7aa1980ad3b1e28aa8ef72c0d5453a6cda338):
- `npm ci --no-audit --no-fund --prefer-offline` — passed in CI.
- `npm test -- --runInBand` — **45 suites, 178 tests passed**.
- `npx eslint` on the configured platform/client/public paths — passed.
- `npx eslint` on the configured founder-operations/analytics paths — passed.
- `npm run build` — Next.js production build and TypeScript validation passed.
- Semgrep [#50502748675](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50502748675) — passed.
- Latest follow-up CI [#50502748695](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50502748695) — **45 suites / 178 tests passed**, both scoped ESLint jobs passed, Next.js production build and TypeScript validation passed. Playwright install/run steps were skipped as intended for a pull request.
- Playwright was **skipped by design** on this source-only PR; it remains available through manual dispatch after the intended commit reaches the chosen host. This is not reported as an E2E pass.

## Security, privacy and data integrity

- No authentication, authorization, tenant, payment, integration or data-retention rule was weakened.
- Required legal routes remain reachable; configured footer links are preserved and duplicates are avoided.
- The admin login page remains unauthenticated sign-in only; this change does not expose an admin session or dashboard.
- No credentials, secrets, production records, migrations or database writes were introduced.

## Status

- Code and tests: committed on the review branch.
- PR #187: open, mergeable, unmerged.
- Deployment: not deployed. Vercel returned zero preview deployments for this branch; latest production deployment is associated with main commit 6b9d0fb.
- Main's earlier browser run remains failed on stale assertions; the new PR's unit/lint/build/Semgrep checks pass. Manual browser verification remains incomplete until a release is intentionally deployed and the workflow is dispatched against that host.

## Next actions

1. Review PR #187 and merge only through the normal owner review process.
2. After a weekly release reaches its intended host, manually dispatch Playwright against that exact host.
3. Continue maintenance-only review of the remaining public journeys and admin access boundaries.

## Follow-up run — 2026-12-19 16:12 WAT

### Repository and review state
- Main baseline: [6b9d0fb](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/6b9d0fb).
- Review branch: `fix/prime-public-smoke-contracts-20261219`; source head before this documentation update: [0933e7a](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/0933e7ac1ff5f265cc005970129ae04e05a9bb57).
- PR [#187](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/187) remains open, mergeable and unmerged. No open GitHub issues were returned.
- Rechecked README, root package scripts, current PR diff, recent main history, CI and Semgrep. Maintenance-only scope retained.

### Work and user-visible result
- No new product-source edit was justified in this pass. Existing PR #187 continues to preserve legal footer links and correct the public browser smoke-test contract without adding pages or changing product direction.
- This run adds only this continuation record; no new public/admin UI behavior is claimed.

### Verification
- [CI #50503036653](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50503036653): passed unit tests, both scoped ESLint jobs and TypeScript/Next production build.
- [Semgrep #50503036745](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50503036745): passed.
- Playwright browser E2E was intentionally skipped because no deployment was created for this review branch. It must be manually dispatched against a deliberately selected reachable host after a release.
- No local commands were run in this connected session.

### Security, data and release
- No credentials, secrets, production records, migrations or database writes were introduced.
- No deployment or preview deployment was triggered. PR #187 is committed but unmerged and undeployed.

### Incomplete items and next actions
- Manual browser E2E remains outstanding until a separately authorized release is available.
- Correction to the earlier 15:26 report: a fresh inspection of main [6b9d0fb](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/6b9d0fb54bd01eefe74d7b3e08bd168515eca729) confirms `src/models/ScheduledOperation.ts`, `src/models/WebsiteAccessControl.ts` and `src/lib/analytics/periods.ts` are present. PR #187's current source-head TypeScript/Next build also passed in [CI #50503036653](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50503036653). The earlier missing-import blocker is therefore stale and is not carried forward as a current issue.
- Next: owner-review PR #187 and run browser E2E after an authorized release.
