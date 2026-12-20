import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { isValidElement, type ReactNode } from "react";
import { hasLegalDetails, IdentityForm, legalRemovalConfirm } from "@/app/admin/content-forms";
import { SubgroupTitle } from "@/app/admin/ui-kit/subgroup-title";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";

/**
 * `IdentityForm` is a memoized function component that calls no hook, so — like
 * the section editors (`section-editors.test.ts`) — its element tree can be read
 * by calling the function inside the memo directly, and the `onChange` of a
 * widget in it called as the widget would call it. That is enough to pin what
 * the form writes back into the document when an owner clears a field, without
 * a React renderer.
 */
type Identity = Content["identity"];

// The engine's example doctor (a site repository keeps content/examples/), so the expected names are the same there and here.
const DOCUMENT = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));

/** The first element under `node` whose `path` prop is `path`. */
function findWidget(node: ReactNode, path: string): { props: Record<string, unknown> } | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findWidget(child, path);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (node.props.path === path) return node;
  return findWidget(node.props.children as ReactNode, path);
}

/** Types `next` into the form's widget at `path`, and returns the identity the form hands back. */
function typeInto(identity: Identity, path: string, next: { el: string; en: string }): Identity {
  const reported: Identity[] = [];
  const tree = IdentityForm.type({ value: identity, onChange: (changed) => reported.push(changed) });
  const widget = findWidget(tree, path);
  assert.ok(widget, `the identity form has no widget at ${path}`);
  (widget.props.onChange as (value: unknown) => void)(next);
  assert.equal(reported.length, 1, "one edit reports one change");
  return reported[0];
}

const FILLED: Identity = {
  ...DOCUMENT.identity,
  brandLine: { el: "Σλόγκαν", en: "Tagline" },
  wordmark: { el: "Λογότυπο", en: "Wordmark" },
  seoSiteName: { el: "Όνομα SEO", en: "SEO name" },
  legal: {
    legalName: { el: "Επωνυμία", en: "Legal name" },
    vatNumber: null,
    doy: null,
    gemi: null,
    registeredAddress: null,
  },
};
const CLEARED = { el: "", en: "" };

test("clearing an optional bilingual identity field stores the absent value, not a pair of empty strings", () => {
  // Nullable in the schema: null.
  assert.equal(typeInto(FILLED, "identity.wordmark.el", CLEARED).wordmark, null);
  assert.equal(typeInto(FILLED, "identity.seoSiteName.el", CLEARED).seoSiteName, null);
  assert.equal(typeInto(FILLED, "identity.legal.legalName.el", CLEARED).legal?.legalName, null);
  // `brandLine` is optional, not nullable: a cleared one is a missing key.
  const noBrandLine = typeInto(FILLED, "identity.brandLine.el", CLEARED);
  assert.equal(noBrandLine.brandLine, undefined);
  assert.ok(!JSON.stringify(noBrandLine).includes("brandLine"), "and never serialised");
});

test("a field holding only whitespace is cleared too, and one with text is kept exactly as typed", () => {
  assert.equal(typeInto(FILLED, "identity.seoSiteName.el", { el: "  ", en: "\t" }).seoSiteName, null);
  const typed = { el: " Δρ. Παπαδόπουλος ", en: "" };
  assert.deepEqual(typeInto(FILLED, "identity.seoSiteName.el", typed).seoSiteName, typed);
  assert.deepEqual(typeInto(FILLED, "identity.wordmark.el", { el: "", en: "Wordmark" }).wordmark, {
    el: "",
    en: "Wordmark",
  });
});

test("a cleared identity is a valid document, and its page titles fall back instead of ending in «| »", () => {
  let identity = FILLED;
  for (const path of ["identity.brandLine.el", "identity.wordmark.el", "identity.seoSiteName.el", "identity.legal.legalName.el"]) {
    identity = typeInto(identity, path, CLEARED);
  }
  // What the Worker would parse after the editor saves it.
  const saved = parseContent(JSON.parse(JSON.stringify({ ...DOCUMENT, identity })));
  const readers = createReaders(saved, { assertSample: false });
  assert.equal(readers.getSeoSiteName("el"), undefined, "the layout's `?? t(\"siteName\")` fallback can run");
  assert.equal(readers.getSeoSiteName("en"), undefined);
  assert.equal(readers.getLegalIdentity("el")?.legalName ?? null, null);

  // Stored as a pair of empty strings it is the derived name (RS-UX-FIX-02): «name – specialty» of the practice, never "".
  const asPair = createReaders({ ...DOCUMENT, identity: { ...FILLED, seoSiteName: CLEARED } }, { assertSample: false });
  assert.equal(asPair.getSeoSiteName("el"), "Δρ. Ιωάννης Παπαδόπουλος – Ουρολόγος – Χειρουργός");
  // With no doctor name to derive it from, the pair is the same as none, so the layout's fallback can run.
  const noName = { ...DOCUMENT.practice, doctorName: CLEARED };
  const withoutName = createReaders({ ...DOCUMENT, identity: { ...FILLED, seoSiteName: CLEARED }, practice: noName }, { assertSample: false });
  assert.equal(withoutName.getSeoSiteName("el"), undefined);
});

test("the identity form draws the domain, «Εκτός μηχανών αναζήτησης» and the English switch beside the site's name", () => {
  const form = IdentityForm.type({ value: FILLED, onChange: () => {} });
  for (const path of ["identity.name.el", "identity.domain", "identity.noindex", "identity.englishEnabled"]) assert.ok(findWidget(form, path), path);
});

/** The text of every `SubgroupTitle` (UXF2-B4-L: the group title, an h3 or h4 by where it is drawn) and the `path` of every widget of a form tree, in tree order. */
function headingsAndWidgets(node: ReactNode, found: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((child) => headingsAndWidgets(child, found));
    return found;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return found;
  if (node.type === SubgroupTitle && typeof node.props.children === "string") found.push(`# ${node.props.children}`);
  if (typeof node.props.path === "string") found.push(node.props.path);
  headingsAndWidgets(node.props.children as ReactNode, found);
  return found;
}

test("UXF-33 (A4-21): the identity card is three named groups — names, domain and search, legal details — each field in its own", () => {
  const order = headingsAndWidgets(IdentityForm.type({ value: FILLED, onChange: () => {} }));
  const at = (entry: string) => order.indexOf(entry);
  const headings = order.filter((entry) => entry.startsWith("# "));
  assert.deepEqual(headings, ["# Ονόματα", "# Τομέας και αναζήτηση", "# Νομικά στοιχεία"]);
  for (const path of ["identity.name.el", "identity.brandLine.el", "identity.wordmark.el", "identity.logo"]) {
    assert.ok(at("# Ονόματα") < at(path) && at(path) < at("# Τομέας και αναζήτηση"), `${path} is under «Ονόματα»`);
  }
  for (const path of ["identity.domain", "identity.seoSiteName.el", "identity.noindex", "identity.englishEnabled"]) {
    assert.ok(at("# Τομέας και αναζήτηση") < at(path) && at(path) < at("# Νομικά στοιχεία"), `${path} is under «Τομέας και αναζήτηση»`);
  }
  assert.ok(at("# Νομικά στοιχεία") < at("identity.legal.legalName.el"));
});

test("Owner 2026-11-22: the empty seat field promises no office address, since the footer no longer prints one", () => {
  const seat = findWidget(IdentityForm.type({ value: FILLED, onChange: () => {} }), "identity.legal.registeredAddress");
  assert.ok(seat, "the seat field is drawn while the legal details are on");
  assert.equal(seat.props.placeholder, undefined);
});

/** Unticks «Εμφάνιση νομικών στοιχείων» on `identity` and answers what the form wrote, once every pending answer settled. */
async function untickLegal(identity: Identity, confirmLegalRemoval?: () => Promise<boolean>): Promise<Identity[]> {
  const written: Identity[] = [];
  const tree = IdentityForm.type({ value: identity, onChange: (next) => written.push(next), confirmLegalRemoval });
  const box = findCheckbox(tree);
  assert.ok(box, "the form has the «Εμφάνιση νομικών στοιχείων» box");
  (box.onChange as (event: unknown) => void)({ target: { checked: false } });
  await new Promise((done) => setImmediate(done));
  return written;
}

function findCheckbox(node: ReactNode): Record<string, unknown> | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = findCheckbox(child);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return null;
  if (node.type === "input" && node.props.type === "checkbox" && node.props.checked !== undefined && !("path" in node.props)) return node.props;
  return findCheckbox(node.props.children as ReactNode);
}

test("EDITOR-PANELS-04: unticking «Εμφάνιση νομικών στοιχείων» asks first when a detail is filled, and «Άκυρο» keeps them all", async () => {
  assert.ok(hasLegalDetails(FILLED.legal));
  const asked: number[] = [];
  const kept = await untickLegal(FILLED, async () => {
    asked.push(1);
    return false;
  });
  assert.deepEqual(asked, [1], "asked once");
  assert.deepEqual(kept, [], "nothing is written: the details stay");
  const dropped = await untickLegal(FILLED, async () => true);
  assert.equal(dropped.length, 1);
  assert.equal(dropped[0].legal, null, "confirmed: every detail goes");
  // Outside the editor frame there is no dialog to ask with.
  assert.equal((await untickLegal(FILLED))[0].legal, null);
});

test("EDITOR-PANELS-04: nothing filled in means nothing to lose, so no question; the frame's dialog is a destructive confirm", async () => {
  const empty = { legalName: null, vatNumber: null, doy: null, gemi: null, registeredAddress: null };
  assert.equal(hasLegalDetails(empty), false);
  assert.equal(hasLegalDetails({ ...empty, doy: "  " }), false, "blanks are nothing");
  assert.equal(hasLegalDetails({ ...empty, gemi: "123" }), true);
  assert.equal(hasLegalDetails({ ...empty, legalName: { el: "", en: "Ltd" } }), true);
  assert.equal(hasLegalDetails(null), false);
  const written = await untickLegal({ ...FILLED, legal: empty }, async () => assert.fail("not asked"));
  assert.equal(written[0].legal, null);

  const shown: Array<{ destructive?: boolean; confirmLabel?: string }> = [];
  const confirm = legalRemovalConfirm({
    confirm: async (options) => {
      shown.push(options);
      return true;
    },
  });
  assert.ok(confirm);
  assert.equal(await confirm(), true);
  assert.equal(shown[0].destructive, true);
  assert.equal(shown[0].confirmLabel, "Αφαίρεση");
  assert.equal(legalRemovalConfirm(undefined), undefined);
  assert.match(readFileSync(resolve(process.cwd(), "src/app/admin/tab-site.tsx"), "utf8"), /<IdentityForm [^>]*confirmLegalRemoval=\{confirmLegal\} \/>/);
});
