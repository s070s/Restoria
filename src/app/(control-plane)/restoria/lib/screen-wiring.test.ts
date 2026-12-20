import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";

/**
 * What is left of the source pins of the batch sites-a (CP2-10). The behaviour moved to tests that run it:
 * the latest-answer rules (`client-selection.test.ts`), the intake page's rules and banners (`intake/outcome-source.test.ts`,
 * `intake/result-banner.test.ts`), the client file's step and unreadable sentence (`client-dialog-file.test.ts`) and who
 * owns the kept client file (`client-removal.test.ts`, `intake/client-record.test.ts`).
 *
 * A pin stays only where nothing can reach the line without a browser or a request context: a screen handing its helper's
 * input on (the ticket of its panel, the `Sec-Fetch-Site` header of its request, the file a creation kept). Each one is
 * read with its whitespace collapsed (and none left next to a bracket or comma), so a reformat or a line break does not
 * fail it, and it names the call, never the layout.
 */

const RESTORIA = join(process.cwd(), "src", "app", "(control-plane)", "restoria");
const source = (path: string) => readFileSync(join(RESTORIA, path), "utf8").replace(/\s+/g, " ").replace(/\s*([(){},])\s*/g, "$1");

test("CP-SITES-02/09: the clients screen hands each panel's ticket to its save and delete answers, and patches only the detail it still shows", () => {
  const screen = source("components/clients-screen.tsx");
  assert.match(screen, /onSaved=\{\(next\)=> saved\(next,panelTicket\)\}/);
  assert.match(screen, /onDeleted=\{\(clientId\)=> deleted\(clientId,panelTicket\)\}/);
  assert.match(screen, /setDetail\(\(current\)=> patchDetail\(current,clientId,patch\)\)/);
});

// CP-SITES-10 (the intake page reads its outcome through Sec-Fetch-Site) ended with the page's form (UXF-11): the page only redirects now.

test("CP2-02: the domains section clears an earlier load's error when a later load shows rows", () => {
  assert.match(source("components/domains-section.tsx"), /rows:\(next\)=>\{setRows\(next\); setProblem\(null\);\}/);
});

test("CP2-01: emptying the trash reads the list again after a failed request too, since earlier chunks may have gone through", () => {
  assert.match(source("components/sites-dashboard.tsx") + source("components/sites-dashboard-parts.tsx"), /if\(!result\.ok\)\{fail\(result\.message\); await reload\(\); return;\}/);
});

test("closing a refusal clears only the refusal, so a deletion's notice and its «Επαναφορά» show again", () => {
  const dashboard = source("components/sites-dashboard.tsx") + source("components/sites-dashboard-parts.tsx");
  assert.match(dashboard, /const closeProblem =\(\)=>\{setProblem\(null\); titleRef\.current\?\.focus\(\);\};/);
  assert.match(dashboard, /aria-describedby=\{problemText\}onClick=\{closeProblem\}/);
});

test("a failed repair's banner names «Πρώτη δημοσίευση» or the repair, as the dialog's title does", () => {
  const dialog = source("components/publish-provision-dialog.tsx");
  assert.match(dialog, /ui\("Δεν έγινε:\{title\}",\{title: menuTitle\(provisionLabel\(\{repair,test: testInitial === true\}\)\)\}\)/);
});

test("a publish dialog's title quotes the site's name as the interface language does, not always with «…»", () => {
  assert.match(source("components/publish-dialogs.tsx"), /title=\{`\$\{menuTitle\(title\)\}: \$\{quoted\(site\.displayName\)\}`\}/);
  assert.match(source("components/publish-provision-dialog.tsx"), /provisionLabel\(\{repair,test: testInitial === true\}\)\)\}: \$\{quoted\(site\.displayName\)\}`;/);
});

test("CP-SITES-03: the dashboard hands the file a creation kept on to the client's record", () => {
  assert.match(source("components/sites-dashboard.tsx") + source("components/sites-dashboard-parts.tsx"), /onSiteCreated=\{\(site,values,clientFile,notes\)=> linkClientRecord\(dialog\.from,site\.slug,values,clientFile,notes\)\}/);
});

// The rules themselves are tested in dashboard-copy.test.ts (`typedFolder`, `typedFolderLine`); without a browser only the
// source shows that each dialog checks and sends the made folder name, keeps the typed text and writes it back on blur.
test("UXF2-B12-K: every dialog that makes a site sends the folder name made of the typed text and writes it back on blur", () => {
  const newSite = source("components/site-dialogs.tsx");
  assert.match(newSite, /const folder = folderEdited \? typed\.folder : derived;/);
  assert.match(newSite, /onBlur=\{\(\)=> typed\.leave\(folderError !== null\)\}/);
  assert.match(newSite, /createSiteRequest\(\{slug: folder,/);

  const clientSheet = source("components/client-dialog.tsx");
  assert.match(clientSheet, /useTypedFolder\(folderDraft,setFolder\)/);
  assert.match(clientSheet, /const folderName = typedFolder\.folder;/);
  assert.match(clientSheet, /value=\{folderDraft\}/);
  assert.match(clientSheet, /typedFolder\.leave\(folderRefused\)/);
  assert.match(clientSheet, /setFolder\(event\.target\.value\);/);
  assert.match(clientSheet, /createSiteRequest\(\{slug: folderName,/);

  const importDialog = source("components/quickstart-dialogs.tsx");
  assert.match(importDialog, /useTypedFolder\(folder,setFolder\)/);
  assert.match(importDialog, /onBlur=\{\(\)=> typedFolder\.leave\(shownFolderError !== null\)\}/);
  assert.match(importDialog, /setFolder\(event\.target\.value\);/);
  assert.match(importDialog, /createImportRequest\(upload\.current,\{folder: typedFolder\.folder,/);
});
