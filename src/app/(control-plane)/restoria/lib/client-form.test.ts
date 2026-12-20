import assert from "node:assert/strict";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClientSiteSheet } from "../components/client-dialog";
import { ClientPanel } from "../components/client-panel";
import { SitesDashboard } from "../components/sites-dashboard";
import { daysOfSchedule, HOURS_SCHEDULES } from "@/lib/hours-edit";
import { MEDICAL_SPECIALTIES } from "@/lib/medical-specialty";
import { setUiLanguage } from "@/lib/ui-text";
import { clientFilesDir, saveClientFile } from "./client-files";
import {
  clientFileFromForm,
  clientRecordFromForm,
  clientFormFromPreset,
  clientFormFromRecord,
  clientFormProblems,
  clientFormWarnings,
  EMPTY_CLIENT_FORM,
  englishNameOf,
  englishPlaceOf,
  gemiWarning,
  hoursFromWeek,
  isPhotoBytes,
  keptFromFile,
  PHOTO_SIGNATURE_BYTES,
  NAME_REQUIRED,
  OTHER_SPECIALTY_REQUIRED,
  photoUploadNames,
  SPECIALTY_REQUIRED,
  vatNumberWarning,
  withKeptParts,
  withTypedText,
  zipWarning,
  type ClientFormValues,
} from "./client-form";
import { clientProblem } from "./client-rules";
import { newSiteForClientPath } from "./dashboard-copy";
import { parseClientPreset, UNFILLED_LABELS } from "./client-preset";
import { parseCreateRequest } from "./site-requests";
import { createSiteWithReport, readSite } from "./sites";
import { OTHER_SPECIALTY, SPECIALTY_CHOICES } from "./specialties";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";

/** The engine's template library (`templates/`) is not shipped to a site repository (`RESTORIA_ONLY_PATHS`). */
const TEMPLATES_SKIP = skipInSiteRepository("templates/ is engine-only and not shipped (RESTORIA_ONLY_PATHS)");

/**
 * «Νέος πελάτης…» (plan 39 task 2a): the form's values → a client file the import reads, its problems by the form's
 * fields, the ΑΦΜ/ΓΕΜΗ warnings, the photos' names, the kept client file and the dialog's markup. No network.
 */

const SITE = { displayName: "Ιατρείο Πέτρου", slug: "dr-petrou" };

function form(values: Partial<ClientFormValues>): ClientFormValues {
  return { ...EMPTY_CLIENT_FORM, ...values };
}

const FULL = form({
  nameEl: "Δρ. Ελένη Ιωαννίδου",
  nameEn: "Dr. Eleni Ioannidou",
  specialtyId: "Surgical",
  bioEl: "Χειρουργός με εμπειρία.",
  street: "Οδός 1",
  zip: "54600",
  area: "Κέντρο",
  city: "Θεσσαλονίκη",
  areaEn: "Kentro",
  cityEn: "Thessaloniki",
  phone: "+30 2310 000000",
  email: "info@iatreio.example",
  hours: hoursFromWeek(HOURS_SCHEDULES[1].week),
  vatNumber: "090000045",
  gemi: "000000000000",
  accountId: "c37183c7ff194115979e93e5b6228d1b",
  domain: "Iatreio-Ioannidou.gr",
  portrait: "portreto.jpg",
});

test("only the name and the specialty are required", () => {
  assert.deepEqual(clientFormProblems(EMPTY_CLIENT_FORM, SITE), { nameEl: NAME_REQUIRED, specialtyId: SPECIALTY_REQUIRED });
  assert.deepEqual(clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic" }), SITE), {});
  assert.deepEqual(clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: OTHER_SPECIALTY }), SITE), { specialtyOtherEl: OTHER_SPECIALTY_REQUIRED });
});

test("the form writes a client file of the import's own shape, every field in its place", () => {
  const file = clientFileFromForm(FULL, SITE);
  const result = parseClientPreset(file);
  assert.ok(result.ok, JSON.stringify(!result.ok && result.problems));
  const preset = result.preset;
  // A woman's name takes the specialty's woman's title; schema.org's member and the practice's line come with it.
  assert.deepEqual(preset.doctor.specialty, { el: "Γενική Χειρουργός", en: "General Surgeon" });
  assert.equal(preset.doctor.medicalSpecialty, "Surgical");
  assert.deepEqual(preset.practice.brandLine, { el: "Χειρουργικό Ιατρείο", en: "Surgical Office" });
  assert.deepEqual(preset.doctor.bio, { el: "Χειρουργός με εμπειρία.", en: "" });
  assert.deepEqual(preset.contact.address, { street: "Οδός 1", zip: "54600", area: "Κέντρο", city: "Θεσσαλονίκη", areaEn: "Kentro", cityEn: "Thessaloniki" });
  assert.deepEqual(preset.hours?.monday, [
    { open: "09:00", close: "14:00" },
    { open: "17:00", close: "21:00" },
  ]);
  assert.deepEqual(preset.hours?.saturday, []);
  assert.equal(preset.legal?.vatNumber, "090000045");
  assert.equal("ownerEmails" in preset, false, "plan 62: no owner addresses");
  assert.equal(preset.accountId, "c37183c7ff194115979e93e5b6228d1b");
  assert.equal(preset.domain, "iatreio-ioannidou.gr");
  assert.deepEqual(preset.photos, { portrait: "portreto.jpg", logo: null });
  assert.equal(preset.slug, "dr-petrou");
  // Empty fields are left out of the file, so the import lists them as still the example's.
  assert.equal("legalName" in (file.legal as object), false);
  assert.equal(clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic" }), SITE).legal, undefined);
});

test("RS-UX-FIX-05: the registry number and its association sit together in the sheet under one label, and the file round-trips both", () => {
  const typed = form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", registrationNo: "Α.Π. 1234", associationEl: "Ιατρικός Σύλλογος Αθηνών", associationEn: "Athens Medical Association" });
  const parsed = parseClientPreset(clientFileFromForm(typed, SITE));
  assert.ok(parsed.ok);
  assert.equal(parsed.preset.doctor.registrationNo, "Α.Π. 1234");
  assert.deepEqual(parsed.preset.doctor.association, { el: "Ιατρικός Σύλλογος Αθηνών", en: "Athens Medical Association" });
  const back = clientFormFromPreset(parsed.preset);
  assert.deepEqual([back.registrationNo, back.associationEl, back.associationEn], ["Α.Π. 1234", "Ιατρικός Σύλλογος Αθηνών", "Athens Medical Association"]);
  assert.equal(keptFromFile({ doctor: { association: "Σύλλογος" } }).doctor, undefined, "the form shows it now, so nothing is kept apart");
  const none = parseClientPreset(clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic" }), SITE));
  assert.ok(none.ok);
  assert.equal(none.preset.doctor.association, null, "left empty, the example's stays and is listed");
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  const labels = [...markup.matchAll(/class="admin-dialog-label">([^<]+)</g)].map((label) => label[1]);
  assert.equal(labels.indexOf("Ιατρικός σύλλογος"), labels.indexOf("Αριθμός μητρώου") + 1, "the association follows the number");
  assert.ok(!labels.includes("Αρ. μητρώου"), "one label for the number");
  // The legal name is asked for as the handover asks for it (no «προαιρετικό»); the seat says that empty is not shown (Owner 2026-11-22).
  assert.ok(markup.includes("Όπως στην εφορία. Ζητείται πριν ανοίξει ο ιστότοπος"), "the legal name is asked for, not called optional");
  assert.ok(markup.includes("Η έδρα, όπως στην εφορία. Κενή: δεν εμφανίζεται στο υποσέλιδο."), "the seat says empty is not shown");
  assert.ok(!markup.includes("δεν συμπληρώνεται μόνη της") && !markup.includes("καταστατική"));
  assert.ok(!markup.includes("Όπως στην εφορία (προαιρετικό)"));
});

test("the reader's problems come back under the form's own fields, without the JSON field name", () => {
  const problems = clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", email: "not-an-address", domain: "https://x.gr/", street: "Οδός 1" }), SITE);
  assert.match(problems.email ?? "", /^Η διεύθυνση email δεν είναι σωστή/);
  assert.match(problems.domain ?? "", /χωρίς https:\/\//);
  assert.match(problems.city ?? "", /Λείπει η πόλη/, "an address needs its city");
  for (const message of Object.values(problems)) assert.doesNotMatch(message ?? "", /^«/);
});

test("ΑΦΜ and ΓΕΜΗ only warn: the file keeps them as typed and the form still creates", () => {
  assert.equal(vatNumberWarning("090000045"), null, "a valid ΑΦΜ (check digit 5)");
  assert.equal(vatNumberWarning(""), null);
  assert.match(vatNumberWarning("090000046") ?? "", /τελευταίο ψηφίο/);
  assert.match(vatNumberWarning("12345") ?? "", /9 ψηφία/);
  assert.match(vatNumberWarning("12345") ?? "", /^Το ΑΦΜ έχει/, "the ΑΦΜ is neuter (UXF2-B8-A, B8-32)");
  assert.match(vatNumberWarning("090000046") ?? "", /^Το ΑΦΜ δεν φαίνεται σωστό /);
  assert.equal(gemiWarning("001234567000"), null);
  assert.match(gemiWarning("ΓΕΜΗ-12") ?? "", /12 ψηφία/);
  const values = form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", vatNumber: "12345", gemi: "abc" });
  assert.deepEqual(Object.keys(clientFormWarnings(values)).sort(), ["gemi", "vatNumber"]);
  assert.deepEqual(clientFormProblems(values, SITE), {}, "never a problem");
  const result = parseClientPreset(clientFileFromForm(values, SITE));
  assert.ok(result.ok && result.preset.legal?.vatNumber === "12345" && result.preset.legal.gemi === "abc");
});

test("AUD-01-b-001: in English the phone problem loses its quoted field key too", async () => {
  await setUiLanguage("en");
  try {
    const lettered = clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", phone: "12ab" }), SITE);
    assert.equal(lettered.phone, "Is not a phone number: only digits, spaces and + ( ) -, e.g. 2310 000000.");
  } finally {
    await setUiLanguage("el");
  }
  const greek = clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", phone: "2310 ΑΒΓ" }), SITE);
  assert.match(greek.phone ?? "", /^Δεν είναι τηλέφωνο/);
});

test("live-test fixes: photos by their bytes, a phone without letters, a 5-digit ΤΚ, sentences with a capital, the list in Greek order", () => {
  const bytes = (...values: number[]) => new Uint8Array([...values, ...new Array(PHOTO_SIGNATURE_BYTES).fill(0)].slice(0, PHOTO_SIGNATURE_BYTES));
  assert.ok(isPhotoBytes(bytes(0xff, 0xd8, 0xff, 0xe0)), "JPEG");
  assert.ok(isPhotoBytes(bytes(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)), "PNG");
  assert.ok(isPhotoBytes(bytes(0x52, 0x49, 0x46, 0x46, 1, 2, 3, 4, 0x57, 0x45, 0x42, 0x50)), "WebP");
  assert.ok(!isPhotoBytes(new TextEncoder().encode("%PDF-1.7 renamed.jpg")), "a PDF renamed to .jpg");
  assert.ok(!isPhotoBytes(new Uint8Array()), "an empty file");

  const lettered = clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", phone: "2310 ΑΒΓ" }), SITE);
  assert.match(lettered.phone ?? "", /^Δεν είναι τηλέφωνο/, "under «Τηλέφωνο», starting with a capital");
  assert.deepEqual(clientFormProblems(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", phone: "+30 (2310) 000-000" }), SITE), {});
  assert.equal(zipWarning("546 21"), null);
  assert.equal(zipWarning(""), null);
  assert.match(zipWarning("5462") ?? "", /5 ψηφία/);
  assert.deepEqual(Object.keys(clientFormWarnings(form({ zip: "ΤΚ1" }))), ["zip"]);

  const titles = SPECIALTY_CHOICES.map((specialty) => specialty.el);
  assert.deepEqual(titles, [...titles].sort((first, second) => first.localeCompare(second, "el")));
  assert.ok(titles.indexOf("Ψυχίατρος") < titles.indexOf("Ψυχολόγος"));
  assert.equal(UNFILLED_LABELS["practice.cv"], "Αναλυτικό βιογραφικό", "not the form's «Σύντομο βιογραφικό»");
  assert.equal(UNFILLED_LABELS["contact.email"], "Email ιατρείου");
});

test("dropdowns: every specialty and every hours preset makes a valid file; members are schema.org's", () => {
  for (const specialty of SPECIALTY_CHOICES) {
    if (specialty.medicalSpecialty) assert.ok(MEDICAL_SPECIALTIES.includes(specialty.medicalSpecialty), specialty.id);
    assert.ok(parseClientPreset(clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: specialty.id }), SITE)).ok, specialty.id);
  }
  assert.equal(new Set(SPECIALTY_CHOICES.map((specialty) => specialty.id)).size, SPECIALTY_CHOICES.length);
  for (const preset of HOURS_SCHEDULES) {
    const result = parseClientPreset(clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic", hours: hoursFromWeek(preset.week) }), SITE));
    assert.ok(result.ok && result.preset.hours !== null, preset.id);
  }
  const later = parseClientPreset(clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic" }), SITE));
  assert.ok(later.ok && later.preset.hours === null, "«Αργότερα»: no hours, listed for later");
});

test("the picked photos get latin site names, unique among themselves", () => {
  const names = photoUploadNames({ portrait: "Πορτρέτο.JPG", logo: "logo.png", photos: ["Είσοδος.jpeg", "logo.png", "Πορτρέτο.jpg"] });
  assert.deepEqual(names, { portrait: "portreto.jpg", logo: "logo.png", photos: ["eisodos.jpg", "logo-2.png", "portreto-2.jpg"] });
});

function tempWorkspace(t: TestContext): string {
  const base = mkdtempSync(join(tmpdir(), "restoria-client-form-"));
  const previous = process.env.RESTORIA_SITES_DIR;
  process.env.RESTORIA_SITES_DIR = join(base, "sites");
  t.after(() => {
    if (previous === undefined) delete process.env.RESTORIA_SITES_DIR;
    else process.env.RESTORIA_SITES_DIR = previous;
    rmSync(base, { recursive: true, force: true });
  });
  return base;
}

test("a site from the form: created through the import, the portrait in place, the client file kept beside the sites", (t) => {
  const base = tempWorkspace(t);
  const file = clientFileFromForm(FULL, SITE);
  const request = parseCreateRequest({ slug: SITE.slug, displayName: SITE.displayName, source: { kind: "preset", preset: file }, saveClientFile: true });
  assert.deepEqual(request.clientFile, file);
  assert.equal(parseCreateRequest({ slug: SITE.slug, displayName: SITE.displayName, source: { kind: "preset", preset: file } }).clientFile, undefined);

  const { preset: report } = createSiteWithReport(request);
  const opened = readSite(SITE.slug);
  assert.equal(opened.content.vertical, "doctor");
  const hero = opened.content.pages.find((page) => page.slug === "home")?.sections[0] as unknown as { props: { portrait: string } };
  assert.equal(hero.props.portrait, "content/media/client/portreto.jpg");
  assert.ok(report && !report.unfilled.includes("practice.portrait"));
  assert.ok(report.leftovers.every((leftover) => typeof leftover.path === "string" && leftover.where.length > 0));

  assert.equal(clientFilesDir(), join(base, "clients"), "next to the sites, not in templates/");
  const first = saveClientFile(SITE.slug, file);
  const second = saveClientFile(SITE.slug, file);
  assert.equal(first, join(base, "clients", "dr-petrou.json"));
  assert.equal(second, join(base, "clients", "dr-petrou-2.json"), "an existing file is never overwritten");
  assert.deepEqual(JSON.parse(readFileSync(first, "utf8")), file);
  assert.ok(existsSync(dirname(first)));
});

test("UX-029: the services typed one per line go to the site's services; none typed keeps «Υπηρεσίες» in the list of what is left", (t) => {
  tempWorkspace(t);
  const typed = form({ nameEl: "Δρ. Νίκος Πέτρου", specialtyId: "Anesthesia", servicesText: ["Αναισθησία για χειρουργεία", "", "  Προεγχειρητικός έλεγχος  ", "Αναισθησία για χειρουργεία"].join("\n") });
  const file = clientFileFromForm(typed, SITE);
  const parsed = parseClientPreset(file);
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.problems));
  // Blank lines are left out, and two lines with one name get slugs of their own.
  assert.deepEqual(parsed.preset.services?.map((service) => service.name.el), ["Αναισθησία για χειρουργεία", "Προεγχειρητικός έλεγχος", "Αναισθησία για χειρουργεία"]);
  assert.equal(new Set(parsed.preset.services?.map((service) => service.slug)).size, 3);
  assert.equal(clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: "Urologic" }), SITE).services, undefined, "none typed: no services in the file");

  const withServices = createSiteWithReport(parseCreateRequest({ slug: SITE.slug, displayName: SITE.displayName, source: { kind: "preset", preset: file } }));
  assert.ok(!withServices.preset?.unfilled.includes("practice.services"));
  assert.ok(!withServices.preset?.leftovers.some((leftover) => leftover.where === UNFILLED_LABELS["practice.services"]), "typed services are not left");
  assert.equal(readSite(SITE.slug).content.practice.services.length, 3);

  const without = createSiteWithReport(parseCreateRequest({ slug: "dr-xoris", displayName: "Δρ Χωρίς", source: { kind: "preset", preset: clientFileFromForm(form({ nameEl: "Δρ. Α Β", specialtyId: "Anesthesia" }), SITE) } }));
  assert.ok(without.preset?.leftovers.some((leftover) => leftover.where === UNFILLED_LABELS["practice.services"] && leftover.path === "practice.services"), "none typed: the row stays, with its «Μετάβαση»");
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.ok(markup.includes('>Υπηρεσίες<span class="optional-mark"> προαιρετικό</span></label>'), "the dialog has the optional field, with its «προαιρετικό» and no required mark");
});

test("the dialog: its groups, short names, dropdowns and file pickers; the answer links each leftover to its field", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  for (const legend of ["Ιατρός", "Ιατρείο", "Ωράριο", "Παράδοση", "Ιστότοπος"]) assert.ok(markup.includes(`<legend>${legend}</legend>`), legend);
  // «Νομικά», «Φωτογραφίες» and the «(EN)» twins are folded (UX-019): a closed group each, with its filled count.
  for (const legend of ["Νομικά", "Φωτογραφίες", "Αγγλική έκδοση (EN)"]) {
    assert.ok(markup.includes(`<summary>${legend} <span class="cp-client-fold-count">0 συμπληρωμένα</span></summary>`), legend);
    assert.ok(!markup.includes(`<legend>${legend}</legend>`), `${legend} is not an open group`);
  }
  // The doctor's name and the specialty are required: their labels end with the «*» and its hidden word.
  const requiredMark = '<span class="required-mark" aria-hidden="true"> *</span><span class="visually-hidden"> Υποχρεωτικό</span>';
  for (const label of ["Όνομα ιατρού", "Ειδικότητα"]) assert.ok(markup.includes(`>${label}${requiredMark}</label>`), label);
  const optionalMark = '<span class="optional-mark"> προαιρετικό</span>';
  for (const label of ["Σύντομο βιογραφικό", "Οδός", "ΑΦΜ", "ΓΕΜΗ", "Cloudflare", "Τομέας", "Πορτρέτο", "Λογότυπο"]) assert.ok(markup.includes(`>${label}</label>`) || markup.includes(`>${label}${optionalMark}</label>`), label);
  for (const label of markup.matchAll(/class="admin-dialog-label">([^<]+)</g)) assert.ok(label[1].replace(/\(EN\)/, "").trim().split(/\s+/).length <= 2, label[1]);
  assert.ok(markup.includes(">Ουρολόγος</option>") && markup.includes(`value="${OTHER_SPECIALTY}"`), "the specialty dropdown");
  assert.ok(markup.includes(`<option value="weekdays-split">${HOURS_SCHEDULES[1].label.replace("&", "&amp;")}</option>`), "the usual hours are a drop-down choice");
  assert.ok(markup.includes('<option value="later"'), "the hours can be left for later");
  assert.match(markup, /<select id="[^"]+-hours-first"/, "«Αλλαγή» of «Έλεγχος» jumps to the drop-down");
  assert.ok(!markup.includes(">Αργότερα</button>") && !markup.includes("Ορισμός ανά ημέρα"), "no quick-fill buttons or link any more");
  // The three photo pickers, and the hidden one behind «Επιλογή αρχείου…» (a button, reached by keyboard; UXF-11: it takes every quick-start format and the JSON kinds).
  assert.equal((markup.match(/type="file"/g) ?? []).length, 4);
  assert.match(markup, /<button type="button" class="admin-dialog-button" aria-describedby="[^"]+-load-hint">Επιλογή αρχείου…<\/button>/);
  assert.match(markup, /<input type="file" accept="[^"]*\.docx[^"]*\.json[^"]*" hidden="" tabindex="-1"\/>/);
  assert.match(markup, /<div role="status"><\/div>/, "a file's problems are spoken politely, as the import's were");
});

test("«Επιλογή αρχείου…»: a client file fills the form, and what the form cannot show is kept for «Δημιουργία»", { skip: TEMPLATES_SKIP }, () => {
  const raw: unknown = JSON.parse(readFileSync(join(process.cwd(), "templates", "clients", "example-doctor.json"), "utf8"));
  const parsed = parseClientPreset(raw);
  assert.ok(parsed.ok);
  const values = clientFormFromPreset(parsed.preset);
  assert.deepEqual([values.nameEl, values.nameEn], ["Δρ. Ελένη Ιωαννίδου", "Dr. Eleni Ioannidou"]);
  assert.equal(values.specialtyId, "internal-medicine", "«Παθολόγος» is the list's entry");
  assert.deepEqual([values.city, values.zip, values.phone, values.email], ["Θεσσαλονίκη", "54600", "+30 2310 000000", "info@iatreio-ioannidou.example"]);
  assert.deepEqual([values.legalName, values.vatNumber, values.domain], ["Ελένη Ιωαννίδου", "000000000", "iatreio-ioannidou.example"]);
  assert.equal(values.hours?.find((day) => day.day === "tuesday")?.ranges[0]?.open, "09:00", "the file's week is shown day by day");

  const kept = keptFromFile(raw);
  assert.deepEqual(Object.keys(kept).sort(), ["contact", "doctor", "links", "photosFolder", "practice", "services"]);
  const site = { displayName: "Ιατρείο Ιωαννίδου", slug: "dr-ioannidou" };
  const file = withKeptParts(clientFileFromForm(values, site), kept);
  const again = parseClientPreset(file);
  assert.ok(again.ok, "the merged file passes the same reader");
  assert.equal(again.preset.services?.length, 2);
  assert.equal(again.preset.photosFolder, "C:\\Πελάτες\\dr-ioannidou\\photos");
  assert.deepEqual(again.preset.doctor.languages, ["Ελληνικά", "English"]);
  assert.equal(again.preset.hours?.tuesday[0]?.open, "09:00");
  assert.equal(again.preset.contact.phone, "+30 2310 000000", "the form's own fields come from the form");

  // A quick-fill week for the hours, or a changed field, wins over the file.
  const changed = { ...values, hours: hoursFromWeek(HOURS_SCHEDULES[0].week), phone: "2310 111111" };
  const mine = parseClientPreset(withKeptParts(clientFileFromForm(changed, site), keptFromFile(raw)));
  assert.ok(mine.ok);
  assert.equal(mine.preset.contact.phone, "2310 111111");
  assert.equal(mine.preset.hours?.tuesday[0]?.close, "17:00");

  // A week is shown day by day; a specialty the list lacks becomes «Άλλη».
  const other = parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { specialty: "Αγγειοχειρουργός" }, hours: { ...HOURS_SCHEDULES[1].week } });
  assert.ok(other.ok);
  const otherValues = clientFormFromPreset(other.preset);
  assert.deepEqual([otherValues.specialtyId, otherValues.specialtyOtherEl], [OTHER_SPECIALTY, "Αγγειοχειρουργός"]);
  assert.deepEqual(otherValues.hours, hoursFromWeek(HOURS_SCHEDULES[1].week));
  assert.deepEqual(keptFromFile("not a file"), {});
});

// RS-ONBOARD-08: an ingest record has a city and one address line, no street of its own.
const INGEST_RECORD = { name: "Ιατρείο Το Πηγάδι", specialtyId: "", city: "Θεσσαλονίκη", email: "info@pigadi.example", phone: "2310 123456" };
const INGEST_SITE = { displayName: "Ιατρείο Το Πηγάδι", slug: "to-pigadi" };

test("an ingest-shaped record's address line fills street, zip and area, so «Δημιουργία» has nothing left to refuse", () => {
  const values = clientFormFromRecord({ ...INGEST_RECORD, area: "Καλαμαριά", addressLine: "Ερμού 12, Καλαμαριά, 551 32 Θεσσαλονίκη", specialtyLine: "Ουρολογικό Ιατρείο" });
  assert.deepEqual([values.street, values.zip, values.area, values.city], ["Ερμού 12", "551 32", "Καλαμαριά", "Θεσσαλονίκη"]);
  assert.equal(values.specialtyId, "Urologic", "the record's specialty line is offered once: the list's choice it names");
  assert.deepEqual(clientFormProblems(values, INGEST_SITE), {}, "nothing refuses «Δημιουργία»");
});

test("an address line splits only where it is reliable; any other stays whole, as typed, in «Οδός»", () => {
  const split = (addressLine: string) => {
    const { street, zip, area } = clientFormFromRecord({ ...INGEST_RECORD, addressLine });
    return [street, zip, area];
  };
  assert.deepEqual(split("Ερμού 12, 54623 Θεσσαλονίκη"), ["Ερμού 12", "54623", ""]);
  assert.deepEqual(split("Ερμού 12, Θεσσαλονίκη 546 23"), ["Ερμού 12", "546 23", ""]);
  assert.deepEqual(split("Ερμού 12, θεσσαλονικη"), ["Ερμού 12", "", ""], "the city is matched without case or accents");
  assert.deepEqual(split("Ερμού 12, Θεσσαλονίκη, Θεσσαλονίκη"), ["Ερμού 12", "", ""], "a repeated city is dropped");
  assert.deepEqual(split("Ερμού 12"), ["Ερμού 12", "", ""]);
  const whole = (line: string) => [line, "", ""];
  for (const line of [
    "Ερμού 12 Θεσσαλονίκη 546 23", // no commas: nothing to split on
    "Ερμού 12, 3ος όροφος, Θεσσαλονίκη", // a place with a digit is not an area
    "Ερμού 12, Καλαμαριά, Θεσσαλονίκη, Πυλαία", // two places that are not the city
    "Ερμού 12, Καλαμαριά", // a place that is not the record's own area
    "Ερμού 12, 546 23, 546 24 Θεσσαλονίκη", // two postal codes
    ", Θεσσαλονίκη", // no street
    "Ερμού 12, Ελλάδα, Θεσσαλονίκη", // a country is no area
    "Ερμού 12, Τ.Κ. 546 23, Θεσσαλονίκη", // a label is no area
    "Ερμού 12, Ισόγειο, Θεσσαλονίκη", // a floor is no area
    "Ερμού 12, Β' όροφος, Θεσσαλονίκη", // a floor is no area
  ]) {
    assert.deepEqual(split(line), whole(line), line);
  }
  const withArea = (addressLine: string) => {
    const { street, zip, area } = clientFormFromRecord({ ...INGEST_RECORD, area: "Καλαμαριά", addressLine });
    return [street, zip, area];
  };
  assert.deepEqual(withArea("Ερμού 12, καλαμαρια, Θεσσαλονίκη"), ["Ερμού 12", "", "Καλαμαριά"], "the record's own area is accepted");
  assert.deepEqual(withArea("Ερμού 12, 546 23 Θεσσαλονίκη"), ["Ερμού 12", "546 23", "Καλαμαριά"], "a split line takes the stored area it does not name");
  assert.deepEqual(withArea("Ερμού 12, Ελλάδα, Θεσσαλονίκη"), ["Ερμού 12, Ελλάδα, Θεσσαλονίκη", "", ""], "a whole line takes no area");
  const stored = clientFormFromRecord({ ...INGEST_RECORD, street: "Οδός 1", zip: "11111", area: "Κέντρο", addressLine: "Οδός 1, Κέντρο, 11111 Θεσσαλονίκη" });
  assert.deepEqual([stored.street, stored.zip, stored.area], ["Οδός 1", "11111", "Κέντρο"], "stored parts are used as they are");
  const noCity = clientFormFromRecord({ ...INGEST_RECORD, city: "", addressLine: "Ερμού 12, Θεσσαλονίκη" });
  assert.deepEqual([noCity.street, noCity.city], ["Ερμού 12, Θεσσαλονίκη", ""], "with no city on the record nothing can be told apart");
  assert.equal(clientFormFromRecord({ ...INGEST_RECORD, specialtyLine: "Κάτι άλλο" }).specialtyId, "", "a specialty line the list does not name is not guessed");
  assert.equal(clientFormFromRecord({ ...INGEST_RECORD, specialtyId: "Dermatology", specialtyLine: "Ουρολογικό Ιατρείο" }).specialtyId, "Dermatology", "the record's own choice wins");
});

test("the sheet opened from a record shows the typed address in «Οδός» on step 1, and a missing street before «Επόμενο»", () => {
  const sheet = (record: object) =>
    // The sheet as the dashboard draws it after hydration, from the record (`ClientSiteDialog` draws nothing on the server).
    renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], initialValues: clientFormFromRecord({ ...INGEST_RECORD, ...record }), onCancel: () => {}, onCreated: () => {} }));
  const stepOne = (markup: string) => /data-step-panel="1">([\s\S]*?)data-step-panel="2"/.exec(markup)?.[1] ?? "";
  const unsplit = stepOne(sheet({ addressLine: "Ερμού 12 Θεσσαλονίκη 546 23" }));
  assert.match(unsplit, /value="Ερμού 12 Θεσσαλονίκη 546 23"/, "an address that cannot be split stays as typed in the street box");
  assert.doesNotMatch(unsplit, /Λείπει η οδός/);
  // A city or an area alone (no street, no whole line) is no address: the street line is shown, nothing is guessed.
  for (const record of [{}, { area: "Ηλιούπολη" }]) {
    const missing = stepOne(sheet(record));
    assert.match(missing, /Λείπει η οδός και ο αριθμός\./, "a record with a city and no address shows the street line on step 1");
    assert.match(missing, /id="[^"]*-street-error"/);
  }
});

test("«Δημιουργία ιστότοπου» of «Πελάτες»: the form starts from the record, and the dashboard opens it from the query", () => {
  const values = clientFormFromRecord({ name: "Δρ. Ελένη Ιωαννίδου", specialtyId: "Urologic", city: "Πάτρα", email: "e@example.com", phone: "2610 000000" });
  assert.deepEqual([values.nameEl, values.specialtyId, values.city, values.email, values.phone], ["Δρ. Ελένη Ιωαννίδου", "Urologic", "Πάτρα", "e@example.com", "2610 000000"]);
  assert.equal(clientFormFromRecord({ name: "Α", specialtyId: "gone", city: "", email: "", phone: "" }).specialtyId, "", "an unknown specialty is left to choose");
  assert.equal(newSiteForClientPath(7), "/restoria?new=client&from=7");
  const record = { id: 7, name: "Δρ. Ελένη Ιωαννίδου", specialtyId: "Urologic", city: "Πάτρα", email: "e@example.com", phone: "2610 000000" };
  const onArrival = renderToStaticMarkup(createElement(SitesDashboard, { initialSites: [], initialTrash: [], now: 0, startClientForm: { from: record } }));
  assert.doesNotMatch(onArrival, /<h2[^>]*>Νέος πελάτης<\/h2>/, "the server draws no sheet: it reads the saved draft and the width, so it opens after hydration (UXF-01)");
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], initialValues: values, onCancel: () => {}, onCreated: () => {} }));
  assert.match(markup, /<h2[^>]*>Νέος πελάτης<\/h2>/, "the client form is open on arrival");
  assert.match(markup, /value="Δρ\. Ελένη Ιωαννίδου"/);
  assert.match(markup, /<option value="Urologic" selected="">/);
  assert.match(markup, /value="Πάτρα"/);

  // In «Πελάτες»: «Δημιουργία ιστότοπου» until his «Ιστότοπος» is one of the dashboard's sites, then «Άνοιγμα ιστότοπου».
  const client = { ...record, status: "prospect" as const, notes: "", siteSlug: "", sampleSlug: "", sampleSeed: null, sampleMadeAt: null, createdAt: "", updatedAt: "" };
  const panel = (siteSlug: string) =>
    renderToStaticMarkup(
      createElement(ClientPanel, {
        detail: { client: { ...client, siteSlug }, tasks: [], emails: [], files: [] },
        sites: [{ slug: "dr-eleni", displayName: "Ιατρείο", revision: 1, readOnly: false, broken: null }],
        overview: { settings: { configured: false, githubOrg: null, expectedGithubLogin: null, checkedAt: null, accountCount: null }, sites: {} },
        onSaved: () => {},
      }),
    );
  assert.match(panel(""), /<a class="cp-button" href="\/restoria\?new=client&amp;from=7" aria-describedby="[^"]+">Δημιουργία ιστότοπου<\/a>/);
  assert.match(panel("gone"), />Δημιουργία ιστότοπου<\/a>/, "a site that is no longer there is made again");
  assert.match(panel("dr-eleni"), /<a class="cp-button" href="\/restoria\/sites\/dr-eleni">Άνοιγμα ιστότοπου<\/a>/);
  assert.doesNotMatch(panel("dr-eleni"), /Δημιουργία ιστότοπου<\/a>/);
});

test("UXF3-C14-N (C1-02): a phone the sheet accepts (up to 40 characters, with «/») is a phone the client record accepts", () => {
  const record = clientRecordFromForm(form({ nameEl: "Δρ. Α", phone: "2310 123456 / 2310 654321 / 6944" }), "a");
  assert.equal(record.phone.length, 32);
  assert.equal(clientProblem(record), null);
  assert.notEqual(clientProblem(clientRecordFromForm(form({ nameEl: "Δρ. Α", phone: "2".repeat(41) }), "a")), null, "41 digits stay refused");
});

test("UXF2-B12-B (B7-04): the sheet's street, postal code and phone boxes switch the browser's autofill off", () => {
  const markup = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  for (const suggestion of ["tel", "postal-code", "address-line1"]) {
    assert.doesNotMatch(markup, new RegExp(`autocomplete="${suggestion}"`, "i"), `autocomplete="${suggestion}" would write the Owner's own details into the client's site`);
  }
  for (const field of ["street", "zip", "phone", "mobile", "email"]) {
    const box = new RegExp(`<input[^>]*\\bid="[^"]*-${field}"[^>]*>`).exec(markup)?.[0] ?? "";
    assert.ok(box, `the ${field} box is drawn`);
    assert.match(box, /autocomplete="off"/i, field);
  }
});

// RS-UX-SCHEDULE-a: the usual schedules are the weeks the client file's quick-fill made

test("each schedule's days are the week hoursFromWeek makes of it", () => {
  for (const schedule of HOURS_SCHEDULES) assert.deepEqual(daysOfSchedule(schedule), hoursFromWeek(schedule.week), schedule.id);
});

// RS-UX-FORMS-b (NC-A-1..3): the English name, city and area follow the Greek ones until the Owner types them.
test("NC-A: English names are the site's transliteration, with «Δρ.» as «Dr.» and the usual English city names", () => {
  assert.equal(englishNameOf("Δρ. Ελένη Ιωαννίδου"), "Dr. Eleni Ioannidou");
  assert.equal(englishNameOf("ΔΡ ΠΑΠΑΔΟΠΟΥΛΟΥ-ΚΩΣΤΑ Μαρία"), "Dr. Papadopoulou-Kosta Maria");
  assert.equal(englishNameOf("Dr. Maria Ι."), "Dr. Maria I.");
  assert.equal(englishNameOf(""), "");
  assert.equal(englishPlaceOf("Θεσσαλονίκη"), "Thessaloniki");
  assert.equal(englishPlaceOf("Αθήνα"), "Athens");
  assert.equal(englishPlaceOf("Νέα Σμύρνη"), "Nea Smyrni");
});

test("NC-A: typing a Greek field moves its English twin while the twin still follows; a typed, cleared or loaded twin stays", () => {
  const typed = withTypedText(EMPTY_CLIENT_FORM, "nameEl", "Δρ. Ελένη");
  assert.equal(typed.nameEn, "Dr. Eleni");
  const more = withTypedText(typed, "nameEl", "Δρ. Ελένη Ιωαννίδου");
  assert.equal(more.nameEn, "Dr. Eleni Ioannidou");
  const own = withTypedText(more, "nameEn", "Dr. Helen Ioannidou");
  assert.equal(withTypedText(own, "nameEl", "Δρ. Ελένη Ιωαννίδη").nameEn, "Dr. Helen Ioannidou", "typed English wins");
  const cleared = withTypedText(more, "nameEn", "");
  assert.equal(withTypedText(cleared, "nameEl", "Δρ. Ελένη Ιωαννίδη").nameEn, "", "a cleared English stays empty");
  assert.equal(withTypedText(form({ nameEl: "Δρ. Α", nameEn: "From the file" }), "nameEl", "Δρ. Β").nameEn, "From the file", "a loaded English stays");
  const place = withTypedText(withTypedText(EMPTY_CLIENT_FORM, "city", "Αθήνα"), "area", "Κέντρο");
  assert.deepEqual([place.cityEn, place.areaEn], ["Athens", "Kentro"]);
  assert.equal(withTypedText(place, "street", "Ερμού 1").street, "Ερμού 1");
});

test("NC-A: a form started from a «Πελάτες» record carries the English twins; an old file with Greek only loads with no English invented", () => {
  const started = clientFormFromRecord({ ...INGEST_RECORD, name: "Δρ. Ελένη Ιωαννίδου", city: "Θεσσαλονίκη" });
  assert.deepEqual([started.nameEn, started.cityEn], ["Dr. Eleni Ioannidou", "Thessaloniki"]);
  const file = clientFileFromForm({ ...started, specialtyId: "Urologic" }, SITE) as { doctor: { name: unknown } };
  assert.deepEqual(file.doctor.name, { el: "Δρ. Ελένη Ιωαννίδου", en: "Dr. Eleni Ioannidou" });
  const parsed = parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { name: "Δρ. Ελένη Ιωαννίδου" } });
  assert.ok(parsed.ok);
  const loaded = clientFormFromPreset(parsed.preset);
  assert.deepEqual([loaded.nameEl, loaded.nameEn, loaded.cityEn], ["Δρ. Ελένη Ιωαννίδου", "", ""]);
});
