# First hour: fresh PC to a running editor

This path is for **Windows 11** (the editor's launcher, backup and key encryption are Windows-only). Plan for about
an hour, most of it waiting. Each step says what you should see and what to do if you do not.

1. **Check Node and Git.** Open Git Bash or PowerShell and run `node -v`, `npm -v` and `git --version`.
   You should now see: `v24.…` for Node, `11.…` for npm, and a Git version. The repository pins `24.22.1` in
   `.nvmrc`; any Node 24 works.

   > **If it goes wrong:** Node is 22 or older, or npm is 10: install Node 24 from nodejs.org (the "LTS" button, or a
   > version manager such as `mise` or `nvm-windows`), open a **new** window and check again. With npm 10, step 3
   > fails (the lockfile is built for npm 11). `git` not found: install Git for Windows.

2. **Get access and clone.** The repository is **private**. Ask the Owner to add your GitHub account to it, and accept
   the invitation email. Install the GitHub CLI (`gh`, from cli.github.com) and run `gh auth login`. Answer: GitHub.com,
   HTTPS, "Login with a web browser", then type the one-time code the window shows. Then run:

   ```bash
   gh auth status
   git clone https://github.com/restoria95/Restoria.git
   cd Restoria
   ```

   You should now see: `Logged in to github.com` from `gh auth status`, then `Cloning into 'Restoria'…` and a
   `Restoria` folder that holds `package.json`. Clone into a short path outside OneDrive, for example `C:\Dev\`.

   > **If it goes wrong:** `Repository not found` means the invitation is not accepted yet, or `gh` is signed in as
   > another account (`gh auth status` shows which). No access at all: ask the Owner for the zip that
   > `npm run package-editor` makes ("Packaging a copy for a colleague", §9), unzip it, and continue at step 3.

3. **Install the packages.** In the `Restoria` folder run `npm ci`. It takes **about 3 minutes** on a normal PC (longer
   when the antivirus scans every file).
   You should now see: a last line like `added NNN packages`, no line that starts with `npm error`, and a
   `node_modules` folder. Lines that start with `npm warn` are normal. The install also creates the `src/generated/`
   files by itself.

   > **If it goes wrong:** a lockfile error (`npm ci` says `package.json and package-lock.json are not in sync`, or
   > rejects the lockfile) means the wrong Node or npm: go back to step 1. A network error: run it again. `EBUSY` or
   > `EPERM`: the antivirus is holding a file; wait a minute and run it again.

4. **Move the temporary folder (once per terminal window).** The checks create many git repositories in the
   temporary folder, and an antivirus that scans that folder makes them several times slower. Point `TEMP` and `TMP`
   at a folder of your own. If your antivirus allows, exclude that folder from scanning.

   Git Bash:

   ```bash
   export TEMP="$USERPROFILE/restoria-tmp-tests" TMP="$USERPROFILE/restoria-tmp-tests"
   mkdir -p "$TEMP"
   ```

   PowerShell:

   ```powershell
   $env:TEMP = $env:TMP = "$env:USERPROFILE\restoria-tmp-tests"
   New-Item -ItemType Directory -Force $env:TEMP | Out-Null
   ```

   You should now see: nothing printed. `echo $TEMP` (Git Bash) or `$env:TEMP` (PowerShell) shows the new folder.
   The setting lasts for that window only: in a new window, set it again. (`npm run test:local` does the same for the
   unit tests alone.)

   Run one `npm run check` (or `npm test`) at a time per temporary folder. Every step writes `check-<step>.log` there,
   so a second run at the same time overwrites the first run's logs, and the double load makes the time-limited tests
   fail falsely.

5. **Run the full check.** In the same window run `npm run check`. The first run takes **about 6.5 minutes** on an idle PC,
   and up to 45 minutes while other heavy programs run (most of it in `test`). It prints one line when each step ends,
   and nothing in between.
   You should now see: lines such as `ok tsc …s`, `ok lint …s`, `ok editor-labels …s`, `ok test …s`, `ok build …s`,
   `ok audit-headings …s`, `ok audit-routes …s`, `ok bundle-budget …s`, `ok pinned-pages …s` (the seconds differ on your PC), then
   `All steps passed in …s.` Check the exit code: `echo $?` in Git Bash, `$LASTEXITCODE` in PowerShell. It must be
   `0`. The folder `out/` now holds the built site.

   > **If it goes wrong:** a line `FAIL <step> …s` stops the run and prints the last 40 lines of that step's log; the
   > whole log is `check-<step>.log` in your temporary folder. A failing `tsc` or `lint` on a fresh clone is not
   > normal: check that step 3 ended cleanly and that `git status` shows nothing changed. A `test` step that takes
   > 15 minutes or more on an idle PC means step 4 was skipped. Exit code `2` means the run skipped the build (`-- --skip-build`):
   > that is never a full pass.

6. **Start the editor.** Run `npm run editor` (engine repository only: a client repository has no such script). The first start builds the editor into `.next-editor/`: from one to
   several minutes, depending on the PC. Later starts take a few seconds.
   You should now see: `editor: building the editor…` (first time) or `editor: the build in .next-editor is up to
   date.`, then Next's `Ready` line. Open <http://127.0.0.1:3200/>: it opens the dashboard My sites («Οι ιστότοποί μου»)
   (the address becomes `http://127.0.0.1:3200/restoria`), with no sites yet. The editor opens in English; Editor
   language («Γλώσσα επεξεργαστή»): ΕΛ | EN at the top right switches it. Stop the editor with Ctrl+C in its
   window.

   > **If it goes wrong:** `another editor … is already starting or running on port 3200` means one is open in
   > another window: use it or close it. A build error: run `npm run check` (step 5) to see the real cause. Nothing
   > at the address: wait for `Ready`, and use `127.0.0.1`, not the computer's network name (the editor answers only
   > this computer).

Next: make a test site: New site… («Νέος ιστότοπος…») → Site without a client… («Ιστότοπος χωρίς πελάτη…») → a Name in
the list («Όνομα στη λίστα») → under Start from («Αφετηρία») choose Office example (complete, with sample texts)
(«Παράδειγμα ιατρείου (πλήρες, με δείγματα κειμένων)»), not the preselected Ready template → Create
(«Δημιουργία»). It is the fictional Papadopoulos office; look around. The editor's own manual is the Owner's `EDITOR-GUIDE.md` (Restoria repo). Publishing needs a Cloudflare key
and a `gh` login with the `workflow` permission (§2 and §9); you need neither for the six steps above.
