# 2n. Fleet health check without the editor open

`npm run fleet-health` asks every published site, with 20 requests at a time and GET only, for its public
`/build-info.json` and its home page, and prints a short report. It needs no key and no editor. It reads the editor's
sites folder (`RESTORIA_SITES_DIR`, else `data/sites/`): the address and the commit the editor recorded for each site.
Sites never published or switched off are counted, not asked. A test with 2,000 fake sites finishes in seconds; a real
run is bounded by the sites' answer time (20 at a time, 15 seconds at most per request).

| The report says | Meaning | What to do |
|---|---|---|
| wrong commit | The live site runs another commit than the editor last published (a failed or stuck build, or a later change outside the editor) | §2l. A commit pushed under 15 minutes ago is only a «still building» notice |
| HTTP error (4xx, 5xx) | The home page or `/build-info.json` answers with an error | §2a if it followed a publish; otherwise §2d |
| no answer | Neither the domain nor the workers.dev address answered, or the browser would refuse the address's certificate. When only the domain is silent and workers.dev answers, the line says «… did not answer; read at …»: the site is up, but its own address is not | Open the address in a browser; §2e if the site was switched off on purpose (a switched-off site is not asked) |
| no commit named | `/build-info.json` answers but names no commit (an old or broken build) | §2l, then publish again |
| still building (notice) | The recorded commit was pushed under 15 minutes ago; not a failure | Nothing; the next run shows the result |
| certificate | The certificate ends in under 14 days, or could not be read | §2h: check the domain's status in Cloudflare |
| noindex (notice) | The home page tells search engines to stay away. Expected until a site is launched (§1a); it does not fail the exit code unless you add `--fail-on-noindex` | After launch, a site still noindex is a problem |

The exit code is 0 for a clean report, 1 when any site has a problem, 2 when the sites folder cannot be read. Every run
adds one line to `data/fleet-health/runs.jsonl` (`RESTORIA_DATA_DIR`) and rewrites `data/fleet-health/last-report.json` (per site: commit match, home page, read time), which the handover guide reads for its failed-build note. `npm run fleet-health -- --digest` also writes and
prints the weekly digest, `data/fleet-health/digest-<date>.txt`: the checks of the last 7 days, the sites still failing
and the ones that had a problem and are fine now. The script sends nothing; read the file. Options: `--concurrency <n>`
(default 20), `--sites <folder>`, `--data <folder>`.

**Schedule it with Windows Task Scheduler** (the editor does not need to be open; the PC must be on):

1. Start menu → Task Scheduler → Create Task…
2. General: name `Restoria fleet health`; «Run only when user is logged on».
3. Triggers → New… → Daily, at a time the PC is on (for example 09:00).
4. Actions → New… → Start a program. Program: `cmd.exe`. Arguments:
   `/c cd /d "<full path of the Restoria folder>" && npm run fleet-health >> data\fleet-health\last-run.txt 2>&1`
   (run the command once by hand first, so the `data\fleet-health` folder exists). On a packaged copy the command finds its
   folders by itself (`%USERPROFILE%\Restoria-data\sites` and `\data`), but the redirect must point there too:
   `/c cd /d "<full path of the program folder>" && npm run fleet-health >> "%USERPROFILE%\Restoria-data\data\fleet-health\last-run.txt" 2>&1`.
5. Make a second task `Restoria fleet health digest`: trigger Weekly, Monday 09:05; the same action with
   `npm run fleet-health -- --digest` in place of `npm run fleet-health`.
6. Settings: tick «Run task as soon as possible after a scheduled start is missed».

You should now see: after «Run» on the task, `data\fleet-health\last-run.txt` holds the report; Task Scheduler's «Last Run Result»
is `0x0` for a clean report and `0x1` when a site has a problem.

> **If it goes wrong:** `0x2` means the sites folder was not found or holds no site, or an option is wrong: check the path in step 4. Run
> `npm run fleet-health` in the folder by hand to see the same report on screen.
