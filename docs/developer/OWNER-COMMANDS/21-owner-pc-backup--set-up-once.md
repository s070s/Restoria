# OWNER-PC-BACKUP — Set up once

Install 7-Zip (open PowerShell):

```powershell
winget install 7zip.7zip
```

Run the first backup. In PowerShell:

```powershell
cd "C:\Users\GS\Desktop\Dev\Doc Sites\Restoria CMS and Businesses\Restoria"
npm run backup -- -Destination "<USB>:\Restoria-backup" -MirrorSites
```

Create the monthly task. Open Command Prompt (not PowerShell, which changes the inner quotes). Paste this as one line, with your own stick letter in place of `<USB>`:

```
schtasks /Create /TN "Restoria backup" /SC MONTHLY /D 1 /ST 19:00 /IT /TR "powershell -NoProfile -ExecutionPolicy Bypass -NoExit -File \"C:\Users\GS\Desktop\Dev\Doc Sites\Restoria CMS and Businesses\Restoria\scripts\backup-owner-data.ps1\" -Destination \"<USB>:\Restoria-backup\" -MirrorSites"
```

Optional: keep the encrypted archives in a OneDrive folder instead of on the stick. Use this variant of the backup command when you do not want the plain git copies of the site repositories (the mirror option) there, because those copies are not encrypted and must not be on OneDrive:

`npm run backup -- -Destination "$env:OneDrive\Restoria-backup"`
