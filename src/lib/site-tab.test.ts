import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { DataSourceForm } from "@/app/admin/data-source-form";
import { SITE_GROUP_LABELS, SITE_GROUP_OF_SOURCE } from "@/app/admin/editor-context";
import type { EditorHost } from "@/app/admin/host";
import { RATING_SCAN_LABEL } from "@/app/admin/rating-scan";
import { RedirectsList, SITE_GROUP_HINTS } from "@/app/admin/tab-site";
import type { DataSource } from "@/lib/field-spec";
import { walkFields } from "@/lib/field-spec-helpers";
import { FIELD_SPECS, specFor } from "@/lib/field-specs";
import { redirectsSlice, redirectWarnings, SITE_FIELD_SPECS } from "@/lib/field-specs/site";
import type { Content, DoctorContent } from "@/lib/schema";
import { DOCTOR_EXAMPLE, editorHtml, loadContent, sourceText } from "@/lib/test-fixtures/spec-harness";
import { editorShellSource } from "./test-fixtures/editor-shell-source";
import { siteSheetHtml } from "./test-fixtures/site-sheet";

/**
 * The site settings as the server renders them in «Ρυθμίσεις ιστότοπου» (plan 34, DESIGN §4.1, package C2): its
 * groups, that every field in them is labelled in Greek, the «Για προχωρημένους» group, the read-only lock, and the rating form
 * that starts empty. Both documents are frozen files, so this holds on either vertical's run. Interaction
 * (opening a group, typing) needs a browser: the E2E covers it.
 */

const DOCTOR = loadContent(DOCTOR_EXAMPLE);
const COVERAGE = loadContent("src/lib/test-fixtures/golden/coverage.content.json");

/** The Owner's editor: the whole sheet. */
const OWNER_HOST: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: null };

function tab(content: Content, { readOnly = false, advanced = false, host = OWNER_HOST } = {}): string {
  return siteSheetHtml(content, { readOnly, advanced, host });
}

const unescape = (text: string) => text.replace(/&amp;/g, "&").replace(/&quot;/g, '"').replace(/&#x27;/g, "'");

/** The site groups' cards in the sheet's order: id, heading text and markup (a card runs to the next card, of a group or not). */
function groups(html: string) {
  const starts = [...html.matchAll(/<section id="site-settings-[^"]+" class="settings-card" data-settings-card="[^"]+"(?: data-site-group="([^"]+)")?[^>]*><h3[^>]*><button[^>]*>([^<]+)</g)];
  return starts.flatMap((match, index) =>
    match[1] === undefined ? [] : [{ id: match[1], name: unescape(match[2]), html: html.slice(match.index, starts[index + 1]?.index ?? html.length) }],
  );
}

/** Every field label, group label and legend in a piece of markup. */
const labels = (html: string): string[] => [...html.matchAll(/class="field-label[^"]*"[^>]*>([^<]+)</g)].map((match) => unescape(match[1]));

test("a doctor's site: every group of DESIGN §4.1, in the sheet's order, under its Greek name; every card is open", () => {
  const all = groups(tab(DOCTOR));
  assert.deepEqual(
    all.map((group) => group.id),
    ["practice", "contact", "identity", "presence", "rating", "chrome", "mobileBar", "announcement", "advanced"],
  );
  assert.deepEqual(
    all.map((group) => group.name),
    ["Ιατρείο", "Επικοινωνία & ωράριο", "Ταυτότητα", "Διαδίκτυο", "Βαθμολογία", "Κεφαλίδα & υποσέλιδο", "Μπάρα κινητού", "Ανακοίνωση", "Για προχωρημένους"],
  );
  for (const group of all) assert.equal(group.name, SITE_GROUP_LABELS[group.id as keyof typeof SITE_GROUP_LABELS], "the name a jump here announces");
  assert.ok(!tab(DOCTOR).includes("<details class=\"editor-details\" data-site-group"), "no group is folded away: every card is open");
});

test("under its name every group says what it holds, in a full sentence", () => {
  // Review round 3 of wave C: the hints were lists of nouns («Όνομα, σλόγκαν, λογότυπο, νομικά στοιχεία.»);
  // the editor's copy is written in full sentences.
  const verbs = /(^|\s)(ορίζετε|είναι|δείχνει|χρειάζονται)\s/;
  for (const [id, hint] of Object.entries(SITE_GROUP_HINTS)) {
    assert.match(hint, verbs, `${id}: a sentence has a verb — «${hint}»`);
    assert.match(hint, /^[Α-ΩΆ-Ώ].*\.$/, `${id}: starts with a capital, ends with a full stop`);
  }
  for (const group of groups(tab(DOCTOR))) {
    const hint = SITE_GROUP_HINTS[group.id as keyof typeof SITE_GROUP_HINTS];
    assert.ok(unescape(group.html).includes(`</h3><p class="field-desc">${hint}</p>`), `${group.id}: its hint is the first thing under its name`);
  }
});

test("every field of the tab is labelled in Greek: no schema path and no bare key reaches the owner", () => {
  for (const content of [DOCTOR, COVERAGE]) {
    const all = labels(tab(content));
    assert.ok(all.length > 60, `${content.vertical}: ${all.length} labels`);
    for (const label of all) {
      assert.doesNotMatch(label, /^[a-z][\w-]*(\.[\w-]+)+$/i, `${content.vertical}: «${label}» is a schema path`);
      assert.doesNotMatch(label, /^(redirects|announcement|presence|site)$/, `${content.vertical}: «${label}» is a bare key`);
    }
  }
});

test("the site-wide groups hold their fields: header & footer, announcement, mobile bar, presence", () => {
  const byId = Object.fromEntries(groups(tab(DOCTOR)).map((group) => [group.id, labels(group.html)]));
  const holds = (id: string, wanted: string[]) => {
    for (const label of wanted) assert.ok(byId[id].includes(label), `${id}: «${label}» (has: ${byId[id].join(" | ")})`);
  };
  holds("chrome", [
    "Κείμενο κουμπιού",
    "Σύνδεσμος κουμπιού",
    "Σλόγκαν στην κεφαλίδα",
    "Διάταξη κινητού",
    "Σύνδεσμος Αρχικής",
    "Ομάδες μενού",
    "Τίτλος ομάδας",
    "Περιεχόμενα ομάδας",
    "Κείμενο υποσέλιδου",
    "Περιοχή και πόλη",
    "Φόρμα newsletter",
    "Τίτλος newsletter",
    "Κείμενο newsletter",
  ]);
  assert.ok(!byId.chrome.some((label) => /αναγνωριστικό|κωδικός/i.test(label)), "a menu group's key is the editor's to assign: the form has no field for it");
  holds("announcement", [
    "Να εμφανίζεται",
    "Μήνυμα",
    "Σύνδεσμος",
    "Είδος",
    "Εμφάνιση από",
    "Εμφάνιση έως",
  ]);
  holds("mobileBar", ["Να εμφανίζεται", "Κουμπιά"]);
  holds("presence", ["Καταχώριση Google", "Χάρτες Google", "Σύνδεσμος DoctorAnytime", "Χρυσός Οδηγός", "Σύνδεσμος Vrisko"]);
});

test("the announcement's two dates are date pickers, its kind a choice of two, and the bar's buttons three checkboxes", () => {
  const byId = Object.fromEntries(groups(tab(DOCTOR)).map((group) => [group.id, group.html]));
  assert.equal(byId.announcement.split('type="date"').length - 1, 2);
  assert.deepEqual([...byId.announcement.matchAll(/<input type="radio"[^>]*\/><span>([^<]+)<\/span>/g)].map((m) => m[1]), ["Πληροφορία", "Προειδοποίηση"]);
  assert.deepEqual(
    [...byId.mobileBar.matchAll(/<input type="checkbox"[^>]*\/><span>([^<]+)<\/span>/g)].map((m) => m[1]),
    ["Κλήση", "Ραντεβού", "Χάρτης"],
  );
});

test("«Για προχωρημένους» holds the redirects, the 404 page and the JSON switch", () => {
  const advanced = groups(tab(DOCTOR)).find((group) => group.id === "advanced");
  assert.ok(advanced);
  const inside = labels(advanced.html);
  for (const label of ["Ανακατευθύνσεις", "Τίτλος 404", "Κείμενο 404", "Δεδομένα JSON"]) {
    assert.ok(inside.includes(label), `«${label}» (has: ${inside.join(" | ")})`);
  }
  assert.match(advanced.html, />Προσθήκη: ανακατεύθυνση<\/button>/);
  // The switch is the last group's, and nowhere else on the sheet.
  assert.equal(tab(DOCTOR).split("Δεδομένα JSON").length - 1, 1);
  // It says what it switches on, the JSON view only (the shared-section command is always offered, UXF2-B4-E), and that it is remembered.
  assert.match(advanced.html, /μόνο για ανάγνωση\. Η επιλογή σας κρατιέται σε αυτόν τον περιηγητή\./);
  assert.doesNotMatch(advanced.html, /κοινή ενότητα/);
  const shell = editorShellSource();
  assert.match(shell, /useState\(\(\) => typeof window !== "undefined" && readStoredAdvanced\(\)\)/, "the frame starts from the browser's stored choice");
  assert.match(shell, /window\.localStorage\.setItem\(ADVANCED_STORAGE_KEY, "1"\)/);
  assert.match(tab(DOCTOR, { advanced: true }), /<input id="[^"]+" type="checkbox" checked=""\/>/);
});

test("a redirect that would break the build is named under the list; a clean list shows no warning", () => {
  assert.ok(!tab(DOCTOR).includes("data-redirect-warnings"));
  const page = DOCTOR.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page);
  const html = tab({ ...DOCTOR, redirects: [{ from: `/el/${page.slug}`, to: "/el", permanent: true }] });
  assert.match(html, /<div class="save-status save-status-warn" role="status" data-redirect-warnings="">/);
  assert.ok(html.includes(`Ανακατεύθυνση 1: η παλιά διαδρομή «/el/${page.slug}» είναι σελίδα του ιστότοπου που λειτουργεί`));
  assert.ok(labels(html).includes("Παλιά διεύθυνση") && labels(html).includes("Μόνιμη"));
});

test("the redirects list is memo'd on what it reads: an edit in another group leaves every one of its props the same object", () => {
  // Review round 4 of wave C: the list was the one group drawn by the tab itself, so every keystroke in any other
  // group redrew it and ran the check (every rule over every live address) again.
  assert.equal((RedirectsList as unknown as { $$typeof: symbol }).$$typeof, Symbol.for("react.memo"));
  const doctor = DOCTOR as DoctorContent;
  const service = doctor.practice.services[0];
  const page = doctor.pages.find((candidate) => candidate.enabled && candidate.slug !== "home");
  assert.ok(page && service);
  const doc: Content = {
    ...doctor,
    redirects: [
      { from: `/el/${page.slug}`, to: "/el", permanent: true },
      { from: `/en/services/${service.slug}`, to: "el", permanent: true },
      { from: "/el/palia", to: "/el", permanent: true },
    ],
  };
  const before = redirectsSlice(doc);
  // The edits the other groups make: identity, contact, the rating, the header's button, the announcement, a link.
  const elsewhere: Content[] = [
    { ...doc, identity: { ...doc.identity, name: { el: "Άλλο όνομα", en: "" } } },
    { ...doc, contact: { ...doc.contact, phone: "210 0000000" } },
    { ...doc, rating: null },
    SITE_FIELD_SPECS.header.write(doc, { ...SITE_FIELD_SPECS.header.read(doc.site.header), "cta.href": "/el/contact" }),
    SITE_FIELD_SPECS.announcement.write(doc, { ...SITE_FIELD_SPECS.announcement.read(doc.announcement), enabled: true }),
    SITE_FIELD_SPECS.presence.write(doc, { ...SITE_FIELD_SPECS.presence.read(doc.presence), vrisko: "https://www.vrisko.gr/x" }),
    SITE_FIELD_SPECS.notFound.write(doc, { title: { el: "Δεν βρέθηκε", en: "" }, body: { el: "", en: "" } }),
  ];
  for (const [index, edited] of elsewhere.entries()) {
    assert.notEqual(edited, doc, `edit ${index + 1} changed the document`);
    const after = redirectsSlice(edited);
    assert.deepEqual(Object.keys(after), Object.keys(before));
    for (const key of Object.keys(before) as (keyof typeof before)[]) assert.equal(after[key], before[key], `edit ${index + 1}: ${key}`);
  }
  // What the list says from its props is what the whole document says: nothing the check reads is left out.
  const fromSlice = ({ redirects, pages, vertical, services }: ReturnType<typeof redirectsSlice>) => redirectWarnings({ vertical, pages, practice: { services }, redirects });
  assert.deepEqual(fromSlice(before), redirectWarnings(doc));
  assert.equal(redirectWarnings(doc).length, 3, "a live page, a live service page with a refused new path");
  // A document of another vertical (a stand-in: only the doctor vertical exists today) has no service pages.
  const other = { ...DOCTOR, vertical: "dentist", redirects: [{ from: "/el/about", to: "/el", permanent: true }] } as unknown as Content;
  assert.equal(redirectsSlice(other).services, undefined);
  assert.deepEqual(fromSlice(redirectsSlice(other)), redirectWarnings(other));
  assert.equal(redirectWarnings(other).length, 1);
  // The wiring: the tab hands the list its slice and checks nothing itself.
  const source = sourceText("src/app/admin/tab-site.tsx");
  assert.match(source, /<RedirectsList \{\.\.\.redirectsSlice\(content\)\} onChange=\{onRedirects\} \/>/);
  assert.equal(source.split("redirectWarnings(").length - 1, 1, "asked once, inside the memo'd list");
});

test("a read-only site: every editing control sits in a disabled fieldset; the JSON switch, which edits nothing, does not", () => {
  const html = tab(DOCTOR, { readOnly: true });
  const all = groups(html);
  assert.equal(all.length, 9);
  for (const group of all) assert.equal(group.html.split('<fieldset class="editor-lock" disabled="">').length - 1, 1, `${group.id}: its forms sit in one disabled fieldset`);
  assert.ok(!tab(DOCTOR).includes('<fieldset class="editor-lock" disabled="">'));
  const advanced = all.find((group) => group.id === "advanced")!.html;
  const afterLastLock = advanced.slice(advanced.lastIndexOf("</fieldset>"));
  assert.ok(afterLastLock.includes("Δεδομένα JSON"), "the switch is outside the lock");
});

test("a section's data form shows fields of its group in this tab, under the same labels: one form, two places", () => {
  const byId = Object.fromEntries(groups(tab(DOCTOR)).map((group) => [group.id, new Set(labels(group.html))]));
  const sources: DataSource[] = ["services", "cv", "credentials", "insurance", "expertise", "rating", "presence", "contact"];
  for (const source of sources) {
    const form = createElement(DataSourceForm, { source, content: DOCTOR, onContentChange: () => undefined });
    const shown = labels(editorHtml(form));
    // UXF-32: a services section lists its services' names and sends to the group; the list's fields are the group's own.
    if (source !== "services") assert.ok(shown.length > 0, `${source} draws fields`);
    const group = SITE_GROUP_OF_SOURCE[source];
    assert.ok(byId[group], `${source}: the tab has the group «${SITE_GROUP_LABELS[group]}»`);
    // The social links of the contact data are in «Διαδίκτυο» in the tab (UX-027); a section's contact form still shows them.
    const places = source === "contact" ? [group, "presence" as const] : [group];
    for (const label of shown) assert.ok(places.some((place) => byId[place].has(label)), `${source}: «${label}» is in «${SITE_GROUP_LABELS[group]}»`);
  }
});

test("a section's own fields and the data form drawn below them never call two different things by one name", () => {
  // Review round 2 of wave C: the reviews strip's «Πλήθος κριτικών» (how many it shows) stood above the rating's
  // «Πλήθος κριτικών» (how many there are), in one settings panel.
  const plain = (label: string) => label.replace(/ \((Ελληνικά|Αγγλικά)\)$/, "");
  const withData = Object.values(FIELD_SPECS).filter((spec) => spec.data !== undefined);
  assert.ok(withData.length >= 8);
  for (const spec of withData) {
    const own = new Set(walkFields(spec.fields).flatMap(({ field }) => (field.label ? [field.label] : [])));
    for (const content of [DOCTOR, { ...DOCTOR, vertical: "dentist" } as unknown as Content]) {
      // On a document without the data the form draws its note and no field: nothing to share a label with.
      const form = createElement(DataSourceForm, { source: spec.data!.source, content, onContentChange: () => undefined });
      const shared = [...new Set(labels(editorHtml(form)).map(plain))].filter((label) => own.has(label));
      assert.deepEqual(shared, [], `${spec.type} (${content.vertical}): a label of its own fields is also a label of its data form`);
    }
  }
  assert.equal(specFor("reviews-strip")?.fields.find((field) => field.name === "limit")?.label, "Πόσες κριτικές");
});

test("«Ανάγνωση αριθμών» sits in Βαθμολογία of a writable site", () => {
  const local: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: "Ιατρείο Α" };
  const rating = (html: string) => groups(html).find((group) => group.id === "rating")?.html ?? "";
  // The button's own markup: the name is short now, and a field's hint may quote it.
  const button = `>${RATING_SCAN_LABEL}</button>`;
  assert.ok(rating(tab(DOCTOR, { host: local })).includes(button), "the local editor has the button");
  assert.ok(!tab(DOCTOR, { host: { ...local, readOnly: true }, readOnly: true }).includes(button), "a linked site writes nothing");
  assert.ok(!tab({ ...DOCTOR, rating: null } as Content, { host: local }).includes(button), "no rating, nothing to update");
});

test("SITE-09: a menu group's page is a dropdown of the site's pages; a page that is not there stays in it, marked and warned", () => {
  const withGroupPage = (page: string): Content => ({
    ...DOCTOR,
    site: { ...DOCTOR.site, header: { ...DOCTOR.site.header, groups: DOCTOR.site.header.groups.map((group, index) => (index === 0 ? { ...group, page } : group)) } },
  });
  const chrome = (content: Content) => groups(tab(content)).find((group) => group.id === "chrome")?.html ?? "";
  const select = (html: string) => /<select[^>]*>[\s\S]*?<\/select>/.exec(html.slice(html.indexOf("Σελίδα ομάδας")))?.[0] ?? "";

  const good = select(chrome(withGroupPage("services")));
  assert.match(good, /<option value="">— Καμία —<\/option>/);
  for (const page of DOCTOR.pages) assert.ok(good.includes(`<option value="${page.slug}"`), page.slug);
  assert.match(good, /<option value="services" selected="">/);
  assert.ok(!chrome(withGroupPage("services")).includes("Δεν υπάρχει σελίδα"));

  const missing = chrome(withGroupPage("δεν-υπάρχει"));
  assert.match(select(missing), /<option value="δεν-υπάρχει" selected="">δεν-υπάρχει \(δεν υπάρχει\)<\/option>/);
  assert.match(missing, /Δεν υπάρχει σελίδα «δεν-υπάρχει»/);
  // No group page at all: the empty choice is the selected one.
  assert.match(select(chrome(DOCTOR)), /<option value="" selected="">— Καμία —<\/option>/);
});

test("the header button link and the announcement link are page choosers (UXF2-B4-K); an emptied announcement link is stored as null", () => {
  const ctaHref = SITE_FIELD_SPECS.header.fields.find((spec) => spec.name === "cta.href");
  const link = SITE_FIELD_SPECS.announcement.fields.find((spec) => spec.name === "link");
  for (const spec of [ctaHref, link]) {
    assert.ok(spec && spec.kind === "text" && !spec.localized);
    assert.equal(spec.pageLink, true, spec.name);
  }
  const linked = SITE_FIELD_SPECS.announcement.write(DOCTOR, { ...SITE_FIELD_SPECS.announcement.read(DOCTOR.announcement), link: "/contact" });
  assert.equal(linked.announcement?.link, "/contact");
  const emptied = SITE_FIELD_SPECS.announcement.write(linked, { ...SITE_FIELD_SPECS.announcement.read(linked.announcement), link: "" });
  assert.equal(emptied.announcement?.link, null);
});

test("the sheet draws both choosers (UXF2-B4-K): a stored full link opens on «Εξωτερικός σύνδεσμος» and shows it; no link opens on «— καμία —»", () => {
  const card = (id: string) => groups(tab(DOCTOR)).find((group) => group.id === id)?.html ?? "";
  /** The chooser labelled `label` in `html`, and what follows it up to the next field label. */
  const chooser = (html: string, label: string) => {
    const at = html.indexOf(`>${label}</label>`);
    assert.ok(at >= 0, `a field «${label}»`);
    const rest = html.slice(at);
    return { select: /<select[^>]*>[\s\S]*?<\/select>/.exec(rest)?.[0] ?? "", after: rest.slice(0, rest.indexOf("</select>") + 2000) };
  };

  const storedHref = DOCTOR.site.header.cta?.href ?? "";
  assert.match(storedHref, /^https:\/\/www\.doctoranytime\.gr\//, "the example stores its DoctorAnytime page, as dr-deigmatias does");
  const header = chooser(card("chrome"), "Σύνδεσμος κουμπιού");
  // The site's pages come from `PageLinkOptionsContext`, which the shell provides (pinned in page-link-field.test.ts).
  assert.match(header.select, /<option value="external" selected="">Εξωτερικός σύνδεσμος<\/option>/);
  assert.ok(header.after.includes(`value="${storedHref}"`), "the stored address is shown unchanged under «Διεύθυνση»");

  assert.equal(DOCTOR.announcement?.link ?? null, null);
  const announcement = chooser(card("announcement"), "Σύνδεσμος");
  assert.match(announcement.select, /<option value="" selected="">— καμία —<\/option>/);
});
