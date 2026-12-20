/**
 * The document model (RS-QUICKSTART-FILE, plan §4.2): raw entries in, a document of canonical values and the problems
 * out. Every refusal and warning of the model is fed the input that earns it.
 */
import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { QUICKSTART_CATALOGUE } from "./quickstart-catalogue";
import type { CatalogueField, CatalogueRepeat, QuickstartCatalogue } from "./quickstart-types";
import {
  assembleDocument,
  foldWord,
  foreignJsonProblem,
  looksLikeSecret,
  matchChoice,
  normalizeText,
  parseDate,
  parseNumber,
  parseTimeRanges,
} from "./quickstart-model";
import { QUICKSTART_LIMITS, type QuickstartLocation, type QuickstartProblem, type RawEntry, type ReadPurpose, type SiteLocale } from "./quickstart-types";

const at = (row: number): QuickstartLocation => ({ format: "csv", row });

/** Entries from `[key, locale, text, row?]` lines. */
function entries(...lines: [string, SiteLocale | null, string, number?][]): RawEntry[] {
  return lines.map(([key, locale, text, row], index) => ({ key, locale, text, location: at(row ?? index + 2) }));
}

const HEADER: [string, SiteLocale | null, string][] = [["_kind", "el", "restoria-quickstart"], ["_templateVersion", "el", "1"]];

function assemble(lines: [string, SiteLocale | null, string, number?][], purpose: ReadPurpose = "create", language: "el" | "en" = "el") {
  return assembleDocument({ entries: entries(...HEADER, ...lines), photos: [], problems: [] }, QUICKSTART_CATALOGUE, purpose, language);
}

const NAME: [string, SiteLocale | null, string][] = [["doctor.name", "el", "Δρ. Άννα Λάμπρου"], ["doctor.specialty", "el", "Δερματολόγος"]];

const codes = (problems: readonly QuickstartProblem[], severity?: QuickstartProblem["severity"]) =>
  problems.filter((problem) => !severity || problem.severity === severity).map((problem) => `${problem.code}:${problem.key ?? ""}`);

describe("the words of a value", () => {
  it("fold makes Greek words compare without accents, case or the final sigma", () => {
    assert.equal(foldWord("  ΝΑΙ "), foldWord("ναί"));
    assert.equal(foldWord("Δερματολόγος"), foldWord("δερματολογοσ"));
  });

  it("normalizeText trims, makes line ends \\n, and drops non-breaking spaces and zero-width characters", () => {
    assert.equal(normalizeText("  a\u00a0b\r\nc\rd\u200be  "), "a b\nc\nd" + "e");
  });

  it("normalizeText turns a vertical tab and a form feed into a line break and drops every other control character but tab and newline", () => {
    assert.equal(normalizeText("a\u000bb\u000cc"), "a\nb\nc");
    assert.equal(normalizeText("x\u0000y\u0001z\u0007w\u007fv\u0085u"), "xyzwvu");
    assert.equal(normalizeText("a\tb\nc"), "a\tb\nc");
  });

  it("dates read as ISO from day-first forms and refuse impossible days", () => {
    assert.equal(parseDate("2026-03-15"), "2026-03-15");
    assert.equal(parseDate("5/3/2026"), "2026-03-05");
    assert.equal(parseDate("05.03.2026"), "2026-03-05");
    assert.equal(parseDate("31-12-2026"), "2026-12-31");
    assert.equal(parseDate("2026-02-30"), null);
    assert.equal(parseDate("yesterday"), null);
  });

  it("numbers read with a dot or a decimal comma and nothing else", () => {
    assert.equal(parseNumber("4,8"), "4.8");
    assert.equal(parseNumber("4.80"), "4.8");
    assert.equal(parseNumber("-33"), "-33");
    assert.equal(parseNumber("1,000.5"), null);
    assert.equal(parseNumber("12abc"), null);
  });

  it("opening hours read as ranges in order, with closed in either language", () => {
    assert.equal(parseTimeRanges("9-14, 17:30-20"), "09:00-14:00, 17:30-20:00");
    assert.equal(parseTimeRanges("09:00 – 14:00 και 17:00 έως 20:00"), "09:00-14:00, 17:00-20:00");
    assert.equal(parseTimeRanges("Κλειστό"), "closed");
    assert.equal(parseTimeRanges("closed"), "closed");
    assert.equal(parseTimeRanges("14:00-09:00"), null);
    assert.equal(parseTimeRanges("09:00-14:00, 13:00-15:00"), null);
    assert.equal(parseTimeRanges("09:70-14:00"), null);
    assert.equal(parseTimeRanges("lunchtime"), null);
  });

  it("a choice is found by value, either language, an alias, ignoring case and accents", () => {
    const choices = QUICKSTART_CATALOGUE.fields.get("doctor.specialty")!.choices!;
    assert.equal(matchChoice(choices, "Dermatology")?.value, "Dermatology");
    assert.equal(matchChoice(choices, "ΔΕΡΜΑΤΟΛΟΓΟΣ")?.value, "Dermatology");
    assert.equal(matchChoice(choices, "dermatologist")?.value, "Dermatology");
    assert.equal(matchChoice(choices, "Γενική Ιατρός")?.value, "PrimaryCare");
    assert.equal(matchChoice(choices, "Άλλη")?.value, "other");
    assert.equal(matchChoice(choices, "Αστρονόμος"), undefined);
  });

  it("secrets are recognised by a password label, a key prefix or a long mixed token, not by an e-mail or a note", () => {
    assert.ok(looksLikeSecret("κωδικός: hunter2"));
    assert.ok(looksLikeSecret("password=Sup3rSecret"));
    assert.ok(looksLikeSecret("sk_live_abcdefghijklmnop"));
    assert.ok(looksLikeSecret("Zx81Kq92Lm03Np74Rs65Tu56Vw"));
    assert.ok(!looksLikeSecret("info@iatreio.gr"));
    assert.ok(!looksLikeSecret("κινητό ιατρού· χαρτί στο ιατρείο"));
    assert.ok(!looksLikeSecret("papaki.gr · info@iatreio.gr"));
  });
});

describe("assembleDocument: values", () => {
  it("builds canonical values: choices as ids, yes/no as true/false, translated fields as pairs", () => {
    const { document, problems } = assemble([
      ...NAME,
      ["doctor.name", "en", "Dr. Anna Lambrou"],
      ["contact.whatsapp", "el", "ΝΑΙ"],
      ["contact.viber", "el", "no"],
      ["hours.sunday", "el", "Closed"],
      ["reviews.average", "el", "4,5"],
    ]);
    assert.deepEqual(codes(problems, "refusal"), []);
    assert.deepEqual(document.values.get("doctor.name"), { el: "Δρ. Άννα Λάμπρου", en: "Dr. Anna Lambrou" });
    assert.equal(document.values.get("doctor.specialty"), "Dermatology");
    assert.equal(document.values.get("contact.whatsapp"), "true");
    assert.equal(document.values.get("contact.viber"), "false");
    assert.equal(document.values.get("hours.sunday"), "closed");
    assert.equal(document.values.get("reviews.average"), "4.5");
  });

  it("both label languages read the same document", () => {
    const greek = assemble([["doctor.name", "el", "A"], ["doctor.specialty", "el", "Δερματολόγος"], ["contact.whatsapp", "el", "Ναι"]]);
    const english = assemble([["doctor.name", "el", "A"], ["doctor.specialty", "el", "Dermatologist"], ["contact.whatsapp", "el", "Yes"]], "create", "en");
    assert.deepEqual([...greek.document.values], [...english.document.values]);
  });

  it("emptied (present with nothing) is kept, absent is not in the document", () => {
    const { document } = assemble([...NAME, ["contact.phone", "el", ""], ["doctor.title", "el", ""], ["doctor.title", "en", ""]]);
    assert.equal(document.values.get("contact.phone"), "");
    assert.deepEqual(document.values.get("doctor.title"), { el: "", en: "" });
    assert.ok(!document.values.has("contact.email"));
  });

  it("lists keep one item per line, photos keep only the file name, text fields lose line breaks", () => {
    const { document } = assemble([
      ...NAME,
      ["doctor.languages", "el", " Ελληνικά \n\n Αγγλικά\r\n"],
      ["doctor.portrait", "el", "C:\\Users\\Ann\\Pictures\\me.jpg"],
      ["practice.brandLine", "el", "Μία\nγραμμή"],
    ]);
    assert.equal(document.values.get("doctor.languages"), "Ελληνικά\nΑγγλικά");
    assert.equal(document.values.get("doctor.portrait"), "me.jpg");
    assert.deepEqual(document.values.get("practice.brandLine"), { el: "Μία γραμμή", en: "" });
  });

  it("a translated field read without a language column counts as Greek", () => {
    const { document } = assemble([...NAME, ["practice.name", null, "Ιατρείο"]]);
    assert.deepEqual(document.values.get("practice.name"), { el: "Ιατρείο", en: "" });
  });

  it("an English value on a field with no translation is ignored with a warning", () => {
    const { document, problems } = assemble([...NAME, ["contact.phone", "el", "210 555 0199"], ["contact.phone", "en", "210 555 0198"]]);
    assert.equal(document.values.get("contact.phone"), "210 555 0199");
    assert.ok(codes(problems, "warning").includes("invalid_value:contact.phone"));
  });

  it("the design choices of the file are the header's design", () => {
    const { document } = assemble([...NAME, ["design.style", "el", "Θαλασσί"], ["design.home", "el", "Split"], ["design.seed", "el", "77"]]);
    assert.deepEqual(document.header.design, { style: "sea", home: "split", seed: 77 });
  });
});

describe("assembleDocument: required details", () => {
  it("create refuses a missing name and specialty, with the row of an empty one", () => {
    const { problems } = assemble([["doctor.name", "el", "", 6], ["doctor.name", "en", "Dr X", 6], ["contact.phone", "el", "210 555 0100"]]);
    const missing = problems.filter((problem) => problem.code === "required_missing");
    assert.deepEqual(missing.map((problem) => problem.key), ["doctor.name", "doctor.specialty"]);
    assert.equal(missing[0].location?.row, 6);
    assert.equal(missing[0].where, "Γραμμή 6");
    assert.equal(missing[0].severity, "refusal");
    assert.equal(missing[0].message, "Λείπει υποχρεωτικό στοιχείο: Ονοματεπώνυμο ιατρού.");
  });

  it("the other specialty is required when the specialty is «other»", () => {
    const refused = assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Άλλη"]]);
    assert.ok(codes(refused.problems).includes("required_missing:doctor.specialtyOther"));
    const given = assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Άλλη"], ["doctor.specialtyOther", "el", "Βελονισμός"]]);
    assert.deepEqual(codes(given.problems, "refusal"), []);
  });

  it("an update does not need the name and specialty; a conversion lists them as missing", () => {
    assert.deepEqual(codes(assemble([["contact.phone", "el", "210 555 0100"]], "update").problems, "refusal"), []);
    assert.deepEqual(codes(assemble([["contact.phone", "el", "210 555 0100"]], "convert").problems, "refusal"), ["required_missing:doctor.name", "required_missing:doctor.specialty"]);
  });

  it("an item that names something needs its required detail: a service its name, a gallery item its photo; the item is warned and dropped whole", () => {
    const { problems, document } = assemble([...NAME, ["services.2.description", "el", "Κάτι"], ["services.2.duration", "el", "20 λεπτά"], ["services.1.name", "el", "Εξέταση"], ["gallery.3.caption", "el", "Λεζάντα", 40]]);
    const missing = problems.filter((problem) => problem.code === "required_missing");
    assert.deepEqual(missing.map((problem) => problem.key).sort(), ["gallery.3.photo", "services.2.name"]);
    assert.ok(missing.every((problem) => problem.severity === "warning"), "never a refusal: the import goes on without the item");
    assert.deepEqual(codes(problems, "refusal"), []);
    assert.equal(missing.find((problem) => problem.key === "gallery.3.photo")?.location?.row, 40);
    assert.ok([...document.values.keys()].every((key) => !key.startsWith("services.2.") && !key.startsWith("gallery.3.")), "the whole item is left out");
    assert.ok(document.values.has("services.1.name"));
  });

  it("a conversion warns the same but keeps the item as written", () => {
    const { problems, document } = assemble([...NAME, ["services.2.description", "el", "Κάτι"]], "convert");
    assert.deepEqual(codes(problems, "warning"), ["required_missing:services.2.name"]);
    assert.ok(document.values.has("services.2.description"));
  });

  it("an update refuses a name or a specialty that is present but empty, and still accepts them absent", () => {
    const emptyName = assemble([["doctor.name", "el", ""], ["doctor.name", "en", "Dr X"]], "update");
    assert.deepEqual(codes(emptyName.problems, "refusal"), ["required_missing:doctor.name"]);
    const emptySpecialty = assemble([["doctor.specialty", "el", ""]], "update");
    assert.deepEqual(codes(emptySpecialty.problems, "refusal"), ["required_missing:doctor.specialty"]);
    assert.deepEqual(codes(assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Δερματολόγος"]], "update").problems), []);
    assert.deepEqual(codes(assemble([["contact.phone", "el", ""]], "update").problems), []);
  });

  it("an item left entirely empty is fine", () => {
    const { problems } = assemble([...NAME, ["services.2.name", "el", ""], ["services.2.description", "el", ""]]);
    assert.deepEqual(codes(problems, "refusal"), []);
  });

  it("the coordinates come in pairs", () => {
    const { problems } = assemble([...NAME, ["contact.lat", "el", "40.5"]]);
    // The problem is put on the value that was given: it has a place in the file, the missing one has none. It is a
    // warning: the import goes on without the half pair.
    assert.deepEqual(codes(problems), ["invalid_value:contact.lat"]);
    assert.equal(problems[0].severity, "warning");
    const lone = assemble([...NAME, ["contact.lat", "el", "40.5"]]);
    assert.ok(!lone.document.values.has("contact.lat") && !lone.document.values.has("contact.lng"));
    assert.ok(assemble([...NAME, ["contact.lat", "el", "40.5"]], "convert").document.values.has("contact.lat"), "a conversion keeps it");
    assert.deepEqual(codes(assemble([...NAME, ["contact.lat", "el", "40.5"], ["contact.lng", "el", "22.9"]]).problems), []);
  });
});

describe("assembleDocument: refusals and warnings", () => {
  it("an unknown choice is refused with the value quoted", () => {
    const { problems } = assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Αστρονόμος"]]);
    const problem = problems.find((candidate) => candidate.code === "invalid_choice");
    assert.equal(problem?.message, "Η τιμή δεν είναι μία από τις επιλογές: Αστρονόμος.");
  });

  const BAD_OPTIONAL: [string, string][] = [
    ["contact.email", "not an email"], ["contact.phone", "12"], ["contact.mobile", "6900 000 000"], ["links.facebook", "facebook.com/x"],
    ["reviews.average", "9"], ["reviews.count", "1.5"], ["reviews.asOf", "31/02/2026"], ["hours.monday", "soon"], ["contact.whatsapp", "maybe"],
    ["services.1.slug", "Not A Slug"], ["booking.calcomUser", "Has Space"], ["legal.vatNumber", "12345"], ["announcement.tone", "loud"],
    ["handover.domain", "https://iatreio.gr/"], ["handover.cloudflareAccountId", "abc123"],
  ];

  it("an invalid optional value (e-mail, phone, link, number, date, hours, yes/no, choice, domain, account id, the placeholder mobile) is a warning and the key stays out", () => {
    const { problems, document } = assemble([...NAME, ...BAD_OPTIONAL.map(([key, text]): [string, SiteLocale, string] => [key, "el", text]), ["services.1.name", "el", "X"]]);
    assert.deepEqual(codes(problems, "refusal"), [], "an optional field never blocks the import");
    const warned = codes(problems, "warning");
    for (const [key] of BAD_OPTIONAL) {
      assert.ok(warned.some((code) => code === `invalid_value:${key}` || code === `invalid_choice:${key}`), `${key} warned (got ${warned.join(", ")})`);
      assert.ok(!document.values.has(key), `${key} left out`);
    }
    assert.ok(document.values.has("services.1.name") && document.values.has("doctor.name"));
  });

  it("a conversion keeps an invalid optional value as written, with the same warning", () => {
    const { problems, document } = assemble([...NAME, ...BAD_OPTIONAL.map(([key, text]): [string, SiteLocale, string] => [key, "el", text])], "convert");
    assert.deepEqual(codes(problems, "refusal").filter((code) => !code.startsWith("required_missing")), []);
    for (const [key, text] of BAD_OPTIONAL) assert.equal(document.values.get(key), text, key);
  });

  it("a good domain and Cloudflare account id are read (the account id in any case)", () => {
    const { problems, document } = assemble([...NAME, ["handover.domain", "el", "iatreio-mavridi.gr"], ["handover.cloudflareAccountId", "el", "0123456789ABCDEF0123456789abcdef"]]);
    assert.deepEqual(codes(problems), []);
    assert.equal(document.values.get("handover.domain"), "iatreio-mavridi.gr");
    assert.equal(document.values.get("handover.cloudflareAccountId"), "0123456789ABCDEF0123456789abcdef");
  });

  it("a refusal stays for a bad specialty and for a value that is longer than the value cap, a secret is refused anywhere", () => {
    const specialty = assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Αστρονόμος"]]);
    assert.deepEqual(codes(specialty.problems, "refusal").filter((code) => code.startsWith("invalid_choice")), ["invalid_choice:doctor.specialty"]);
    const other = assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Άλλη"], ["doctor.specialtyOther", "el", "x".repeat(300)]]);
    assert.ok(codes(other.problems, "refusal").includes("required_missing:doctor.specialtyOther"), "an other-specialty that cannot be used leaves the specialty without its detail");
  });

  it("a VAT number with a wrong check digit and a postcode that is not Greek are warnings, a good VAT number is clean", () => {
    const warned = assemble([...NAME, ["legal.vatNumber", "el", "123456789"], ["contact.zip", "el", "1234"]]);
    assert.deepEqual(codes(warned.problems, "refusal"), []);
    assert.deepEqual(codes(warned.problems, "warning").sort(), ["invalid_value:contact.zip", "invalid_value:legal.vatNumber"]);
    assert.deepEqual(codes(assemble([...NAME, ["legal.vatNumber", "el", "123456783"], ["contact.zip", "el", "546 21"]]).problems), []);
  });

  it("text over the field's own length is a warning and the key stays out; text over the global cap is refused", () => {
    const long = assemble([...NAME, ["doctor.title", "el", "x".repeat(161)]]);
    assert.deepEqual(codes(long.problems), ["too_long:doctor.title"]);
    assert.equal(long.problems[0].severity, "warning");
    assert.ok(!long.document.values.has("doctor.title"));
    assert.ok(assemble([...NAME, ["doctor.title", "el", "x".repeat(161)]], "convert").document.values.has("doctor.title"), "a conversion keeps it");
    const huge = assemble([...NAME, ["doctor.bio", "el", "y".repeat(QUICKSTART_LIMITS.maxValueLength + 1)]]);
    assert.ok(codes(huge.problems, "refusal").includes("too_long:doctor.bio"));
  });

  it("an example left unchanged is treated as empty with a warning", () => {
    const { document, problems } = assemble([...NAME, ["doctor.title", "el", "Διευθύντρια Δερματολογικής Κλινικής"], ["doctor.title", "en", "Head of the Dermatology Clinic"]]);
    assert.deepEqual(document.values.get("doctor.title"), { el: "", en: "" });
    assert.deepEqual(codes(problems, "warning"), ["example_left:doctor.title", "example_left:doctor.title"]);
  });

  it("only a placeholder's example is dropped: a city, a postcode, an association and a duration that equal their example survive", () => {
    const survivors: [string, SiteLocale, string][] = [];
    for (const key of ["contact.city", "contact.zip", "doctor.association", "services.1.duration"]) {
      const example = QUICKSTART_CATALOGUE.fields.get(key.replace(/\.1\./, ".*."))?.example;
      assert.ok(example, `${key} has an example`);
      survivors.push([key, "el", example.el]);
    }
    const { document, problems } = assemble([...NAME, ["services.1.name", "el", "X"], ...survivors]);
    assert.deepEqual(codes(problems).filter((code) => code.startsWith("example_left")), []);
    for (const [key, , text] of survivors) {
      const value = document.values.get(key);
      assert.equal(typeof value === "string" ? value : value?.el, text, key);
    }
    for (const [city, zip, association, duration] of [["Αθήνα", "105 63", "Ιατρικός Σύλλογος Αθηνών", "20 λεπτά"]]) {
      const named = assemble([...NAME, ["services.1.name", "el", "X"], ["contact.city", "el", city], ["contact.zip", "el", zip], ["doctor.association", "el", association], ["services.1.duration", "el", duration]]);
      assert.deepEqual(codes(named.problems), [], "the examples of the template are valid values");
      assert.equal(named.document.values.get("contact.zip"), zip);
    }
  });

  it("every placeholder of the placeholder set is dropped when left as the example", () => {
    for (const key of ["doctor.name", "doctor.title", "practice.name", "contact.phone", "contact.mobile", "contact.email", "contact.street"]) {
      const example = QUICKSTART_CATALOGUE.fields.get(key)?.example;
      assert.ok(example, `${key} has an example`);
      const lines: [string, SiteLocale, string][] = [["doctor.specialty", "el", "Δερματολόγος"], ["doctor.name", "el", key === "doctor.name" ? example.el : "Α"]];
      if (key !== "doctor.name") lines.push([key, "el", example.el]);
      const { problems } = assemble(lines);
      assert.ok(codes(problems, "warning").includes(`example_left:${key}`), key);
    }
  });

  it("an unknown key is a warning and is dropped, a key that breaks the syntax too", () => {
    const { document, problems } = assemble([...NAME, ["doctor.shoeSize", "el", "42"], ["Not A Key", "el", "x"], ["services.0.name", "el", "x"]]);
    assert.deepEqual(codes(problems, "warning"), ["unknown_key:doctor.shoeSize", "unknown_key:Not A Key", "unknown_key:services.0.name"]);
    assert.ok(![...document.values.keys()].some((key) => key.includes("shoeSize")));
  });

  it("an unknown key is listed once, at its row without a column, even when two language columns hold it", () => {
    const place = (column: string): QuickstartLocation => ({ format: "xlsx", sheet: "Sheet1", row: 2, column });
    const lines = [
      { key: "Name", locale: "el" as const, text: "Anna", location: place("C") },
      { key: "Name", locale: "en" as const, text: "Anna", location: place("D") },
    ];
    const { problems } = assembleDocument({ entries: [...entries(...HEADER), ...lines], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    const unknown = problems.filter((problem) => problem.code === "unknown_key");
    assert.equal(unknown.length, 1);
    assert.equal(unknown[0].location?.column, undefined);
    assert.equal(unknown[0].location?.row, 2);
  });

  it("the same key and language twice is refused naming both places", () => {
    const { problems } = assemble([...NAME, ["contact.phone", "el", "210 555 0100", 11], ["contact.phone", "el", "210 555 0199", 29]]);
    const duplicate = problems.find((problem) => problem.code === "duplicate_key");
    assert.equal(duplicate?.severity, "refusal");
    assert.match(duplicate?.message ?? "", /Γραμμή 11/);
    assert.match(duplicate?.message ?? "", /Γραμμή 29/);
    assert.equal(duplicate?.location?.row, 29);
  });

  it("a key without a language and the same key in Greek are one place, so a duplicate; Greek and English are two", () => {
    const same = assemble([...NAME, ["practice.name", null, "Α", 11], ["practice.name", "el", "Β", 12]]);
    assert.deepEqual(codes(same.problems, "refusal"), ["duplicate_key:practice.name"]);
    const twoLanguages = assemble([...NAME, ["practice.name", "el", "Α"], ["practice.name", "en", "B"]]);
    assert.deepEqual(codes(twoLanguages.problems), []);
    const nullTwice = assemble([...NAME, ["contact.phone", null, "210 555 0100"], ["contact.phone", null, "210 555 0199"]]);
    assert.deepEqual(codes(nullTwice.problems, "refusal"), ["duplicate_key:contact.phone"]);
  });

  it("an item number above its repeat's maximum is an unknown-key warning and is dropped (services 60, questions 20)", () => {
    const { document, problems } = assemble([
      ...NAME, ["services.60.name", "el", "Τελευταία"], ["services.61.name", "el", "Πάνω από το όριο"],
      ["services.1.name", "el", "Α"], ["services.1.faq.20.question", "el", "Ε"], ["services.1.faq.21.question", "el", "Ε"], ["services.999.faq.1.question", "el", "Ε"],
    ]);
    assert.deepEqual(codes(problems, "warning").sort(), ["unknown_key:services.1.faq.21.question", "unknown_key:services.61.name", "unknown_key:services.999.faq.1.question"]);
    assert.ok(document.values.has("services.60.name") && document.values.has("services.1.faq.20.question"));
    assert.ok(!document.values.has("services.61.name"));
  });

  it("300 000 unknown keys are never a throw: 20 are listed, one summary says the rest", () => {
    const junk: RawEntry[] = Array.from({ length: 300_000 }, (_value, index) => ({ key: `junk${index}`, locale: null, text: "x", location: at(index + 10) }));
    const { problems, document } = assembleDocument({ entries: [...entries(...HEADER, ...NAME), ...junk], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    const unknown = problems.filter((problem) => problem.code === "unknown_key");
    assert.equal(unknown.length, 21);
    assert.match(unknown[20].message, /299980/);
    assert.equal(document.values.size, 2);
    const labelled: RawEntry[] = Array.from({ length: 300_000 }, (_value, index) => ({ key: "", locale: "el", text: "x", label: `No such label ${index}`, location: { format: "docx", row: index + 1 } }));
    const byLabel = assembleDocument({ entries: [...entries(...HEADER, ...NAME), ...labelled], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.equal(byLabel.problems.filter((problem) => problem.code === "label_match").length, 21);
  });

  it("a password in the accounts, a key that names a secret and a token-like value are all refused as secret-like", () => {
    const { problems, document } = assemble([
      ...NAME,
      ["handover.accounts.google.login", "el", "κωδικός: hunter2"],
      ["handover.accounts.brevo.recovery", "el", "Zx81Kq92Lm03Np74Rs65Tu56Vw"],
      ["handover.password", "el", "abc"],
      ["handover.cloudflareApiToken", "el", "abc"],
    ]);
    const secret = codes(problems, "refusal").filter((code) => code.startsWith("secret_like"));
    assert.deepEqual(secret.sort(), ["secret_like:handover.accounts.brevo.recovery", "secret_like:handover.accounts.google.login", "secret_like:handover.cloudflareApiToken", "secret_like:handover.password"]);
    assert.ok(!document.values.has("handover.password"));
  });

  it("an ordinary login and recovery note are accepted", () => {
    const { problems } = assemble([...NAME, ["handover.accounts.google.login", "el", "info@iatreio.gr"], ["handover.accounts.google.recovery", "el", "κινητό ιατρού· χαρτί στο ιατρείο"]]);
    assert.deepEqual(codes(problems), []);
  });

  it("a service name too long is a warning and drops that service, not a refusal (review of Stream A, R1)", () => {
    const long = "Α".repeat(130);
    const { document, problems } = assemble([...NAME, ["services.1.name", "el", long], ["services.2.name", "el", "Ακμή"]]);
    assert.deepEqual(codes(problems, "refusal"), []);
    assert.ok(codes(problems, "warning").includes("too_long:services.1.name"));
    assert.equal(document.values.has("services.1.name"), false);
    assert.deepEqual(document.values.get("services.2.name"), { el: "Ακμή", en: "" });
  });

  it("a problem in one language costs only that language on a new site, and the whole key on an update (review of Stream A, R2)", () => {
    const lines: [string, SiteLocale | null, string][] = [...NAME, ["doctor.title", "el", "Διευθυντής"], ["doctor.title", "en", "A".repeat(170)]];
    const created = assemble(lines);
    assert.deepEqual(codes(created.problems, "refusal"), []);
    assert.deepEqual(created.document.values.get("doctor.title"), { el: "Διευθυντής", en: "" });
    const updated = assemble(lines, "update");
    assert.equal(updated.document.values.has("doctor.title"), false);
    const converted = assemble(lines, "convert");
    assert.deepEqual(converted.document.values.get("doctor.title"), { el: "Διευθυντής", en: "A".repeat(170) });
  });

  it("more photo names than the cap is refused", () => {
    const photos = Array.from({ length: QUICKSTART_LIMITS.maxPhotos }, (_value, index): [string, SiteLocale, string] => [`gallery.${index + 1}.photo`, "el", `p${index}.jpg`]);
    const { problems } = assemble([...NAME, ...photos, ["doctor.portrait", "el", "me.jpg"]]);
    assert.ok(codes(problems, "refusal").includes("too_many_photos:"));
  });
});

describe("assembleDocument: the header", () => {
  it("a file of another kind is refused", () => {
    const { problems } = assembleDocument({ entries: entries(["_kind", "el", "something-else"], ...NAME), photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.ok(codes(problems, "refusal").includes("wrong_kind:_kind"));
  });

  it("a newer template is refused, an older or equal one is read", () => {
    const newer = assembleDocument({ entries: entries(["_kind", "el", "restoria-quickstart"], ["_templateVersion", "el", "2"], ...NAME), photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.ok(codes(newer.problems, "refusal").includes("newer_template:_templateVersion"));
    assert.deepEqual(codes(assemble(NAME).problems), []);
  });

  it("a file without a header is accepted with a warning", () => {
    const { problems, document } = assembleDocument({ entries: entries(...NAME), photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(codes(problems), ["no_header:"]);
    assert.deepEqual(document.header.locales, ["el", "en"]);
  });

  it("the labels language and the locales come from the header", () => {
    const { document } = assembleDocument({ entries: entries(...HEADER, ["_labels", "el", "EN"], ["_locales", "el", "el"]), photos: [], problems: [] }, QUICKSTART_CATALOGUE, "update", "el");
    assert.equal(document.header.labels, "en");
    assert.deepEqual(document.header.locales, ["el"]);
  });

  it("the English column of a header row does not count as a second header", () => {
    const { problems } = assembleDocument({ entries: entries(["_kind", "el", "restoria-quickstart"], ["_kind", "en", ""], ...NAME), photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(codes(problems), []);
  });
});

describe("assembleDocument: problems and the language", () => {
  it("the problems of the codec are carried along", () => {
    const carried: QuickstartProblem = { code: "encoding_guessed", severity: "warning", message: "x" };
    const { problems } = assembleDocument({ entries: entries(...HEADER, ...NAME), photos: [], problems: [carried] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(problems, [carried]);
  });

  it("messages come in the editor's language, with the place in that language too", () => {
    const { problems } = assemble([["doctor.name", "el", "", 6]], "create", "en");
    const missing = problems.find((problem) => problem.code === "required_missing");
    assert.equal(missing?.message, "A required detail is missing: Doctor's full name.");
    assert.equal(missing?.where, "Row 6");
  });

  it("a place names the sheet, the page and the section when it has them", () => {
    const location: QuickstartLocation = { format: "xlsx", sheet: "Υπηρεσίες", row: 4 };
    const { problems } = assembleDocument({ entries: [{ key: "services.1.slug", locale: "el", text: "Bad Slug", location }], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "update", "el");
    assert.equal(problems.find((problem) => problem.code === "invalid_value")?.where, "Φύλλο «Υπηρεσίες», γραμμή 4");
    const pdf = assembleDocument({ entries: [{ key: "services.1.slug", locale: "el", text: "Bad Slug", location: { format: "pdf", page: 3 } }], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "update", "en");
    assert.equal(pdf.problems.find((problem) => problem.code === "invalid_value")?.where, "Page 3");
  });

  it("a problem quotes at most 80 characters of a value", () => {
    const { problems } = assemble([["doctor.name", "el", "Α"], ["doctor.specialty", "el", "Ζ".repeat(300)]]);
    const message = problems.find((problem) => problem.code === "invalid_choice")?.message ?? "";
    assert.ok(message.length < 140, message.length.toString());
  });
});

describe("office rows (Stream B's contract)", () => {
  it("a header key with no locale and an empty English entry of a single-value field are read cleanly", () => {
    const { document, problems } = assembleDocument(
      { entries: entries(["_kind", null, "restoria-quickstart"], ["_templateVersion", null, "1"], ["doctor.name", "el", "Α"], ["doctor.name", "en", ""], ["doctor.specialty", "el", "Δερματολόγος"], ["doctor.specialty", "en", ""]), photos: [], problems: [] },
      QUICKSTART_CATALOGUE, "create", "el",
    );
    assert.deepEqual(codes(problems), []);
    assert.equal(document.values.get("doctor.specialty"), "Dermatology");
  });

  const labelled = (label: string, text: string, locale: SiteLocale = "el"): RawEntry => ({ key: "", locale, text, label, location: { format: "docx", row: 9 } });

  it("a row with no key is resolved by its label in either language", () => {
    const { document, problems } = assembleDocument({ entries: [...entries(...HEADER), labelled("Ονοματεπώνυμο ιατρού", "Άννα"), labelled("Doctor's full name", "Anna", "en"), labelled("Ειδικότητα", "Δερματολόγος"), labelled("Phone", "210 555 0199")], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(document.values.get("doctor.name"), { el: "Άννα", en: "Anna" });
    assert.equal(document.values.get("doctor.specialty"), "Dermatology");
    assert.equal(document.values.get("contact.phone"), "210 555 0199", "«Phone» is a Greek-less English label");
    assert.deepEqual(codes(problems), []);
  });

  it("an earlier English label of a field still finds the field, as the corrected one does", () => {
    for (const label of ["VAT number", "Tax ID"]) {
      const { document, problems } = assembleDocument({ entries: [...entries(...HEADER, ...NAME), labelled(label, "094019245")], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
      assert.equal(document.values.get("legal.vatNumber"), "094019245", label);
      assert.deepEqual(codes(problems.filter((problem) => problem.code === "label_match")), [], label);
    }
  });

  it("the earlier English name of a look choice is still read", () => {
    const choices = QUICKSTART_CATALOGUE.fields.get("design.sectionBackground")?.choices ?? [];
    const found = (word: string) => choices.find((choice) => [choice.label.el, choice.label.en, ...(choice.aliases ?? [])].includes(word))?.value;
    assert.equal(found("Alternating colors"), "alternate");
    assert.equal(found("Alternating colours"), "alternate");
  });

  it("an unknown label is dropped with a label_match warning, once per row, and an empty one is dropped quietly", () => {
    const { document, problems } = assembleDocument({ entries: [...entries(...HEADER, ...NAME), labelled("Κάτι άγνωστο", "x"), labelled("Κάτι άγνωστο", "y", "en"), labelled("Κάτι άλλο", "")], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(codes(problems), ["label_match:"]);
    assert.equal(problems[0].where, "Γραμμή 9");
    assert.equal(document.values.size, 2);
  });

  it("a label that is not unique is not guessed; the label of a repeated item's field is never matched", () => {
    const { problems } = assembleDocument({ entries: [...entries(...HEADER, ...NAME), labelled("Όνομα υπηρεσίας", "x")], photos: [], problems: [] }, QUICKSTART_CATALOGUE, "create", "el");
    assert.deepEqual(codes(problems), ["label_match:"]);
  });

  describe("a repeated field found by its place is dropped when the place fits two things", () => {
    const pair = (el: string, en = el) => ({ el, en });
    const field = (key: string, label: string) => ({ key, group: "services", label: pair(label), type: "text", translatable: true, required: false }) as CatalogueField;
    const repeat = (key: string, label: string, itemLabel: string, fields: string[]): CatalogueRepeat => ({ key, label: pair(label), itemLabel: pair(itemLabel), max: 5, fields });
    const catalogueOf = (repeats: CatalogueRepeat[], fields: CatalogueField[]): QuickstartCatalogue => ({
      version: 1,
      groups: [{ id: "services", label: pair("Υπηρεσίες"), fields: [], repeats }],
      fields: new Map(fields.map((entry) => [entry.key, entry])),
    });
    const placed = (heading: string, label: string): RawEntry => ({ key: "", locale: "el", text: "x", label, location: { format: "docx", row: 9, heading } });
    const read = (catalogue: QuickstartCatalogue, entry: RawEntry) =>
      assembleDocument({ entries: [...entries(...HEADER), entry], photos: [], problems: [] }, catalogue, "create", "el");
    const assertDropped = ({ document, problems }: ReturnType<typeof read>) => {
      // The made-up catalogue has no required fields of its own; only the label_match warning matters here.
      assert.deepEqual(codes(problems.filter((problem) => problem.code === "label_match")), ["label_match:"]);
      assert.deepEqual([...document.values.keys()], []);
    };

    it("two top-level repeats that share an item word: the item heading names no single repeat", () => {
      const catalogue = catalogueOf(
        [repeat("faqA", "Συχνές A", "Ερώτηση", ["faqA.*.answer"]), repeat("faqB", "Συχνές B", "Ερώτηση", ["faqB.*.answer"])],
        [field("faqA.*.answer", "Απάντηση"), field("faqB.*.answer", "Απάντηση")],
      );
      assertDropped(read(catalogue, placed("Ερώτηση 1", "Απάντηση")));
    });

    it("one repeat with two fields of the same label: the label names no single field", () => {
      const catalogue = catalogueOf(
        [repeat("services", "Υπηρεσίες", "Υπηρεσία", ["services.*.name", "services.*.title"])],
        [field("services.*.name", "Τίτλος"), field("services.*.title", "Τίτλος")],
      );
      assertDropped(read(catalogue, placed("Υπηρεσία 1", "Τίτλος")));
    });

    it("two single-field repeats with the same heading and item word: the numbered label names no single repeat", () => {
      const catalogue = catalogueOf(
        [repeat("tagsA", "Ειδικεύσεις", "Ειδίκευση", ["tagsA.*"]), repeat("tagsB", "Ειδικεύσεις", "Ειδίκευση", ["tagsB.*"])],
        [field("tagsA.*", "Ειδίκευση"), field("tagsB.*", "Ειδίκευση")],
      );
      assertDropped(read(catalogue, placed("Ειδικεύσεις", "Ειδίκευση 3")));
    });
  });
});

describe("a foreign JSON", () => {
  it("a client preset and an intake payload are refused with a pointer to the right flow", () => {
    const location = { format: "json" as const };
    const preset = foreignJsonProblem({ presetVersion: 1, vertical: "doctor" }, "el", location);
    assert.equal(preset?.code, "client_file_json");
    assert.match(preset?.message ?? "", /«Από αρχείο…»/);
    const intake = foreignJsonProblem({ vertical: "doctor", seed: {}, submittedAt: "2026-01-01" }, "en", location);
    assert.equal(intake?.code, "intake_json");
    assert.match(intake?.message ?? "", /From a file/);
    assert.equal(foreignJsonProblem({ kind: "restoria-quickstart", values: {} }, "el", location), null);
    assert.equal(foreignJsonProblem([1, 2], "el", location), null);
  });
});
