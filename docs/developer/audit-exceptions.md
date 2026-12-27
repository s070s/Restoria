# npm audit — accepted exceptions

Last checked: 2026-12-27

**In one sentence:** when `npm audit` complains, compare it with this page. A problem that can reach a visitor's
browser or a site's Worker is fixed at once; anything else is written down here with its reason and a date to look
again, so nobody has to judge it from scratch.

## Where things stand

Reviewed 2026-12-27 on `next` 16.4.6, `react` and `react-dom` 19.3.1, `eslint` 9.39.5, `eslint-config-next` 16.4.6,
`sharp` 0.35.5 and `wrangler` 4.153.0: `npm audit` and `npm audit --omit=dev` both report **0 advisories**.
The two of December 2026 (`semver` moderate, `minimatch` low, both in the lint and build tools only) were same-major patches and
were applied: `semver` 6.3.2 and 7.8.6, `minimatch` 11.0.13.

**There are no accepted exceptions right now.** **Re-review by:** 2027-01-30, or sooner when `npm audit` reports
anything.

## Why a fix is sometimes not taken

Keep these in mind when an advisory shows up later. They are the reasons earlier exceptions were accepted, so the same
reasoning applies if the same shape comes back.

- **A "fix" that is a downgrade.** npm's resolver sometimes offers `fixAvailable` as a much older version (for example
  `eslint-config-next@0.2.4`, or `wrangler` 4.15.2). That is not a fix. Do not apply it; record the advisory here and
  look again when a real newer release exists.
- **A "fix" that is a major upgrade.** A new major version of a tool (for example `eslint` 10) is a deliberate
  migration project, not an audit-driven patch. Record it here, then plan the migration.
- **Tools that never ship.** `eslint`, its plugins, `shadcn` and the local simulator inside `wrangler` run only on the
  Owner's PC or in CI. They are never in a deployed site, so an advisory on them waits for a normal upgrade. It is
  not "dev only" if the package also appears in the shipped site or the Worker (see step 2 below).
- **ReDoS** means a text pattern that can be made very slow with a crafted input. It matters where a visitor can send
  that input, and not in a lint tool that only reads our own files.

## How to review

1. Run `npm audit`. If the count or the severities changed, something new appeared.
2. A new **high or critical** advisory that is reachable in the shipped static site or in the Cloudflare Worker
   (`src/worker/*.ts`, bundled by `wrangler deploy`) is **fixed at once**, not recorded here. These packages ship, so
   an advisory on any of them is never "dev only": `zod` is bundled into every site Worker (the form and newsletter
   checks, through the shared schemas in `src/lib/`); `next`, `react`, `react-dom`, `radix-ui` and the other
   `dependencies` in `package.json` run in every visitor's browser and in the Owner's local editor. Re-check this list
   when the Worker or the browser bundle gains a package.
3. A new **moderate or low** advisory, or one whose `fixAvailable` is a major-version jump or a downgrade, is added
   below with the reason and a re-review date.
4. A `fixAvailable` that is a genuine same-major patch is applied, not recorded as an exception.

## Exceptions

None at the moment. Add each new entry like this:

```
### <package> (<severity>) — accepted <date>, re-review by <date>
- Advisory: <what it is, in a sentence>
- Why accepted: <not reachable in the shipped site or Worker, or the fix is a downgrade or a major migration>
- Action: <what to do and when to look again>
```

## Try it

On your own copy of the repository, with no accounts.

1. **Read the report.** Run `npm audit` and `npm audit --omit=dev`. — *Correct looks like:* both end with
   `found 0 vulnerabilities`, which matches "Where things stand".
2. **Decide on a made-up advisory.** Suppose `npm audit` reported a high advisory on `zod` with `fixAvailable` as a
   same-major patch. Using "How to review", decide what to do. — *Correct looks like:* you fix it at once (step 2:
   `zod` is bundled into every site Worker), apply the patch, and do not write it down as an exception.
