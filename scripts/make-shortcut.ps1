<#
  `npm run shortcut`: puts the icon «Restoria» on the Desktop (plan 39, task 7). It starts scripts\launch-editor.ps1
  without a console window. UTF-8 with BOM and Windows PowerShell 5.1 syntax, like the launcher.

  -ShortcutFolder  where to put the .lnk file (default: the Desktop; the tests use a temp folder).
#>
[CmdletBinding()]
param(
  [string]$ShortcutFolder = [Environment]::GetFolderPath('Desktop')
)

Set-StrictMode -Version 2
$ErrorActionPreference = 'Stop'

$ShortcutName = 'Restoria'
$ProgramFolder = (Resolve-Path (Join-Path $PSScriptRoot '..')).Path
$LauncherFile = Join-Path $ProgramFolder 'scripts\launch-editor.ps1'
$IconFile = Join-Path $ProgramFolder 'public\restoria.ico'
# The Windows PowerShell 5.1 that every Windows has, even when this script runs under PowerShell 7.
$PowerShellFile = Join-Path $env:SystemRoot 'System32/WindowsPowerShell/v1.0/powershell.exe'

if (-not (Test-Path $LauncherFile)) { throw "Δεν βρέθηκε το $LauncherFile" }
if (-not (Test-Path $ShortcutFolder)) { throw "Δεν βρέθηκε ο φάκελος $ShortcutFolder" }

$shortcutFile = Join-Path $ShortcutFolder "$ShortcutName.lnk"
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutFile)
$shortcut.TargetPath = $PowerShellFile
$shortcut.Arguments = "-NoProfile -ExecutionPolicy Bypass -WindowStyle Hidden -File `"$LauncherFile`""
$shortcut.WorkingDirectory = $ProgramFolder
$shortcut.IconLocation = "$IconFile,0"
$shortcut.Description = 'Restoria — ο editor των ιστότοπων'
$shortcut.Save()

Write-Host "Το εικονίδιο «$ShortcutName» δημιουργήθηκε: $shortcutFile"
