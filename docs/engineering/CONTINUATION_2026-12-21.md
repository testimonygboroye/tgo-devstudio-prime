# TGO DevStudio Prime — engineering continuation (2026-12-21)

**Run window:** 2026-12-21; run started 15:35 WAT, finalized after read-only deployment audit  
**Repository:** testimonygboroye/tgo-devstudio-prime  
**Main baseline:** [6b9d0fb54bd01eefe74d7b3e08bd168515eca729](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/6b9d0fb54bd01eefe74d7b3e08bd168515eca729)  
**Report branch:** docs/engineering-status-2026-12-21-run11  
**Scope:** maintenance and quality only; no new product pages, modules, or redesigns.

## Inspection
- Read README, package scripts, Phase 0 risk register, API route inventory, current proxy, admin path helper, admin shell, dashboard and command-deck entry files.
- Checked main history, open PRs, open issues (none), CI workflow and current route tree.
- The source tree contains src/app/command-deck/page.tsx and its login route. The proxy's default private path is command-deck. This verifies source presence, not live-host behaviour.
- The main CI workflow runs npm ci, npm test -- --runInBand, scoped ESLint and the production build. Existing PR #187's quality and Semgrep checks passed.

## Findings and implementation
No application-code change was justified in this run.

The reported /command-deck not-found issue is not reproduced by the current source tree: an explicit page and login route exist. The current production response, ADMIN_PATH value and deployed commit were not revalidated in this daily run, so the live incident is not declared resolved.

Existing maintenance PR:
- [PR #187](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/187), branch fix/prime-public-smoke-contracts-20261219, head [5618a7ee7f387dc5a15d1bc68ecd16a19229fe53](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/5618a7ee7f387dc5a15d1bc68ecd16a19229fe53).
- [CI #50505891534](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50505891534) passed; [Semgrep #50505891466](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50505891466) passed.
- PR #187 remains open, unmerged and undeployed.

The existing PR #177 contains broader founder-governance/analytics feature work. It was not modified; that work is outside this repository's current maintenance-only scope.

## Security and privacy
- Reviewed the proxy's CSRF-origin handling, hidden internal /admin routes, private admin path, access-gate flow and audit logging.
- No authentication, permission, tenant, validation or data-retention controls were changed.
- No credentials, environment values, production data or deployment settings were read or modified.

## Tests and build
- No new local test or build was run because no application source changed.
- Existing PR #187 CI quality and Semgrep results above are the available passing evidence.
- Live /command-deck browser smoke test remains unverified; no deployment or preview was created.

## Status
- Application changes this run: none.
- Report: committed on the report branch.
- Existing PR #187: committed, open, unmerged, undeployed.
- Deployment: none; daily-run deployment is prohibited.
- Blocker: Netlify Deploy Previews must remain disabled before opening or updating a Prime PR, otherwise documentation-only PRs can create preview deployments.
- User action: disable Deploy Previews in the Prime Netlify project before PR-based review is resumed; confirm the intended ADMIN_PATH value during the separate runtime investigation.
- Next: verify the live route and host environment during an approved non-deployment inspection; continue conservative maintenance only.


## Deployment-state audit (read-only)
- Render service tgo-devstudio-prime is configured to auto-deploy main, has PR previews disabled, and its live deployment is [6b9d0fb](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/6b9d0fb54bd01eefe74d7b3e08bd168515eca729), matching current main.
- Netlify production is still [c96ec977](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/c96ec9774558d0b57e2ba7a5367ee837dbe9b031) from 18 December, while main is 6b9d0fb from 19 December. GitHub compare reports six commits ahead on main, including [49a059b7](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/49a059b7a20ee27ec1545168ed5153012dc39331) and [60d2f138](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/60d2f138113fd77e4a0c5961eac62081443bdc3d), which add the command-deck route/login handling.
- Therefore the command-deck source fix is on Render's live commit but is not yet in Netlify production. This is a concrete merged-but-undeployed Netlify release gap and likely explains the Netlify route discrepancy. No HTTP smoke test was run.
- Recent Netlify deploy-preview records are from the 19 December documentation branch, not this run. No new PR or preview was created here.
- Weekly-release blocker: run the full Prime checks and review the six-commit Netlify diff, confirm Netlify's deploy target and rollback, then release only in the separately authorized weekly cycle. No deployment was started in this daily run.


### Exact deployment evidence
- Render production URL https://tgo-devstudio-prime.onrender.com — live commit 6b9d0fb, deployed 2026-12-19 10:28:22 UTC (matches main).
- Netlify production URL https://tgodevstudioprime.netlify.app — published commit c96ec977, published 2026-12-18 17:38:58 UTC (six commits behind main).
- No live HTTP smoke test was run in this read-only audit; CI evidence is recorded above.


## Live route evidence
Netlify observability recorded two GET requests to https://tgodevstudioprime.netlify.app/command-deck on 2026-12-21 at 14:12 UTC; both returned HTTP 404 from the Next.js server handler. The currently published Netlify commit is c96ec977, which predates the main-branch command-deck route additions in 49a059b7 and 60d2f138. This confirms the Netlify production 404 and its release gap.
Render is live on main commit 6b9d0fb, which contains the route fixes, but no matching Render request logs were available in the inspected window. The connected Vercel team does not list the Prime Vercel project, so Vercel runtime status remains unverified.
No deployment was initiated. Weekly release action: run the full Prime checks, inspect the six-commit diff and rollback target, then publish the already-merged main commit to Netlify only during the authorized weekly cycle.


### Vercel deployment evidence
Vercel production alias https://tgo-devstudio-prime.vercel.app is READY on deployment dpl_2efaeYZ1ZCdqx8bY5XG6wiW8M86B, commit [6b9d0fb](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/6b9d0fb54bd01eefe74d7b3e08bd168515eca729), created 2026-12-19 10:28:22 UTC. That commit contains the command-deck route fixes. No request-level Vercel smoke test was available. Current evidence therefore confirms the 404 on Netlify only; Render and Vercel are on the fixed main commit, but their live route response was not independently proven.
