import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { Cv } from "@/components/sections/cv";
import { CV_HIDEABLE, hiddenCvParts } from "@/lib/cv-groups";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import messages from "@/messages/el.json";

/**
 * The `cv` section's registration line, rendered (the registry's side of it, and the doctor example's
 * About page, are in section-registry.test.ts). `Cv` calls `useTranslations`, so it renders inside a
 * `NextIntlClientProvider`; `timeZone` and a silent `onError` keep next-intl's environment warning out
 * of the test output.
 */
const LABEL = "Αρ. Μητρώου Ιατρικού Συλλόγου";
// A synthetic number: the real one is `practice.registrationNo` and is never retyped in a test.
const NUMBER = "Α.Π. 0000";

const emptyCv = { education: [], experience: [], collaborations: [], memberships: [], publications: [] };
// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a
// props literal, so the children go in as createElement's third argument and the props are cast.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const html = (props: Partial<ComponentProps<typeof Cv>> = {}) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, intl, createElement(Cv, { cv: emptyCv, languages: ["el", "en"], ...props })),
  );

test("cv: the registration number is the last block, «label: value», and only when both number and label exist", () => {
  const out = html({ registrationNo: NUMBER, registrationNoLabel: LABEL });
  assert.ok(out.includes(`${LABEL}: <span class="text-foreground">${NUMBER}</span>`), out);
  assert.ok(out.includes("Ελληνικά, Αγγλικά"), "the languages group is rendered, so the order check below is not vacuous");
  assert.ok(out.indexOf(NUMBER) > out.indexOf("Ελληνικά, Αγγλικά"), "after the languages group");
  assert.ok(out.lastIndexOf("<p ") === out.indexOf('<p class="mt-10 text-sm text-muted-foreground first:mt-0">' + LABEL), "the registration paragraph is the last <p>");
  assert.ok(!html({ registrationNo: NUMBER }).includes(NUMBER), "no label, no line");
  assert.ok(!html({ registrationNoLabel: LABEL }).includes(LABEL), "no number, no line");
  assert.ok(!html({ registrationNo: null, registrationNoLabel: LABEL }).includes(LABEL), "a null number, no line");
  assert.ok(!html({ registrationNo: "   ", registrationNoLabel: LABEL }).includes(LABEL), "blank number, no line");
  assert.ok(!html({ registrationNo: NUMBER, registrationNoLabel: "   " }).includes(NUMBER), "blank label, no line");
});

test("cv: nothing falls back to the messages file, and a label that is not a string omits the line instead of throwing", () => {
  const out = html({ registrationNo: NUMBER });
  assert.ok(!out.includes(NUMBER), "a number with no label prints nothing, whatever the messages file says");
  // An `{el}` pair `resolveSections` left alone would reach a caller as an object; `.trim()` on it must not crash the build.
  const junk = { el: "x" } as unknown as string;
  assert.ok(!html({ registrationNo: NUMBER, registrationNoLabel: junk }).includes(NUMBER));
});

test("cv: with nothing else to show, a registration number alone still renders the section; nothing at all renders nothing", () => {
  const alone = html({ languages: [], registrationNo: NUMBER, registrationNoLabel: LABEL });
  assert.ok(alone.includes(NUMBER), "the number alone keeps the section");
  assert.ok(alone.includes('class="mt-10 text-sm text-muted-foreground first:mt-0"'), "first:mt-0 drops the gap when it is the only block");
  assert.equal(html({ languages: [] }), "");
  assert.equal(html({ languages: [], registrationNo: NUMBER }), "", "a number with no label is not something to show");
});

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;

// ---- entry links (plan 36 WP4, audit I13) -----------------------------------------------------------------------------

test("cv: an entry with a `url` links its title to it in a new tab, in every layout; one without stays plain text", () => {
  const url = "https://pubmed.ncbi.nlm.nih.gov/00000000/";
  const cv = {
    ...emptyCv,
    publications: [
      { title: "Μελέτη με σύνδεσμο", subtitle: "Περιοδικό", period: "2024", url },
      { title: "Μελέτη χωρίς σύνδεσμο", subtitle: null, period: null, url: null },
      { title: "Παλιά εγγραφή", subtitle: null, period: null },
    ],
  };
  for (const layout of ["timeline", "compact", "two-column"] as const) {
    const out = html({ cv, layout, headings: { publications: "Δημοσιεύσεις" } });
    assert.equal(count(out, /<a /g), 1, layout);
    assert.ok(new RegExp(`<a href="${url}" target="_blank" rel="noopener noreferrer" class="[^"]*">Μελέτη με σύνδεσμο<span class="sr-only"> \\(ανοίγει σε νέα καρτέλα\\)</span></a>`).test(out), layout);
    assert.ok(out.includes("Μελέτη χωρίς σύνδεσμο") && out.includes("Παλιά εγγραφή"), layout);
  }
});

test("readers: a CV entry's `url` reaches the section, and an entry without one has none", () => {
  const doc = structuredClone(doctorExample) as unknown as { practice: { cv: { publications: unknown[] } } };
  doc.practice.cv.publications = [
    { title: { el: "Α", en: "A" }, url: "https://doi.org/10.1000/xyz" },
    { title: { el: "Β", en: "B" } },
  ];
  const readers = createReaders(parseContent(doc), { assertSample: false });
  const publications = readers.getPractice("el").cv.publications;
  assert.deepEqual(publications.map((entry) => entry.url), ["https://doi.org/10.1000/xyz", null]);
});

// ---- hidden groups (DRK1112) -------------------------------------------------------------------------------------------

const filledCv = {
  ...emptyCv,
  education: [{ title: "Σπουδές Α", subtitle: null, period: "2001", url: null }],
  publications: [{ title: "Δημοσίευση Β", subtitle: null, period: "2020", url: null }],
};
const GROUP_HEADINGS = { education: "Τίτλος σπουδών", publications: "Τίτλος δημοσιεύσεων", languages: "Τίτλος γλωσσών" };

test("cv: no hidden groups, or an empty list, is the CV as it always was", () => {
  const plain = html({ cv: filledCv, headings: GROUP_HEADINGS });
  assert.equal(html({ cv: filledCv, headings: GROUP_HEADINGS, hiddenGroups: [] }), plain);
  assert.ok(plain.includes("Σπουδές Α") && plain.includes("Δημοσίευση Β") && plain.includes("Ελληνικά, Αγγλικά"));
  assert.ok(plain.includes(GROUP_HEADINGS.languages));
});

test("cv: hiding `languages` leaves the languages heading and names out, and every group stays", () => {
  const out = html({ cv: filledCv, headings: GROUP_HEADINGS, hiddenGroups: ["languages"] });
  assert.ok(!out.includes(GROUP_HEADINGS.languages) && !out.includes("Ελληνικά, Αγγλικά"), "no languages part");
  assert.ok(out.includes("Σπουδές Α") && out.includes("Δημοσίευση Β"), "the groups stay");
});

test("cv: hiding a group leaves its heading and entries out and keeps the others and the languages", () => {
  const out = html({ cv: filledCv, headings: GROUP_HEADINGS, hiddenGroups: ["education"] });
  assert.ok(!out.includes("Σπουδές Α") && !out.includes(GROUP_HEADINGS.education));
  assert.ok(out.includes("Δημοσίευση Β") && out.includes("Ελληνικά, Αγγλικά"));
});

test("cv: hiding and showing again — the data is untouched, so the same props give the whole CV back", () => {
  const props = { cv: filledCv, headings: GROUP_HEADINGS };
  const whole = html(props);
  assert.notEqual(html({ ...props, hiddenGroups: ["languages", "publications"] }), whole);
  assert.equal(html({ ...props, hiddenGroups: [] }), whole);
});

test("cv: with every part hidden and no registration number the section draws nothing; the registration line stays on its own", () => {
  const everything = [...CV_HIDEABLE];
  assert.equal(html({ cv: filledCv, hiddenGroups: everything }), "");
  const alone = html({ cv: filledCv, hiddenGroups: everything, registrationNo: NUMBER, registrationNoLabel: LABEL });
  assert.ok(alone.includes(NUMBER) && !alone.includes("Σπουδές Α"));
});

test("cv: the stored `hiddenGroups` is read leniently — a stray word, a non-list or a repeat changes nothing, the order is the CV's", () => {
  assert.deepEqual(hiddenCvParts(["languages", "education", "languages", "bogus", 3, null]), ["education", "languages"]);
  for (const value of [undefined, null, "languages", { languages: true }, 7, []]) assert.deepEqual(hiddenCvParts(value), [], JSON.stringify(value));
  assert.deepEqual([...CV_HIDEABLE], ["education", "experience", "collaborations", "memberships", "publications", "languages"]);
});
