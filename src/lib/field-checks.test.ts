import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { fieldProblem, normaliseOnBlur, refusalReason } from "@/lib/field-checks";
import { safeHref } from "@/lib/safe-urls";
import { parseContent } from "@/lib/schema";

/**
 * Audit 37 B-3/B-8: the line under a field whose value will not work. Every schema check is run against the real
 * schema — the value is put into the fictional doctor document and parsed — so the editor never warns about a
 * value Save accepts, nor stays silent about one it refuses.
 */

const DOCTOR = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));

/** Whether the schema accepts the document with `place` applied to a copy of it. */
function schemaAccepts(place: (doc: Record<string, any>) => void): boolean {
  const doc = structuredClone(DOCTOR);
  place(doc);
  try {
    parseContent(doc);
    return true;
  } catch {
    return false;
  }
}

/** Whether the schema accepts the doctor document with `identity.legal` set to `legal`. */
function schemaAcceptsLegal(legal: Record<string, unknown>): boolean {
  return schemaAccepts((doc) => (doc.identity.legal = legal));
}

const CASES: { path: string; place: (doc: Record<string, any>, value: string) => void; values: string[] }[] = [
  {
    path: "contact.email",
    place: (doc, value) => (doc.contact.email = value),
    values: ["", " ", "info@iatreio.gr", " info@iatreio.gr ", "info@iatreio", "info iatreio.gr", "info@", "@iatreio.gr", "a@b.c"],
  },
  {
    path: "contact.phone",
    place: (doc, value) => (doc.contact.phone = value),
    values: ["", "210 1234567", "+30 210 1234567", "(210) 123-4567", "1234", "21Ο 1234567", "phone", "+30 69x"],
  },
  {
    path: "contact.socials.facebook",
    place: (doc, value) => (doc.contact.socials.facebook = value),
    values: [
      "https://www.facebook.com/dr",
      "http://facebook.com/dr",
      " https://www.facebook.com/dr ",
      "HTTPS://WWW.FACEBOOK.COM/DR",
      "www.facebook.com/dr",
      "facebook.com",
      "https:/www.facebook.com",
      "https:www.facebook.com",
      "https://",
      "javascript:alert(1)",
      "ftp://files.example.gr",
      "",
    ],
  },
  {
    path: "presence.google",
    place: (doc, value) => (doc.presence.google = value),
    values: ["https://g.page/iatreio", "g.page/iatreio", "mailto:a@b.gr", "https://maps.app.goo.gl/x y"],
  },
  {
    // Audit 38 SITE-03 / SECTA-04: every CV group's link is a full http(s) URL.
    path: "practice.cv.experience.url",
    place: (doc, value) => (doc.practice.cv.experience[0].url = value),
    values: ["https://www.pubmed.gov/123", "http://x.gr", "www.example.gr", "www.pubmed.gov/123", "javascript:alert(1)", "ftp://x.y/z"],
  },
  {
    path: "practice.cv.education.url",
    place: (doc, value) => (doc.practice.cv.education[0].url = value),
    values: ["https://x.gr/a", "pubmed.gov"],
  },
  {
    // Audit 38 SITE-02: an emptied time input stores "", which the schema refuses.
    path: "contact.hours.ranges.open",
    place: (doc, value) => (doc.contact.hours[0] = { day: doc.contact.hours[0].day, open: true, ranges: [{ open: value, close: "17:00" }] }),
    values: ["09:00", "9:30", "9.30", "", "--:00", "25:00", "12:60", "noon"],
  },
  {
    path: "contact.hours.ranges.close",
    place: (doc, value) => (doc.contact.hours[0] = { day: doc.contact.hours[0].day, open: true, ranges: [{ open: "09:00", close: value }] }),
    values: ["17:00", "", "7pm"],
  },
  {
    // UXF2-B6-B review R1: an emptied date box of a closure stores "", which the schema refuses.
    path: "contact.closures.from",
    place: (doc, value) => (doc.contact.closures = [{ from: value, to: "2026-08-25" }]),
    values: ["2026-08-10", "", "2026-02-30", "2028-02-29", "2027-02-29", "2000-02-29", "1900-02-29", "2026-13-01", "2026-04-31", "2026-08-00", "10/08/2026", "2026-8-10"],
  },
  {
    path: "contact.closures.to",
    place: (doc, value) => (doc.contact.closures = [{ from: "2026-08-10", to: value }]),
    values: ["2026-08-25", "", "2026-12-31", "2026-12-32", " 2026-08-25"],
  },
  {
    path: "identity.domain",
    place: (doc, value) => (doc.identity.domain = value),
    values: ["", "www.iatreio.gr", "iatreio.gr", " iatreio.gr ", "https://www.iatreio.gr", "www.iatreio.gr/", "iatreio", "ιατρείο.gr"],
  },
  {
    path: "forms.id",
    place: (doc, value) => {
      const old = doc.forms[0].id;
      doc.forms[0].id = value;
      // The sections that use the form follow it, so only the id's own format is judged.
      for (const page of doc.pages) for (const section of page.sections) if (section.props?.formId === old) section.props.formId = value;
    },
    values: ["contact", "contact-2", "Contact_Form", "", " contact", "φόρμα", "contact form", "-contact"],
  },
  {
    path: "practice.services.slug",
    place: (doc, value) => {
      const old = doc.practice.services[0].slug;
      doc.practice.services[0].slug = value;
      for (const service of doc.practice.services) if (service.related) service.related = service.related.filter((slug: string) => slug !== old);
    },
    values: ["prostate-exam", "exam2", "", "Prostate-Exam", "prostate exam", "prostate--exam", "-exam", "εξέταση"],
  },
];

test("every schema check warns exactly when the schema refuses the value, and then says the field waits (UXF-16: only the field)", () => {
  for (const { path, place, values } of CASES) {
    for (const value of values) {
      const accepted = schemaAccepts((doc) => place(doc, value));
      const problem = fieldProblem(path, value);
      assert.equal(problem === null, accepted, `${path} = ${JSON.stringify(value)}: schema ${accepted ? "accepts" : "refuses"} it`);
      if (problem) {
        assert.equal(problem.blocksSave, true);
        assert.match(problem.text, /Μέχρι να διορθωθεί, το πεδίο δεν αποθηκεύεται\.$/);
      }
    }
  }
});

test("an emptied optional field (null) never warns", () => {
  for (const path of ["contact.email", "contact.socials.instagram", "presence.google", "identity.domain"]) {
    assert.equal(fieldProblem(path, null), null, path);
  }
});

test("B-8: a link the site would drop is said under the field, without blocking Save; a good or empty one is not", () => {
  const linkPaths = [
    "site.header.cta.href",
    "sections.hero.primaryCta.href",
    "sections.people.linkHref",
    "sections.story.ctaHref",
    "announcement.link",
    "sections.logo-strip.items.url",
    "sections.video-list.channelHref",
  ];
  const dropped = ["www.iatreio.gr", "javascript:alert(1)", "contact", "//evil.example/x", "ftp://x.gr", "java\tscript:x"];
  const kept = ["/contact", "#booking", "https://www.iatreio.gr", "mailto:info@iatreio.gr", "tel:+302101234567", "", "   "];
  for (const path of linkPaths) {
    for (const value of dropped) {
      assert.equal(safeHref(value), undefined, value);
      const problem = fieldProblem(path, value);
      assert.ok(problem, `${path} = ${JSON.stringify(value)}`);
      assert.equal(problem.blocksSave, false);
    }
    for (const value of kept) assert.equal(fieldProblem(path, value), null, `${path} = ${JSON.stringify(value)}`);
  }
});

test("AUD-03-c-002: the video list's channel link says so for an address the site will not use, and nothing for a good one", () => {
  const path = "sections.video-list.channelHref";
  assert.ok(fieldProblem(path, "example.com"));
  assert.equal(fieldProblem(path, "https://www.youtube.com/@x"), null);
});

test("a field with no rule never warns", () => {
  for (const path of ["contact.address.street", "identity.name.el", "sections.hero.title", "practice.registrationNo", "forms.fields.id"]) {
    assert.equal(fieldProblem(path, "javascript:alert(1)"), null, path);
  }
});

test("map addresses warn (never block) when the site would not frame them (audit 38 SECTB-02, FREE-7)", () => {
  for (const path of ["sections.map-embed.embedUrl", "elements.props.embedUrl"]) {
    const good = ["https://www.google.com/maps/embed?pb=!1m18", "", "  ", null];
    for (const value of good) assert.equal(fieldProblem(path, value), null, `${path} = ${value}`);
    const bad = ["javascript:alert(1)", "http://www.google.com/maps/embed?pb=x", "https://evil.example.com/x", "https://maps.google.com/?q=Athens", "www.google.com/maps/embed"];
    for (const value of bad) {
      const problem = fieldProblem(path, value);
      assert.ok(problem, `${path} = ${value}`);
      assert.equal(problem.blocksSave, false);
    }
    const snippet = fieldProblem(path, '<iframe src="https://www.google.com/maps/embed?pb=x"></iframe>');
    assert.match(snippet?.text ?? "", /iframe/);
  }
});

test("the freeform video address warns unless it is a YouTube/Vimeo embed or a media-library file", () => {
  const path = "elements.props.url";
  for (const value of ["https://www.youtube.com/embed/dQw4w9WgXcQ", "https://player.vimeo.com/video/1", "content/media/clip.mp4", "/images/video/intro.mp4", "", null]) {
    assert.equal(fieldProblem(path, value), null, String(value));
  }
  for (const value of ["https://evil.example/x.mp4", "javascript:alert(1)", "videos/clip.mp4", "http://www.youtube.com/embed/x", "https://user:p@www.youtube.com/embed/x"]) {
    assert.equal(fieldProblem(path, value)?.blocksSave, false, value);
  }
});

test("ΑΦΜ and ΓΕΜΗ only warn: 9 digits with a right check digit, and 12 digits (audit 38 GAPS-03)", () => {
  const vat = "identity.legal.vatNumber";
  for (const value of ["094019245", " 094019245 ", "", null]) assert.equal(fieldProblem(vat, value), null, String(value));
  for (const value of ["12ab", "12345678", "1234567890", "EL094019245", "094019246"]) {
    const problem = fieldProblem(vat, value);
    assert.ok(problem, value);
    assert.equal(problem.blocksSave, false);
  }
  const gemi = "identity.legal.gemi";
  for (const value of ["123456789012", "", null]) assert.equal(fieldProblem(gemi, value), null, String(value));
  for (const value of ["12ab", "12345", "1234567890123", "1234 5678 9012"]) assert.equal(fieldProblem(gemi, value)?.blocksSave, false, value);
});

test("the reviews strip's link text warns without {platform} (audit 38 GAPS-07)", () => {
  const path = "sections.reviews-strip.allOn";
  for (const value of ["Όλες οι κριτικές στο {platform}", "{platform}", "", "  ", null]) assert.equal(fieldProblem(path, value), null, String(value));
  const problem = fieldProblem(path, "Δείτε κριτικές");
  assert.ok(problem);
  assert.equal(problem.blocksSave, false);
});

test("a ΑΦΜ or ΓΕΜΗ in any format is still accepted by the schema (the save is never refused)", () => {
  for (const value of ["12ab", "094019245", ""]) {
    const accepted = schemaAcceptsLegal({ legalName: null, vatNumber: value, doy: null, gemi: value, registeredAddress: null });
    assert.equal(accepted, true, value);
  }
});

test("UXF-16: normaliseOnBlur makes a link, an e-mail and a phone the schema accepts out of the usual slips", () => {
  const link = "contact.socials.facebook";
  assert.equal(normaliseOnBlur(link, "www.facebook.com/iatreio"), "https://www.facebook.com/iatreio");
  assert.equal(normaliseOnBlur(link, "facebook.gr"), "https://facebook.gr");
  assert.equal(normaliseOnBlur(link, "  https://facebook.com/x  "), "https://facebook.com/x", "trimmed, scheme kept");
  assert.equal(normaliseOnBlur(link, "http://facebook.com/x"), "http://facebook.com/x", "an http link stays http");
  assert.equal(normaliseOnBlur("presence.google", "WWW.google.com/maps"), "https://WWW.google.com/maps");
  assert.equal(normaliseOnBlur(link, "face book"), "face book", "not guessed: left as typed");
  assert.equal(normaliseOnBlur(link, ""), "");
  assert.equal(normaliseOnBlur("practice.cv.education.url", "doi.org/10.1/x"), "https://doi.org/10.1/x");

  assert.equal(normaliseOnBlur("contact.email", "mailto:a@b.gr"), "a@b.gr");
  assert.equal(normaliseOnBlur("contact.email", " MAILTO:a@b.gr "), "a@b.gr");
  assert.equal(normaliseOnBlur("integrations.formDelivery.recipient", " a@b.gr "), "a@b.gr");

  assert.equal(normaliseOnBlur("contact.phone", "  210 1234567  "), "210 1234567");
  assert.equal(normaliseOnBlur("contact.phone", "210   1234567"), "210 1234567");
  assert.equal(normaliseOnBlur("contact.phone", "2101234567"), "210 1234567");
  assert.equal(normaliseOnBlur("contact.phone", "6941234567"), "694 123 4567", "a mobile is said 69X XXX XXXX");
  assert.equal(normaliseOnBlur("contact.phone", "694 1234567"), "694 1234567", "already spaced: left as typed");
  assert.equal(normaliseOnBlur("contact.phone", "+302101234567"), "+302101234567", "an international number keeps its form");

  assert.equal(normaliseOnBlur("identity.domain", " https://www.iatreio.gr/ "), "www.iatreio.gr");
  // UXF-16 review L3: a value that was not changed since the box got focus is never rewritten.
  assert.equal(normaliseOnBlur("contact.phone", "2101234567", "2101234567"), "2101234567", "a saved number only tabbed through stays");
  assert.equal(normaliseOnBlur("contact.phone", "2101234567", "210"), "210 1234567", "a changed number is made good");
  assert.equal(normaliseOnBlur("contact.address.street", "  keep as is "), "  keep as is ", "an unchecked field is never touched");
});

test("UXF-16: whatever normaliseOnBlur makes of a value is never refused by a check that accepted the value before", () => {
  for (const [path, value] of [
    ["contact.socials.facebook", "https://www.facebook.com/x"],
    ["contact.email", "info@iatreio.gr"],
    ["contact.phone", "210 1234567"],
    ["identity.domain", "www.iatreio.gr"],
  ] as const) {
    assert.equal(fieldProblem(path, value), null, `${path}: precondition`);
    assert.equal(normaliseOnBlur(path, value), value, `${path}: a good value is left alone`);
  }
  assert.equal(fieldProblem("contact.socials.facebook", normaliseOnBlur("contact.socials.facebook", "www.facebook.com/x")), null);
});

test("UXF-16: refusalReason is the check's message alone — the https:// rule is said here, once — and null for an accepted or warn-only value", () => {
  const reason = refusalReason("contact.socials.facebook", "www.facebook.com");
  assert.match(reason ?? "", /https:\/\//);
  assert.doesNotMatch(reason ?? "", /Μέχρι να διορθωθεί/);
  assert.equal(refusalReason("contact.socials.facebook", "https://facebook.com/x"), null);
  assert.equal(refusalReason("contact.socials.facebook", null), null);
  assert.equal(refusalReason("contact.address.zip", "ABC"), null, "a warning never blocks");
  assert.equal(refusalReason("contact.email", "info@"), fieldProblem("contact.email", "info@")?.text.replace(/ Μέχρι να διορθωθεί.*$/, ""));
});

test("SITE-12: a postcode that is not five digits is said under the field, without blocking Save; an empty one is not", () => {
  for (const good of ["115 28", "11528", " 115 28 ", ""]) assert.equal(fieldProblem("contact.address.zip", good), null, JSON.stringify(good));
  for (const odd of ["ABC", "1152", "115 280", "115-28"]) {
    const problem = fieldProblem("contact.address.zip", odd);
    assert.ok(problem, odd);
    assert.equal(problem.blocksSave, false);
    assert.ok(schemaAccepts((doc) => (doc.contact.address.zip = odd)), `${odd}: the schema takes it`);
  }
});
