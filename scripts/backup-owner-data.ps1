<#
.SYNOPSIS
  Encrypted backup of the Owner's local-only data (plan 45, audit finding B-05). `npm run backup -- -Destination <folder>`.

.DESCRIPTION
  Makes one 7-Zip archive (AES-256, file names encrypted too) of the data that lives only on this PC (plan 53,
  OPS-002/003/005), found where the editor keeps it: RESTORIA_DATA_DIR, RESTORIA_SITES_DIR and RESTORIA_AUDIT_DIR
  when they are set, else Restoria\data\ (a checkout) or %USERPROFILE%\Restoria-data\ (a packaged copy):
    - control-plane.db  (clients, tasks, e-mail log, colleagues, upgrade runs): a consistent copy made with
                        scripts\snapshot-database.mjs (VACUUM INTO), never the live file and its -wal one by one
    - everything else in the data folder: library\, library-backup.json, client-samples\ (without the browser
                        cache .browser-profile), ...
    - sites\ (the sites and the trash), clients\ (the client files), audit\ (the action logs)
    - <workspace>\plans\ and <workspace>\todos\ in a checkout (accounts inventory, offers, agreements)
  Left out: repos\ and engine.git\ (copies of GitHub and of the zip, made again when needed) and e2e\.
  The archive keeps each item under its own name at the top (control-plane.db, library\, sites\, ...),
  into -Destination (a OneDrive folder or a USB stick: the Owner chooses), and keeps the newest -Keep archives.
  After writing it, the script takes the database copy out of the archive again with the password and opens it
  (SQLite's integrity check and the number of clients), so a backup that would not restore is noticed today.
  The password is typed at each run (twice, never shown), handed to 7-Zip on its input (never on a command line)
  and never stored; the new archive is then tested with it. Without the password the archive cannot be opened,
  so keep it in the password manager.

  -MirrorSites also keeps an off-GitHub copy of every site repository: `git clone --mirror` the first time, then
  `git remote update --prune`, under <Destination>\site-mirrors\. It acts as the GitHub account -GitHubUser
  (default restoria95, the business account the editor publishes as) with the key `gh` holds for it, whichever
  account is `gh`'s default on this PC: the token is read with `gh auth token --user`, lives in GH_TOKEN for the
  length of the run only and is never printed or stored. Sign in once with `gh auth login` as that account.
  Those mirrors are ordinary git folders, not encrypted.

  The publishing keys file (%USERPROFILE%\.restoria\secrets.json) is deliberately NOT included: it is encrypted for
  this Windows user only, so on a new PC the keys are typed again (docs/developer/RUNBOOK/ 2f).

.EXAMPLE
  npm run backup -- -Destination "$env:OneDrive\Restoria-backup"
.EXAMPLE
  npm run backup -- -Destination E:\Restoria-backup -Keep 6 -MirrorSites
#>
[CmdletBinding()]
param(
  [Parameter(Mandatory = $true)]
  [string] $Destination,

  # How many archives to keep in -Destination; older ones are removed after a successful backup.
  [ValidateRange(1, 120)]
  [int] $Keep = 12,

  # What to back up, as they are (tests). Default: the data above, with the database copied consistently.
  [string[]] $Sources = @(),

  [switch] $MirrorSites,

  # GitHub owners whose every repository is mirrored with -MirrorSites.
  [string[]] $GitHubOwners = @('Restoria-Sites'),

  # Repositories outside those owners that are mirrored too (owner/name): the engine and the ingest tool.
  [string[]] $ExtraRepositories = @('restoria95/Restoria', 'restoria95/restoria-ingest'),

  # The GitHub account every GitHub call of -MirrorSites runs as, whichever account gh has as its default.
  [string] $GitHubUser = 'restoria95',

  # Where repositories are cloned from; tests point it at a local folder so no GitHub call is made.
  [string] $RepositoryBaseUrl = 'https://github.com',

  # Full path of 7z.exe when it is neither on the PATH nor in Program Files.
  [string] $SevenZipPath = ''
)

Set-StrictMode -Version Latest
$ErrorActionPreference = 'Stop'
# Text piped to 7-Zip as plain ASCII (PowerShell 7 uses $OutputEncoding; 5.1 the console's input encoding, set
# around the 7-Zip calls below). As UTF-8 a byte-order mark would go before the password, and the archive would
# not open with the password as typed. The password is checked to be ASCII.
$OutputEncoding = [System.Text.Encoding]::ASCII

$ArchivePrefix = 'restoria-owner-backup-'
$MirrorFolderName = 'site-mirrors'
$RepositoryNamePattern = '^[A-Za-z0-9._-]+/[A-Za-z0-9._-]+$'
# 7-Zip exit code 1 is a warning (for example a file it could not read); the archive is still written.
$SevenZipWarningExitCode = 1
$MaxPasswordAttempts = 3
# Printable ASCII, no space at either end.
$PasswordPattern = '^[\x21-\x7E]([\x20-\x7E]*[\x21-\x7E])?$'

# The launcher's marker of a packaged copy (scripts\launch-editor.ps1): its data is under %USERPROFILE%\Restoria-data.
$PackagedMarkerName = 'restoria-packaged.json'
$DatabaseFileName = 'control-plane.db'
# Items of the data folder never archived: the live database (a consistent copy goes in instead), copies of GitHub
# and of the zip's engine that the editor makes again, and the developer's e2e screenshots.
$SkippedDataItems = @('control-plane.db', 'control-plane.db-wal', 'control-plane.db-shm', 'repos', 'engine.git', 'e2e')
# Skipped wherever it is: the headless browser's cache of the client samples.
$SkippedFolderName = '.browser-profile'

# A folder from the environment variable when it is set (as the editor reads it), else the default.
function Get-FolderSetting {
  param([string] $VariableName, [string] $DefaultFolder)
  $value = [Environment]::GetEnvironmentVariable($VariableName)
  if ($value) { return $value }
  return $DefaultFolder
}

# Where the editor keeps its data: the same rules as lib\db.ts, lib\sites.ts, lib\client-files.ts and the launcher.
function Get-DataLocations {
  $restoriaFolder = Split-Path -Parent $PSScriptRoot
  $isPackaged = Test-Path -LiteralPath (Join-Path $restoriaFolder $PackagedMarkerName)
  $dataRoot = Join-Path $restoriaFolder 'data'
  $dataDefault = $dataRoot
  if ($isPackaged) {
    $dataRoot = Join-Path $env:USERPROFILE 'Restoria-data'
    $dataDefault = Join-Path $dataRoot 'data'
  }
  $sites = Get-FolderSetting 'RESTORIA_SITES_DIR' (Join-Path $dataRoot 'sites')
  $workspace = $null
  if (-not $isPackaged) { $workspace = Split-Path -Parent $restoriaFolder }
  return [pscustomobject]@{
    Data      = Get-FolderSetting 'RESTORIA_DATA_DIR' $dataDefault
    Sites     = $sites
    Audit     = Get-FolderSetting 'RESTORIA_AUDIT_DIR' (Join-Path $dataRoot 'audit')
    # The client files sit next to the sites folder (lib\client-files.ts).
    Clients   = Join-Path (Split-Path -Parent $sites) 'clients'
    Workspace = $workspace
  }
}

function Get-NormalizedPath {
  param([string] $Path)
  return [IO.Path]::GetFullPath($Path).TrimEnd('\').ToLowerInvariant()
}

# The items to archive (without the database, which New-DatabaseSnapshot copies), each once.
function Get-DefaultSources {
  param($Locations)
  $paths = New-Object System.Collections.Generic.List[string]
  if (Test-Path -LiteralPath $Locations.Data -PathType Container) {
    foreach ($item in Get-ChildItem -LiteralPath $Locations.Data -Force) {
      if ($SkippedDataItems -contains $item.Name) { continue }
      $paths.Add($item.FullName)
    }
  } else {
    Write-Warning "Skipped, not found: $($Locations.Data)"
  }
  $paths.Add($Locations.Sites)
  $paths.Add($Locations.Clients)
  $paths.Add($Locations.Audit)
  if ($Locations.Workspace) {
    $paths.Add((Join-Path $Locations.Workspace 'plans'))
    $paths.Add((Join-Path $Locations.Workspace 'todos'))
  }
  # In a checkout the sites, clients and audit folders are inside the data folder: listed once.
  $seen = @{}
  $unique = New-Object System.Collections.Generic.List[string]
  foreach ($path in $paths) {
    $key = Get-NormalizedPath $path
    if ($seen.ContainsKey($key)) { continue }
    $seen[$key] = $true
    $unique.Add($path)
  }
  return , $unique.ToArray()
}

# A consistent copy of the database in -StagingFolder (scripts\snapshot-database.mjs), or $null when there is none.
function New-DatabaseSnapshot {
  param([string] $DataFolder, [string] $StagingFolder)
  $database = Join-Path $DataFolder $DatabaseFileName
  if (-not (Test-Path -LiteralPath $database -PathType Leaf)) {
    Write-Warning "Skipped, not found: $database"
    return $null
  }
  if (-not (Get-Command 'node' -ErrorAction SilentlyContinue)) {
    throw 'Node.js was not found, so the database could not be copied and no backup was made. Start the editor once (it installs Node.js), then run the backup again.'
  }
  $snapshot = Join-Path $StagingFolder $DatabaseFileName
  & node (Join-Path $PSScriptRoot 'snapshot-database.mjs') $database $snapshot | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'The database could not be copied (see above), so no backup was made.' }
  return $snapshot
}

function Find-SevenZip {
  param([string] $GivenPath)
  if ($GivenPath) {
    if (Test-Path -LiteralPath $GivenPath -PathType Leaf) { return $GivenPath }
    return $null
  }
  $command = Get-Command '7z' -ErrorAction SilentlyContinue
  if ($command) { return $command.Source }
  foreach ($programFolder in @($env:ProgramFiles, ${env:ProgramFiles(x86)})) {
    if (-not $programFolder) { continue }
    $candidate = Join-Path $programFolder '7-Zip\7z.exe'
    if (Test-Path -LiteralPath $candidate -PathType Leaf) { return $candidate }
  }
  return $null
}

function Initialize-Destination {
  param([string] $Folder)
  if (Test-Path -LiteralPath $Folder -PathType Container) { return }
  try {
    New-Item -ItemType Directory -Path $Folder -Force | Out-Null
  } catch {
    throw "The destination folder '$Folder' cannot be created. Plug in the USB stick or check the OneDrive folder, then run this again."
  }
}

function Get-ExistingSources {
  param([string[]] $Paths)
  $existing = New-Object System.Collections.Generic.List[string]
  foreach ($path in $Paths) {
    # Test-Path (not -LiteralPath) so the control-plane.db* pattern matches the database and its -wal/-shm files.
    if (Test-Path -Path $path) {
      $existing.Add($path)
      continue
    }
    Write-Warning "Skipped, not found: $path"
  }
  return , $existing.ToArray()
}

function ConvertTo-PlainText {
  param([Security.SecureString] $SecureText)
  $pointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($SecureText)
  try {
    return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($pointer)
  } finally {
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($pointer)
  }
}

# Typed without being shown; when the input is piped (a test), read as a plain line instead.
function Read-SecretLine {
  param([string] $Prompt)
  if (-not [Console]::IsInputRedirected) { return ConvertTo-PlainText (Read-Host -AsSecureString $Prompt) }
  $line = [Console]::In.ReadLine()
  if ($null -eq $line) { return '' }
  return $line
}

# Asked twice, because a typo would make the archive impossible to open. Kept in memory for this run only.
function Read-BackupPassword {
  for ($attempt = 1; $attempt -le $MaxPasswordAttempts; $attempt++) {
    $first = Read-SecretLine -Prompt 'Backup password'
    $second = Read-SecretLine -Prompt 'The same password again'
    if (-not $first) {
      Write-Host 'The password is empty. Type the one kept in the password manager.'
      continue
    }
    # Latin letters, digits and symbols only, so it opens the same way in any 7-Zip on any PC.
    if ($first -notmatch $PasswordPattern) {
      Write-Host 'Use only Latin letters, digits and symbols (no Greek letters, no spaces at the ends).'
      continue
    }
    if ($first -ceq $second) { return $first }
    Write-Host 'The two passwords differ. Try again.'
  }
  throw 'No backup was made: the password was not confirmed.'
}

function New-EncryptedArchive {
  param([string] $SevenZip, [string] $ArchivePath, [string[]] $Paths, [string] $Password)
  # -p without a value makes 7-Zip read the password from its input, so it never appears on a command line.
  # -mhe=on hides the file names too; .7z uses AES-256. -ssw reads files another program has open (the action logs).
  # -xr! leaves the browser cache out wherever it is.
  $Password | & $SevenZip a -t7z -mhe=on -p -ssw -bso0 -bsp0 "-xr!$SkippedFolderName" -- $ArchivePath @Paths
  $exitCode = $LASTEXITCODE
  if ($exitCode -eq 0) { return }
  if ($exitCode -eq $SevenZipWarningExitCode) {
    Write-Warning '7-Zip finished with a warning (see above); the archive was written.'
    return
  }
  if (Test-Path -LiteralPath $ArchivePath) { Remove-Item -LiteralPath $ArchivePath }
  throw "7-Zip stopped with exit code $exitCode, so no archive was kept. Nothing older was removed."
}

# Opens the new archive with the same password, so a backup that cannot be restored is noticed today.
function Test-EncryptedArchive {
  param([string] $SevenZip, [string] $ArchivePath, [string] $Password)
  # No -p here: for a test a bare -p means "empty password"; without it 7-Zip reads the password from its input.
  $Password | & $SevenZip t -bso0 -bsp0 -- $ArchivePath
  if ($LASTEXITCODE -eq 0) { return }
  throw "The new archive did not pass 7-Zip's test (exit code $LASTEXITCODE). Older archives were kept; run the backup again."
}

# Takes the database copy out of the new archive again and opens it: a backup whose database would not restore is
# noticed today, not on the day it is needed.
function Test-ArchivedDatabase {
  param([string] $SevenZip, [string] $ArchivePath, [string] $Password, [string] $StagingFolder)
  $checkFolder = Join-Path $StagingFolder 'restore-test'
  # No -p: 7-Zip reads the password from its input, as in Test-EncryptedArchive.
  $Password | & $SevenZip e -bso0 -bsp0 "-o$checkFolder" -- $ArchivePath $DatabaseFileName
  if ($LASTEXITCODE -ne 0) { throw "The database could not be taken out of the new archive (exit code $LASTEXITCODE). Older archives were kept; run the backup again." }
  & node (Join-Path $PSScriptRoot 'snapshot-database.mjs') --check (Join-Path $checkFolder $DatabaseFileName) | Out-Host
  if ($LASTEXITCODE -ne 0) { throw 'The database in the new archive did not open cleanly. Older archives were kept; run the backup again.' }
}

function Remove-OldArchives {
  param([string] $Folder, [int] $KeepCount)
  # The names hold the date and time, so sorting by name sorts by age.
  $archives = @(Get-ChildItem -LiteralPath $Folder -Filter "$ArchivePrefix*.7z" -File | Sort-Object Name -Descending)
  if ($archives.Count -le $KeepCount) { return }
  foreach ($oldArchive in ($archives | Select-Object -Skip $KeepCount)) {
    Remove-Item -LiteralPath $oldArchive.FullName
    Write-Host "Removed the older archive $($oldArchive.Name)"
  }
}

# The token gh holds for $User, whichever account is gh's default; never printed.
function Get-GitHubToken {
  param([string] $User)
  if (-not (Get-Command 'gh' -ErrorAction SilentlyContinue)) {
    throw 'The GitHub CLI (gh) was not found. Install it (winget install GitHub.cli), run gh auth login, and try again.'
  }
  # Windows PowerShell 5.1 turns a native stderr line into an error that 'Stop' throws, before the clear message below.
  $token = & { $ErrorActionPreference = 'Continue'; & gh auth token --hostname github.com --user $User 2>$null }
  # An interpolated string, so no output at all gives '' (a cast of nothing would be $null).
  $firstLine = @($token)[0]
  $tokenText = "$firstLine".Trim()
  if ($LASTEXITCODE -ne 0 -or -not $tokenText) {
    throw "This PC is not signed in to GitHub as '$User'. Run gh auth login, sign in as '$User', and try again."
  }
  return $tokenText
}

# Whether any GitHub call is made: a listed owner, or repositories cloned from github.com (tests use a local folder).
function Test-UsesGitHub {
  param([string[]] $Owners, [string] $BaseUrl)
  return ($Owners.Count -gt 0) -or ($BaseUrl -match '^https://github\.com(/|$)')
}

function Get-RepositoriesToMirror {
  param([string[]] $Owners, [string[]] $Extra)
  $names = New-Object System.Collections.Generic.List[string]
  if ($Owners.Count -gt 0 -and -not (Get-Command 'gh' -ErrorAction SilentlyContinue)) {
    throw 'The GitHub CLI (gh) was not found. Install it (winget install GitHub.cli), run gh auth login, and try again.'
  }
  foreach ($owner in $Owners) {
    $listed = & gh repo list $owner --limit 1000 --json nameWithOwner --jq '.[].nameWithOwner'
    if ($LASTEXITCODE -ne 0) {
      throw "gh could not list the repositories of '$owner'. Install the GitHub CLI (winget install GitHub.cli), run gh auth login, and try again."
    }
    foreach ($name in @($listed)) { if ($name) { $names.Add($name.Trim()) } }
  }
  foreach ($name in $Extra) { if ($name) { $names.Add($name.Trim()) } }
  return , @($names | Sort-Object -Unique)
}

function Update-Mirror {
  param([string] $Repository, [string] $MirrorRoot, [string] $BaseUrl)
  if ($Repository -notmatch $RepositoryNamePattern) {
    Write-Warning "Skipped a repository with an unexpected name: $Repository"
    return $false
  }
  $target = Join-Path $MirrorRoot ($Repository.Replace('/', '\') + '.git')
  # git signs in through gh for this one command only (as the editor does), with the GH_TOKEN of -GitHubUser
  # (Update-SiteMirrors); no global git setting changes.
  $credentialArguments = @('-c', 'credential.helper=', '-c', 'credential.helper=!gh auth git-credential')
  if (Test-Path -LiteralPath $target -PathType Container) {
    & git @credentialArguments -C $target remote update --prune | Out-Host
  } else {
    & git @credentialArguments clone --mirror --quiet "$BaseUrl/$Repository.git" $target | Out-Host
  }
  if ($LASTEXITCODE -eq 0) { return $true }
  Write-Warning "The mirror of $Repository was not updated (git exit code $LASTEXITCODE)."
  return $false
}

function Update-SiteMirrors {
  param([string] $Folder)
  $mirrorRoot = Join-Path $Folder $MirrorFolderName
  New-Item -ItemType Directory -Path $mirrorRoot -Force | Out-Null
  # No prompt may hang a scheduled run.
  $env:GIT_TERMINAL_PROMPT = '0'
  $env:GH_PROMPT_DISABLED = '1'
  # gh (repo list) and git (through gh auth git-credential) both use GH_TOKEN before any stored login; the value
  # it had before is put back, so nothing outlives this function.
  $previousToken = $env:GH_TOKEN
  try {
    if (Test-UsesGitHub -Owners $GitHubOwners -BaseUrl $RepositoryBaseUrl) { $env:GH_TOKEN = Get-GitHubToken -User $GitHubUser }
    $repositories = Get-RepositoriesToMirror -Owners $GitHubOwners -Extra $ExtraRepositories
    $failed = 0
    foreach ($repository in $repositories) {
      Write-Host "Mirroring $repository"
      if (-not (Update-Mirror -Repository $repository -MirrorRoot $mirrorRoot -BaseUrl $RepositoryBaseUrl)) { $failed++ }
    }
  } finally {
    if ($null -eq $previousToken) { Remove-Item Env:GH_TOKEN -ErrorAction SilentlyContinue } else { $env:GH_TOKEN = $previousToken }
  }
  Write-Host "Site mirrors: $($repositories.Count - $failed) up to date, $failed failed, in $mirrorRoot"
  return $failed
}

# --- main -----------------------------------------------------------------------------------------------------------

$sevenZip = Find-SevenZip -GivenPath $SevenZipPath
if (-not $sevenZip) {
  Write-Host '7-Zip was not found on this PC, so no backup was made.'
  Write-Host 'Install it with:  winget install 7zip.7zip'
  Write-Host 'then open a new PowerShell window and run the backup again.'
  exit 1
}

$timestamp = Get-Date -Format 'yyyyMMdd-HHmmss'
# Holds the plain database copy for the length of this run only; removed at the end, whatever happens.
$stagingFolder = Join-Path ([IO.Path]::GetTempPath()) "restoria-backup-$timestamp"
$databaseSnapshot = $null
try {
  if ($Sources.Count -eq 0) {
    $locations = Get-DataLocations
    $Sources = Get-DefaultSources -Locations $locations
    New-Item -ItemType Directory -Path $stagingFolder -Force | Out-Null
    $databaseSnapshot = New-DatabaseSnapshot -DataFolder $locations.Data -StagingFolder $stagingFolder
    if ($databaseSnapshot) { $Sources = @($databaseSnapshot) + $Sources }
  }
  $existingSources = Get-ExistingSources -Paths $Sources
  if ($existingSources.Count -eq 0) {
    Write-Host 'None of the folders to back up was found, so no backup was made.'
    exit 1
  }

  Initialize-Destination -Folder $Destination
  $archivePath = Join-Path $Destination "$ArchivePrefix$timestamp.7z"

  Write-Host 'Type the backup password (the one kept in the password manager). It is not shown and not stored.'
  $password = Read-BackupPassword
  Write-Host "Backing up to $archivePath"
  $previousInputEncoding = [Console]::InputEncoding
  try {
    [Console]::InputEncoding = [System.Text.Encoding]::ASCII
    New-EncryptedArchive -SevenZip $sevenZip -ArchivePath $archivePath -Paths $existingSources -Password $password
    Test-EncryptedArchive -SevenZip $sevenZip -ArchivePath $archivePath -Password $password
    if ($databaseSnapshot) { Test-ArchivedDatabase -SevenZip $sevenZip -ArchivePath $archivePath -Password $password -StagingFolder $stagingFolder }
  } finally {
    [Console]::InputEncoding = $previousInputEncoding
    $password = $null
  }
} finally {
  if (Test-Path -LiteralPath $stagingFolder) { Remove-Item -LiteralPath $stagingFolder -Recurse -Force }
}
Remove-OldArchives -Folder $Destination -KeepCount $Keep
Write-Host "Backup done: $archivePath"

if ($MirrorSites) {
  $failedMirrors = Update-SiteMirrors -Folder $Destination
  if ($failedMirrors -gt 0) { exit 1 }
}
exit 0
