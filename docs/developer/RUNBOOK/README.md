# Runbook & Launch Checklist — Restoria

Last checked: 2026-12-05

Two jobs: the **launch checklist** (§1, what to do before a site goes public) and **recovery** (§2, what to do when
something breaks). §3 holds operating notes and §4 the security reference for developers.

How to use it when something is wrong: find your symptom in the table below, go to that section, and do the numbered
steps in order. Each step says what you should see afterwards. If you do not see it, stop and read the "If it goes
wrong" box under the steps.

Companions: [`DEVELOPER-GUIDE.md`](../DEVELOPER-GUIDE/README.md) (setup and deploy), [`ACCESS-MODEL.md`](../ACCESS-MODEL/README.md) (who
owns which account) and [`TAKEOVER.md`](../TAKEOVER/README.md) (a developer taking a site over). The Owner's editor guide,
their Greek everyday guide, their client delivery playbook and their own manuals are in the Restoria repository only, so they
are named in words here.

**Find your symptom**

| Symptom | Go to |
|---|---|
| Which domains or Brevo keys expire soon? | §2p |
| The live site shows a mistake or looks broken after a publish | §2a (roll back), or §2b (wrong text or photo) |
| A publish says Publish failed («Αποτυχία δημοσίευσης»), never starts or is slow | §2l |
| The editor answers with a refusal (`not_configured`, `busy`, …) | §2g |
| A key or password must be replaced | §2c |
| The newsletter or contact form fails for visitors | §2d |
| A site must go offline, or come back | §2e |
| The PC is new, broken or lost | §2f |
| A domain must be connected | §2h |
| Upgrade all… («Αναβάθμιση όλων…») stopped | §2j |
| The Doctor leaves, or the Owner stops | §2k |
| A test site must be removed completely | §2m |
| Is every live site up and on the right version, without opening the editor? | §2n |
| The client list must be backed up every day, or brought back from that backup | §2o |

---

## In this folder

<!-- docs-index:start -->
- [1. Launch checklist (per site, before it goes indexable)](01-1-launch-checklist-per-site-before-it-goes/README.md)
- [2. Recovery procedures](02-2-recovery-procedures/README.md)
- [3. Operating notes](03-3-operating-notes.md)
- [4. Security](04-4-security/README.md)
- [Try it](05-try-it.md)
<!-- docs-index:end -->
