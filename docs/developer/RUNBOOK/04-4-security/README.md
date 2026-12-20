# 4. Security

What the engine defends, which file enforces each defense, and how to confirm it on a live
site. The code-side guards are pinned by unit tests (`npm test`, which CI runs), so a change
that weakens one fails CI; what no test can see — the Access application, the repo's Dependabot
settings, the headers a deploy actually serves — is checked by hand (§4e, §4f).

## In this folder

<!-- docs-index:start -->
- [4a. Secrets inventory](01-4a-secrets-inventory.md)
- [4b. Access and sessions](02-4b-access-and-sessions.md)
- [4c. API guards](03-4c-api-guards.md)
- [4d. Response headers](04-4d-response-headers.md)
- [4e. Dependencies and CI](05-4e-dependencies-and-ci.md)
- [4f. Live smoke checks](06-4f-live-smoke-checks.md)
<!-- docs-index:end -->
