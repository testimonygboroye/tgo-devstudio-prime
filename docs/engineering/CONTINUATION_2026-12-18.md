# Engineering continuation — 18 December 2026

Run started: 15:06 WAT (Africa/Lagos). Report reflects the completed GitHub checks available at publication.

## Repository inspection

- Repository: testimonygboroye/tgo-devstudio-prime
- Main baseline: 871e59f010cc96cee55b37327d4c6a6710edad46
- Reviewed README, package scripts, recent main commits, open PRs, CI workflow, proxy/host routing, public 404, hero markup, public AI pricing runtime and public smoke tests.
- No open issue was returned by the repository issue search.

## Implemented

Code branch: fix/prime-public-smoke-and-pricing-safety-20261218  
Commit: [876605a46e2ddc0894c75d5932eb5ba88afc2721](https://github.com/testimonygboroye/tgo-devstudio-prime/commit/876605a46e2ddc0894c75d5932eb5ba88afc2721)  
PR: [#181](https://github.com/testimonygboroye/tgo-devstudio-prime/pull/181)

Changed files:
- src/lib/ai/published-pricing.ts — added a pure resolver that returns only enabled, published package prices, validates positive finite amounts and currency codes, and explicitly lists missing records.
- src/lib/ai/__tests__/published-pricing.test.ts — added five regression tests for complete, partial, absent, invalid-currency and zero-price catalogues.
- src/lib/ai/chatbot-runtime.ts — public price questions now use the deterministic catalogue resolver and do not fall through to an LLM when price records are missing. Missing prices are disclosed; no estimate is fabricated.
- e2e/public-smoke.spec.ts — made internal-route checks aware of the active prelaunch redirect, made 404 recovery-link checks independent of CMS copy, tested the actual hero img element after scrolling, skipped portal-login assertions when the production prelaunch gate redirects, and removed hardcoded live price amounts from the smoke assertion.

User-visible result: public AI price questions are grounded in published catalogue records. Missing or disabled package records are explicitly identified and referred for a scoped quotation instead of being guessed by a model. Existing pages and navigation were not expanded or redesigned.

## Verification

PR CI: [#50314283203](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50314283203) — passed.
Semgrep: [#50314283336](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50314283336) — passed.

Exact checks recorded by CI:
- npm ci --no-audit --no-fund --prefer-offline — passed.
- npm test -- --runInBand — passed, 40 suites / 157 tests.
- ESLint — passed with 0 errors; 15 warnings remain.
- npm run build — passed.
- Semgrep — passed.
- Browser E2E — skipped for pull_request events by the existing workflow condition. The changed Playwright assertions were therefore not executed in this PR run.

The previous main-branch public smoke run [#50260740338](https://github.com/testimonygboroye/tgo-devstudio-prime/actions/runs/50260740338) failed on deployment-aware assertions: the prelaunch gate redirected internal routes, CMS-configured 404 labels differed from hardcoded test text, the hero is an img inside a picture rather than a CSS background, and live package amounts were hardcoded in the test. PR #181 corrects those assumptions, but its E2E changes still need an authorized test run against the existing public deployment.

## Security and privacy review

- No credentials, tokens or secrets were added or logged.
- No database writes, migrations, permissions changes or deployment actions.
- The pricing resolver accepts only positive finite published values and never invents missing amounts.
- No new dependency or paid service.

## Incomplete items and blockers

- Public browser E2E remains unverified on PR #181 because the workflow skips it for pull_request events. Do not claim browser acceptance until a permitted E2E run completes.
- The live production catalogue's completeness was not independently verified against the production database; missing records will now be disclosed by the code.
- Existing unrelated open PRs #174, #176 and #177 remain separate review items.

## Release state

- Source: committed on fix/prime-public-smoke-and-pricing-safety-20261218.
- PR: open, unmerged.
- Deployment: not attempted; undeployed.
- Production data: unchanged.

## Next actions

1. Review PR #181 and run the public smoke suite against the existing approved public deployment without deploying.
2. Confirm the enabled catalogue records for the four requested package tiers.
3. Continue review of the existing operations and CI PRs; do not merge during daily maintenance.
