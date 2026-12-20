import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { PublishDialogs } from "../components/publish-dialogs";
import { UNPUBLISHED_INFO } from "./publish-copy";
import { spamCheckOpening } from "./spam-check-opening";

/** The UXF2-B4-D review: «Ρύθμιση ελέγχου κατά των spam…» from the Φόρμες tab, end to end. */

const ROOT = process.cwd();
const read = (file: string) => readFileSync(join(ROOT, file), "utf8");
const SITE = { slug: "dr-a", displayName: "Ιατρείο Α" };
const PUBLISHED = { ...UNPUBLISHED_INFO, provisioned: true };
const noop = () => {};

test("R4 (UXF2-B5-C): a site never published is told both steps, with «Πρώτη δημοσίευση…» as the button, instead of a dialog that can only refuse", () => {
  const opening = spamCheckOpening(UNPUBLISHED_INFO, { newsletterShown: false });
  assert.equal(opening.kind, "notReady");
  if (opening.kind !== "notReady") return;
  assert.equal(opening.message, "Ο έλεγχος κατά των spam χρειάζεται πρώτα: 1) «Πρώτη δημοσίευση…», 2) «Σύνδεση τομέα…».");
  assert.equal(opening.action, "firstPublish");
});

test("R5: a published site opens «Κλειδί Brevo…» with the Turnstile-only button first unless the site shows a newsletter", () => {
  assert.deepEqual(spamCheckOpening(PUBLISHED, { newsletterShown: false }), { kind: "dialog", turnstileFirst: true });
  assert.deepEqual(spamCheckOpening(PUBLISHED, { newsletterShown: true }), { kind: "dialog", turnstileFirst: false });
});

test("R5: with `turnstileFirst` the focus starts on «Ρύθμιση ελέγχου» (UXF2-B5-C renamed «Μόνο έλεγχος Turnstile» there), else in the key box", () => {
  const markup = (turnstileFirst: boolean) =>
    // With a domain connected: without one the key box waits and the focus starts on «Σύνδεση τομέα…» (UXF3-Q).
    renderToStaticMarkup(createElement(PublishDialogs, { flow: { kind: "brevoKey", site: SITE, info: { ...PUBLISHED, domain: "dr-onoma.gr" }, turnstileFirst }, onClose: noop, onChanged: noop, onFlow: noop }));
  const first = markup(true);
  assert.match(first, /<button[^>]*data-autofocus=""[^>]*>Ρύθμιση ελέγχου<\/button>/);
  assert.doesNotMatch(first, /<input[^>]*data-autofocus/);
  const plain = markup(false);
  assert.match(plain, /<input[^>]*type="password"[^>]*data-autofocus=""/);
  assert.equal((plain.match(/data-autofocus/g) ?? []).length, 1);
});

test("R1: a save that puts a new site key in the document tells the editor, which loads the site again when the dialog closes", () => {
  const dialog = read("src/app/(control-plane)/restoria/components/brevo-key-dialog.tsx");
  // Both saves: the Brevo key (with its check) and «Μόνο έλεγχος Turnstile».
  assert.equal((dialog.match(/if \(result\.value\.publishNeeded\) onDocumentChanged\?\.\(\);/g) ?? []).length, 2);
  const flows = read("src/app/(control-plane)/restoria/components/publish-dialogs.tsx");
  assert.match(flows, /<BrevoKeyDialog[^>]*onDocumentChanged=\{onDocumentChanged\}/);
  const editor = read("src/app/(control-plane)/restoria/sites/[slug]/site-editor.tsx");
  assert.match(editor, /onDocumentChanged=\{documentChanged\}/);
});

test("UXF2-B5-C: the editor's message for an unpublished site carries a «Πρώτη δημοσίευση…» button that runs its own publish", () => {
  // `openSpamCheck` is built in site-editor-menus.ts (moved out of site-editor.tsx by AUD-20-d-024).
  const editor = read("src/app/(control-plane)/restoria/sites/[slug]/site-editor-menus.ts");
  assert.match(editor, /opening\.kind === "notReady"/);
  assert.match(editor, /label: FIRST_PUBLISH_LABEL,/);
  assert.match(editor, /await startPublish\(api, false, missingEditorFor\(api\)\);/);
  assert.match(editor, /message: opening\.message, action: firstPublish/);
});

test("R2: the command is wired from the control plane through the shell's context to the tab", () => {
  // The command is handed over in site-editor.tsx; `openSpamCheck` itself lives in site-editor-menus.ts (AUD-20-d-024).
  const editor = read("src/app/(control-plane)/restoria/sites/[slug]/site-editor.tsx");
  assert.match(editor, /spamCheck: openSpamCheck,/);
  const menus = read("src/app/(control-plane)/restoria/sites/[slug]/site-editor-menus.ts");
  assert.match(menus, /spamCheckOpening\(fresh, options\)/);
  assert.match(menus, /kind: "brevoKey", site: \{ slug, displayName \}, info: fresh, turnstileFirst: opening\.turnstileFirst/);
  const shell = read("src/app/admin/editor-shell.tsx");
  assert.match(shell, /commands\?\.spamCheck && !readOnly \? \{ spamCheck: \(options: SpamCheckOptions\) => latestCommands\.current\?\.spamCheck\?\.\(editorApi, options\) \}/);
  const tab = read("src/app/admin/tab-forms.tsx");
  assert.match(tab, /spamCheck\(\{ newsletterShown: isNewsletterShown\(content\) \}\)/);
});
