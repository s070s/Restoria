<#
  Restoria: ξεκινά τον editor με διπλό κλικ (plan 39, task 7). Saved as UTF-8 WITH BOM so Windows PowerShell 5.1
  shows the Greek text; keep it that way, and keep the syntax to what stock Windows PowerShell 5.1 understands
  (no ??, no &&, no PowerShell 7 cmdlets).

  What it does, in order:
    1. If Restoria's editor already runs on port 3200 (its dashboard sends the header X-Restoria-Editor), it only
       opens the browser. Another program on that port gets a plain message instead, and nothing is opened.
    2. If another double-click is still checking or building (the launcher's named lock, or the editor's lock file
       .restoria-editor-3200.lock with a live process, scripts\editor-lock.mjs), it only waits and then opens the
       browser: never a second editor or build.
    3. It checks for Node.js 24 or newer, Git and the GitHub CLI (gh), and offers to install what is missing (winget;
       a failed install is reported as such).
    4. If gh is not logged in, it offers a window for `gh auth login --web` (the token is never read or printed).
       Publishing needs the login, the editor does not: «Αργότερα» goes on to open the editor.
    5. If node_modules is missing (first run of a zipped copy) or no longer matches package-lock.json (after an
       update, scripts\installed-packages.mjs), it offers `npm ci` in a visible window.
    6. It starts scripts\editor.mjs in a minimized window, waits until the port answers (the first build takes
       minutes) and opens http://127.0.0.1:3200/restoria.
  A packaged copy (the file restoria-packaged.json sits in the program folder) keeps its data under
  %USERPROFILE%\Restoria-data\, so replacing the program folder never touches the sites.

  -DryRun       prints what it would do and shows no window, starts nothing, installs nothing.
  -OfferShortcut  (used by Restoria.cmd) asks once whether to put the «Restoria» icon on the Desktop.
  -RunStep      internal: the visible windows this script opens for itself (NpmCi, GhLogin).
#>
[CmdletBinding()]
param(
  [switch]$DryRun,
  [switch]$OfferShortcut,
  [ValidateSet('', 'NpmCi', 'GhLogin')][string]$RunStep = ''
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

$EditorPort = 3200
$DashboardUrl = "http://127.0.0.1:$EditorPort/restoria"
$RequiredNodeMajor = 24
$StartTimeoutMinutes = 20
$WindowTitle = 'Restoria — κλείστε αυτό το παράθυρο για τερματισμό'
$MessageTitle = 'Restoria'
$PackagedMarkerName = 'restoria-packaged.json'
# The lock file scripts\editor-lock.mjs writes for port 3200 (editorLockFileName(3200); a test keeps the two equal).
$EditorLockName = '.restoria-editor-3200.lock'
# The header Restoria's dashboard sends (EDITOR_MARKER_HEADER in src\lib\editor-mode.ts).
$EditorMarkerHeader = 'X-Restoria-Editor'
$MarkerTimeoutMilliseconds = 10000
# Only one launcher at a time may check, install and start; a second double-click waits for the first.
$LauncherMutexName = 'Local\RestoriaEditorLauncher'
# winget's «already installed» answers (0x8A15002B, 0x8A150061): the program is there, which is what we wanted.
$WingetAlreadyInstalledCodes = @(-1978335189, -1978335135)
# scripts\installed-packages.mjs exits with this when node_modules no longer matches package-lock.json.
$PackagesDifferExitCode = 1
$ProgramFolder = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path

Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[System.Windows.Forms.Application]::EnableVisualStyles()

# ---------------------------------------------------------------- small helpers

function Write-DryRun([string]$text) {
  Write-Host "[DryRun] $text"
}

function New-TopmostOwner {
  $owner = New-Object System.Windows.Forms.Form
  $owner.TopMost = $true
  return $owner
}

# One message with an OK button. In a dry run the text is printed instead.
function Show-Message([string]$text, [string]$kind = 'Information') {
  if ($DryRun) { Write-DryRun "message: $text"; return }
  $owner = New-TopmostOwner
  $icon = [System.Windows.Forms.MessageBoxIcon]::$kind
  [void][System.Windows.Forms.MessageBox]::Show($owner, $text, $MessageTitle, [System.Windows.Forms.MessageBoxButtons]::OK, $icon)
  $owner.Dispose()
}

# A question with two buttons that carry our own words. True when the first button is clicked.
# A dry run prints the question and answers yes, so the later steps show up too.
function Show-Choice([string]$text, [string]$yesLabel, [string]$noLabel) {
  if ($DryRun) { Write-DryRun "question: $text [$yesLabel / $noLabel]"; return $true }

  $form = New-Object System.Windows.Forms.Form
  $form.Text = $MessageTitle
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.TopMost = $true

  $label = New-Object System.Windows.Forms.Label
  $label.Text = $text
  $label.AutoSize = $true
  $label.MaximumSize = New-Object System.Drawing.Size(440, 0)
  $label.Location = New-Object System.Drawing.Point(20, 20)
  $form.Controls.Add($label)

  $buttonTop = $label.PreferredHeight + 40
  $yesButton = New-Object System.Windows.Forms.Button
  $yesButton.Text = $yesLabel
  $yesButton.Size = New-Object System.Drawing.Size(200, 34)
  $yesButton.Location = New-Object System.Drawing.Point(20, $buttonTop)
  $yesButton.DialogResult = [System.Windows.Forms.DialogResult]::Yes
  $noButton = New-Object System.Windows.Forms.Button
  $noButton.Text = $noLabel
  $noButton.Size = New-Object System.Drawing.Size(200, 34)
  $noButton.Location = New-Object System.Drawing.Point(260, $buttonTop)
  $noButton.DialogResult = [System.Windows.Forms.DialogResult]::No
  $form.Controls.Add($yesButton)
  $form.Controls.Add($noButton)
  $form.AcceptButton = $yesButton
  $form.CancelButton = $noButton
  $form.ClientSize = New-Object System.Drawing.Size(480, ($buttonTop + 54))

  $answer = $form.ShowDialog()
  $form.Dispose()
  return ($answer -eq [System.Windows.Forms.DialogResult]::Yes)
}

# Runs a program and returns only its exit code; its output (and any token in it) is thrown away.
function Get-ExitCode([string]$program, [string[]]$arguments) {
  $savedPreference = $ErrorActionPreference
  $ErrorActionPreference = 'Continue'
  try {
    & $program @arguments *> $null
    return $LASTEXITCODE
  } finally {
    $ErrorActionPreference = $savedPreference
  }
}

# A program installed a minute ago is not in this window's PATH yet; read the saved PATH again.
function Update-PathFromRegistry {
  $machinePath = [Environment]::GetEnvironmentVariable('Path', 'Machine')
  $userPath = [Environment]::GetEnvironmentVariable('Path', 'User')
  $env:Path = "$($env:Path);$machinePath;$userPath"
}

# The .NET error behind a failed method call (PowerShell wraps it in its own).
function Get-InnerFailure($errorRecord) {
  $failure = $errorRecord.Exception
  if ($null -ne $failure.InnerException) { $failure = $failure.InnerException }
  return $failure
}

# True when something listens on the editor's port (the editor, normally).
function Test-PortAnswers {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $pending = $client.BeginConnect('127.0.0.1', $EditorPort, $null, $null)
    $connected = $pending.AsyncWaitHandle.WaitOne(1000)
    if ($connected) { $client.EndConnect($pending) }
    return $connected
  } catch {
    return $false
  } finally {
    $client.Close()
  }
}

# True when the program on the port is Restoria's editor: its dashboard answer carries the marker header.
function Test-RestoriaAnswers {
  $request = [System.Net.HttpWebRequest]::Create($DashboardUrl)
  $request.Timeout = $MarkerTimeoutMilliseconds
  $request.AllowAutoRedirect = $false
  # The loopback address never goes through a proxy.
  $request.Proxy = $null
  $response = $null
  try {
    $response = $request.GetResponse()
  } catch {
    # An error page (404, 500) still carries the headers; a silent or refused connection has no answer at all.
    $failure = Get-InnerFailure $_
    if ($failure -is [System.Net.WebException]) { $response = $failure.Response }
  }
  if ($null -eq $response) { return $false }
  $marker = $response.Headers[$EditorMarkerHeader]
  $response.Close()
  return ($marker -eq '1')
}

# 'Restoria' when the editor answers on its port, 'Other' when another program does, 'Free' when nothing listens.
function Get-PortState {
  if (-not (Test-PortAnswers)) { return 'Free' }
  if (Test-RestoriaAnswers) { return 'Restoria' }
  return 'Other'
}

function Open-Dashboard {
  if ($DryRun) { Write-DryRun "open $DashboardUrl in the default browser"; return }
  Start-Process $DashboardUrl
}

# ---------------------------------------------------------------- programs the editor needs

function Get-NodeMajorVersion {
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) { return 0 }
  $versionText = (& node --version) | Select-Object -First 1
  if ($versionText -match '^v(\d+)\.') { return [int]$Matches[1] }
  return 0
}

# The programs that are missing, each as @{ Name = ...; WingetId = ... }.
function Get-MissingPrograms {
  $missing = @()
  if ((Get-NodeMajorVersion) -lt $RequiredNodeMajor) {
    $missing += @{ Name = "Node.js (έκδοση $RequiredNodeMajor ή νεότερη)"; WingetId = 'OpenJS.NodeJS.LTS' }
  }
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    $missing += @{ Name = 'Git'; WingetId = 'Git.Git' }
  }
  if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
    $missing += @{ Name = 'GitHub CLI (gh)'; WingetId = 'GitHub.cli' }
  }
  return $missing
}

function Test-WingetSucceeded([int]$exitCode) {
  if ($exitCode -eq 0) { return $true }
  return ($WingetAlreadyInstalledCodes -contains $exitCode)
}

# A Node.js that comes first on the PATH (nvm-windows, another installer) hides the one winget just installed or
# found, so a restart would offer the same install forever (plan 53, OPS-013). The sentence naming it, or ''.
function Get-OlderNodeText {
  Update-PathFromRegistry
  if ((Get-NodeMajorVersion) -ge $RequiredNodeMajor) { return '' }
  $nodeCommand = Get-Command node -ErrorAction SilentlyContinue
  if (-not $nodeCommand) { return '' }
  $versionText = (& node --version) | Select-Object -First 1
  return "Το Node.js $RequiredNodeMajor υπάρχει πια σε αυτόν τον υπολογιστή, αλλά πρώτο στη διαδρομή (PATH) βρίσκεται ένα παλαιότερο:`n`n  $($nodeCommand.Source) ($versionText)`n`nΑπεγκαταστήστε αυτό το παλαιότερο Node.js ή αλλάξτε το (π.χ. «nvm use $RequiredNodeMajor» αν χρησιμοποιείτε nvm) και ξεκινήστε ξανά τη Restoria. Αλλιώς ζητήστε βοήθεια από τον διαχειριστή."
}

function Install-Programs($missing) {
  if (-not (Get-Command winget -ErrorAction SilentlyContinue)) {
    Show-Message 'Δεν βρέθηκε το winget, οπότε δεν μπορώ να κάνω την εγκατάσταση μόνος μου. Ζητήστε βοήθεια από τον διαχειριστή.' 'Warning'
    return
  }
  $failedNames = @()
  foreach ($program in $missing) {
    if ($DryRun) { Write-DryRun "winget install -e --id $($program.WingetId)"; continue }
    $arguments = @('install', '-e', '--id', $program.WingetId, '--accept-source-agreements', '--accept-package-agreements')
    $installer = Start-Process -FilePath 'winget' -ArgumentList $arguments -Wait -PassThru
    if (-not (Test-WingetSucceeded $installer.ExitCode)) { $failedNames += $program.Name }
  }
  if ($DryRun) { return }

  if ($failedNames.Count -eq 0) {
    $blocker = Get-OlderNodeText
    if ($blocker) { Show-Message $blocker 'Warning'; return }
    Show-Message 'Η εγκατάσταση τελείωσε. Κλείστε αυτό το μήνυμα και ξεκινήστε ξανά τη Restoria.'
    return
  }
  $names = ($failedNames | ForEach-Object { '  - ' + $_ }) -join "`n"
  Show-Message "Η εγκατάσταση ΔΕΝ ολοκληρώθηκε για:`n`n$names`n`nΕλέγξτε τη σύνδεση στο internet και ξεκινήστε ξανά τη Restoria για να δοκιμάσετε πάλι. Αν αποτύχει ξανά, ζητήστε βοήθεια από τον διαχειριστή." 'Warning'
}

# False when the launcher must stop here.
function Confirm-Programs {
  $missing = @(Get-MissingPrograms)
  if ($missing.Count -eq 0) { return $true }

  $names = ($missing | ForEach-Object { '  - ' + $_.Name }) -join "`n"
  $text = "Για να ξεκινήσει η Restoria λείπουν αυτά τα προγράμματα:`n`n$names`n`nΜπορώ να τα εγκαταστήσω τώρα. Θα ανοίξει ένα παράθυρο εγκατάστασης· όταν τελειώσει, ξεκινήστε ξανά τη Restoria."
  if (Show-Choice $text 'Εγκατάσταση τώρα' 'Άκυρο') { Install-Programs $missing }
  # A real run stops (the user restarts after the install); a dry run goes on to show the later steps.
  return [bool]$DryRun
}

# Publishing needs the GitHub login; the editor itself does not, so a missing login is a warning, never a stop.
function Request-GitHubLogin {
  if ((Get-ExitCode 'gh' @('auth', 'status')) -eq 0) { return }

  $text = "Δεν έχετε συνδεθεί με τον λογαριασμό σας στο GitHub. Η Restoria ανοίγει και χωρίς αυτό, αλλά η δημοσίευση το χρειάζεται. Σύνδεση τώρα; Θα ανοίξει ένα παράθυρο με οδηγίες και μετά ο περιηγητής σας."
  if (-not (Show-Choice $text 'Σύνδεση τώρα' 'Αργότερα')) { return }
  if ($DryRun) { Write-DryRun 'visible window: gh auth login --web'; return }

  Start-VisibleStep 'GhLogin' | Out-Null
  if ((Get-ExitCode 'gh' @('auth', 'status')) -eq 0) { return }
  Show-Message 'Η σύνδεση με το GitHub δεν ολοκληρώθηκε. Η Restoria ανοίγει κανονικά· για να δημοσιεύσετε, ξεκινήστε ξανά τη Restoria και συνδεθείτε.' 'Warning'
}

# ---------------------------------------------------------------- first run

# Runs one of this script's own steps in a visible window and returns its exit code.
function Start-VisibleStep([string]$step) {
  $arguments = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', "`"$PSCommandPath`"", '-RunStep', $step)
  $process = Start-Process -FilePath (Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe') -ArgumentList $arguments -Wait -PassThru
  return $process.ExitCode
}

function Test-DependenciesInstalled {
  # npm writes this hidden file last, so a half-finished install does not count.
  return (Test-Path (Join-Path $ProgramFolder 'node_modules\.package-lock.json'))
}

# 'Missing', 'Changed' (an update brought other packages than the installed ones) or 'Current'.
function Get-DependencyState {
  if (-not (Test-DependenciesInstalled)) { return 'Missing' }
  $checkScript = Join-Path $ProgramFolder 'scripts\installed-packages.mjs'
  if ((Get-ExitCode 'node' @($checkScript)) -eq $PackagesDifferExitCode) { return 'Changed' }
  return 'Current'
}

function Confirm-Dependencies {
  $state = Get-DependencyState
  if ($state -eq 'Current') { return $true }

  $reason = 'Πρώτη εκκίνηση: θα εγκατασταθούν τα αρχεία του προγράμματος.'
  if ($state -eq 'Changed') { $reason = 'Η Restoria ενημερώθηκε: θα εγκατασταθούν τα νέα αρχεία του προγράμματος.' }
  $text = "$reason Χρειάζονται μερικά λεπτά και σύνδεση στο internet. Μην κλείσετε το παράθυρο που θα ανοίξει."
  if (-not (Show-Choice $text 'Συνέχεια' 'Άκυρο')) { return $false }
  if ($DryRun) { Write-DryRun 'visible window: npm ci'; return $true }

  $exitCode = Start-VisibleStep 'NpmCi'
  if ($exitCode -eq 0 -and (Test-DependenciesInstalled)) { return $true }
  Show-Message 'Η εγκατάσταση των αρχείων δεν ολοκληρώθηκε. Ελέγξτε τη σύνδεση στο internet και ξεκινήστε ξανά τη Restoria.' 'Warning'
  return $false
}

function Invoke-NpmCiStep {
  Write-Host 'Εγκατάσταση των αρχείων της Restoria. Θέλει μερικά λεπτά. Μην κλείσετε αυτό το παράθυρο.'
  Write-Host ''
  Set-Location $ProgramFolder
  & npm ci
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) { Read-Host 'Κάτι πήγε στραβά. Πατήστε Enter για να κλείσει το παράθυρο' | Out-Null }
  exit $exitCode
}

function Invoke-GitHubLoginStep {
  Write-Host 'Σύνδεση με το GitHub'
  Write-Host '  1. Πατήστε Enter όταν σας το ζητήσει· θα ανοίξει ο περιηγητής σας.'
  Write-Host '  2. Γράψτε εκεί τον κωδικό που βλέπετε σε αυτό το παράθυρο.'
  Write-Host '  3. Συνδεθείτε στο GitHub και πατήστε «Authorize».'
  Write-Host ''
  & gh auth login --hostname github.com --git-protocol https --web
  $exitCode = $LASTEXITCODE
  if ($exitCode -ne 0) { Read-Host 'Κάτι πήγε στραβά. Πατήστε Enter για να κλείσει το παράθυρο' | Out-Null }
  exit $exitCode
}

# ---------------------------------------------------------------- packaged copy

# A zipped copy keeps what the editor writes under %USERPROFILE%\Restoria-data\, never in the program folder.
function Set-PackagedDataFolders {
  $markerFile = Join-Path $ProgramFolder $PackagedMarkerName
  if (-not (Test-Path $markerFile)) { return }

  $dataRoot = Join-Path $env:USERPROFILE 'Restoria-data'
  $folders = [ordered]@{
    RESTORIA_SITES_DIR = 'sites'
    RESTORIA_REPOS_DIR = 'repos'
    RESTORIA_AUDIT_DIR = 'audit'
    RESTORIA_DATA_DIR  = 'data'
  }
  foreach ($variableName in $folders.Keys) {
    # A value set by hand wins.
    if ([Environment]::GetEnvironmentVariable($variableName)) { continue }
    $folder = Join-Path $dataRoot $folders[$variableName]
    if ($DryRun) { Write-DryRun "$variableName = $folder" }
    else { New-Item -ItemType Directory -Force -Path $folder | Out-Null }
    [Environment]::SetEnvironmentVariable($variableName, $folder, 'Process')
  }
}

# ---------------------------------------------------------------- one start at a time

$LauncherMutex = $null

# True when this launcher now holds the launcher lock; false while another launcher holds it.
function Enter-LauncherLock {
  if ($null -eq $script:LauncherMutex) {
    $script:LauncherMutex = New-Object System.Threading.Mutex($false, $LauncherMutexName)
  }
  try {
    return $script:LauncherMutex.WaitOne(0)
  } catch {
    # The launcher that held it ended without letting go (it was closed): the lock is ours now.
    if ((Get-InnerFailure $_) -is [System.Threading.AbandonedMutexException]) { return $true }
    throw
  }
}

function Exit-LauncherLock {
  $script:LauncherMutex.ReleaseMutex()
}

# The process id of an editor that is building or running from this folder (its lock file), or 0. A lock whose
# process is gone, or is no longer node, is stale: scripts\editor-lock.mjs takes it over, so it does not count.
function Get-StartingEditorId {
  $lockFile = Join-Path $ProgramFolder $EditorLockName
  if (-not (Test-Path $lockFile)) { return 0 }
  try { $text = [System.IO.File]::ReadAllText($lockFile).Trim() } catch { return 0 }
  if ($text -notmatch '^\d+$') { return 0 }

  $editorId = [int]$text
  $editorProcess = Get-Process -Id $editorId -ErrorAction SilentlyContinue
  if ($null -eq $editorProcess) { return 0 }
  if ($editorProcess.ProcessName -ne 'node') { return 0 }
  return $editorId
}

# True while another launcher, or an editor started earlier, is still on its way up.
function Test-OtherStartBusy {
  if ((Get-StartingEditorId) -ne 0) { return $true }
  if (-not (Enter-LauncherLock)) { return $true }
  # Nobody else holds the launcher lock any more; let it go again, this window only waits.
  Exit-LauncherLock
  return $false
}

# ---------------------------------------------------------------- start and wait

function Start-EditorWindow {
  if ($DryRun) { Write-DryRun "minimized window titled '$WindowTitle': node scripts\editor.mjs (in $ProgramFolder)"; return $null }

  $nodeFile = (Get-Command node).Source

  $env:RESTORIA_WINDOW_TITLE = $WindowTitle
  return Start-Process -FilePath $nodeFile -ArgumentList 'scripts\editor.mjs' -WorkingDirectory $ProgramFolder -WindowStyle Minimized -PassThru
}

# $topMost is false while waiting for another window, which may be asking a question this one must not cover.
function New-WaitForm([bool]$topMost) {
  $form = New-Object System.Windows.Forms.Form
  $form.Text = $MessageTitle
  $form.Font = New-Object System.Drawing.Font('Segoe UI', 10)
  $form.StartPosition = 'CenterScreen'
  $form.FormBorderStyle = 'FixedDialog'
  $form.MaximizeBox = $false
  $form.MinimizeBox = $false
  $form.TopMost = $topMost
  $form.ClientSize = New-Object System.Drawing.Size(420, 150)

  $label = New-Object System.Windows.Forms.Label
  $label.Text = "Άνοιγμα της Restoria…`nΗ πρώτη φορά (ή μετά από ενημέρωση) θέλει μερικά λεπτά."
  $label.AutoSize = $false
  $label.Size = New-Object System.Drawing.Size(380, 50)
  $label.Location = New-Object System.Drawing.Point(20, 15)
  $form.Controls.Add($label)

  $bar = New-Object System.Windows.Forms.ProgressBar
  $bar.Style = 'Marquee'
  $bar.Size = New-Object System.Drawing.Size(380, 18)
  $bar.Location = New-Object System.Drawing.Point(20, 70)
  $form.Controls.Add($bar)

  $cancelButton = New-Object System.Windows.Forms.Button
  $cancelButton.Text = 'Άκυρο'
  $cancelButton.Size = New-Object System.Drawing.Size(120, 30)
  $cancelButton.Location = New-Object System.Drawing.Point(280, 105)
  $cancelButton.Add_Click({ param($sender, $eventArguments) $sender.FindForm().Tag = 'cancelled' })
  $form.Controls.Add($cancelButton)
  return $form
}

# True while the start is still under way: this launcher's own editor window ($editorProcess), or, with $null,
# another launcher's start.
function Test-StillStarting($editorProcess) {
  if ($null -ne $editorProcess) { return (-not $editorProcess.HasExited) }
  return (Test-OtherStartBusy)
}

# 'Ready', 'Exited', 'Cancelled' or 'TimedOut'. $editorProcess is $null when waiting for another launcher's start.
function Wait-ForEditor($editorProcess) {
  $form = New-WaitForm ($null -ne $editorProcess)
  $form.Show()
  $deadline = (Get-Date).AddMinutes($StartTimeoutMinutes)
  $outcome = 'TimedOut'
  while ((Get-Date) -lt $deadline) {
    [System.Windows.Forms.Application]::DoEvents()
    if ($form.Tag -eq 'cancelled' -or -not $form.Visible) { $outcome = 'Cancelled'; break }
    if (Test-PortAnswers) { $outcome = 'Ready'; break }
    if (-not (Test-StillStarting $editorProcess)) { $outcome = 'Exited'; break }
    Start-Sleep -Milliseconds 500
  }
  $form.Close()
  $form.Dispose()
  return $outcome
}

function Show-WaitOutcome([string]$outcome, $editorProcess) {
  if ($outcome -eq 'TimedOut') {
    Show-Message "Η Restoria δεν άνοιξε μέσα σε $StartTimeoutMinutes λεπτά. Κοιτάξτε το παράθυρο «Restoria — κλείστε αυτό το παράθυρο για τερματισμό» στη γραμμή εργασιών: εκεί φαίνεται τι συμβαίνει." 'Warning'
  }
  if ($outcome -eq 'Cancelled') {
    Show-Message 'Η Restoria συνεχίζει να ξεκινά στο παράθυρο της γραμμής εργασιών. Αν ανοίξετε ξανά το εικονίδιο Restoria, θα περιμένει να τελειώσει και θα ανοίξει μόνο του τον περιηγητή.'
  }
  if ($outcome -eq 'Exited') {
    Show-Message "Το παράθυρο της Restoria έκλεισε πριν ξεκινήσει (κωδικός $($editorProcess.ExitCode)). Δοκιμάστε ξανά. Αν επαναληφθεί, ανοίξτε το PowerShell στον φάκελο του προγράμματος, γράψτε  npm run editor  και στείλτε στον διαχειριστή το μήνυμα που θα δείτε." 'Warning'
  }
}

# ---------------------------------------------------------------- Desktop icon (first run of Restoria.cmd)

function Request-DesktopShortcut {
  if (-not $OfferShortcut) { return }

  $shortcutFile = Join-Path ([Environment]::GetFolderPath('Desktop')) 'Restoria.lnk'
  $askedFolder = Join-Path $env:LOCALAPPDATA 'Restoria'
  $askedFile = Join-Path $askedFolder 'shortcut-asked.txt'
  if ((Test-Path $shortcutFile) -or (Test-Path $askedFile)) { return }

  $text = 'Θέλετε εικονίδιο «Restoria» στην επιφάνεια εργασίας, για να ανοίγετε το πρόγραμμα με διπλό κλικ;'
  $wanted = Show-Choice $text 'Ναι, δημιουργία' 'Όχι'
  if ($DryRun) { return }

  # Ask only once, whatever the answer.
  New-Item -ItemType Directory -Force -Path $askedFolder | Out-Null
  Set-Content -Path $askedFile -Value (Get-Date -Format 's')
  if ($wanted) { & (Join-Path $PSScriptRoot 'make-shortcut.ps1') }
}

# ---------------------------------------------------------------- main

# A second double-click while the first is still checking or building: wait for that one, then open the browser.
function Wait-ForOtherStart {
  if ($DryRun) { Write-DryRun 'another start is under way: wait for it, then open the browser'; return }
  $outcome = Wait-ForEditor $null
  if ($outcome -eq 'Ready') { Open-Dashboard; return }
  if ($outcome -eq 'TimedOut') { Show-WaitOutcome $outcome $null }
  # 'Exited': the other window stopped without an editor and said why itself. 'Cancelled': the user stopped waiting.
}

function Start-EditorAndWait {
  Set-PackagedDataFolders
  Update-PathFromRegistry
  if (-not (Confirm-Programs)) { return }
  Request-GitHubLogin
  if (-not (Confirm-Dependencies)) { return }

  $editorProcess = Start-EditorWindow
  if ($DryRun) { Open-Dashboard; Request-DesktopShortcut; return }

  $outcome = Wait-ForEditor $editorProcess
  if ($outcome -ne 'Ready') { Show-WaitOutcome $outcome $editorProcess; return }
  Open-Dashboard
  Request-DesktopShortcut
}

function Start-Launcher {
  $portState = Get-PortState
  if ($portState -eq 'Restoria') {
    Open-Dashboard
    Request-DesktopShortcut
    return
  }
  if ($portState -eq 'Other') {
    Show-Message "Στη θύρα $EditorPort απαντά άλλο πρόγραμμα, όχι η Restoria, οπότε δεν την ανοίγω. Κλείστε εκείνο το πρόγραμμα (ή κάντε επανεκκίνηση του υπολογιστή) και ξεκινήστε ξανά τη Restoria." 'Warning'
    return
  }

  if ((Get-StartingEditorId) -ne 0 -or -not (Enter-LauncherLock)) {
    Wait-ForOtherStart
    return
  }
  try {
    Start-EditorAndWait
  } finally {
    Exit-LauncherLock
  }
}

try {
  if ($RunStep -eq 'NpmCi') { Invoke-NpmCiStep }
  if ($RunStep -eq 'GhLogin') { Invoke-GitHubLoginStep }
  Start-Launcher
} catch {
  Show-Message "Η Restoria δεν μπόρεσε να ξεκινήσει: $($_.Exception.Message)" 'Error'
  exit 1
}
