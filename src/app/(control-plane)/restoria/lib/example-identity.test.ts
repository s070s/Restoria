import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { applyClientPreset, parseClientPreset, parseClientPresetText, type ClientPreset } from "./client-preset";
import { checkedContent, exampleSeed } from "./site-seeds";
import { skipInSiteRepository } from "@/lib/test-fixtures/site-repository";

/** The engine's template library (`templates/`) is not shipped to a site repository (`RESTORIA_ONLY_PATHS`). */
const TEMPLATES_SKIP = skipInSiteRepository("templates/ is engine-only and not shipped (RESTORIA_ONLY_PATHS)");

/**
 * The client-file import writes the client over the example doctor's identity everywhere (finding 14 of the test
 * handover), on the real doctor example and `templates/clients/example-doctor.json`.
 */

const ENGINE = process.cwd();
const exampleDoctor = () => exampleSeed("doctor", ENGINE).content;

function examplePreset(): ClientPreset {
  const result = parseClientPresetText(readFileSync(join(ENGINE, "templates", "clients", "example-doctor.json"), "utf8"));
  assert.ok(result.ok);
  return result.preset;
}

function stringsOf(value: unknown, path: string[] = [], out: [string, string][] = []): [string, string][] {
  if (typeof value === "string") out.push([path.join("."), value]);
  else if (Array.isArray(value)) value.forEach((item, index) => stringsOf(item, [...path, String(index)], out));
  else if (value && typeof value === "object") for (const [key, child] of Object.entries(value)) stringsOf(child, [...path, key], out);
  return out;
}

/** What identifies the example doctor in its texts: every name form, its links, e-mail, street and places. */
const EXAMPLE_MARKERS = [
  /Παπαδόπουλ/,
  /Papadopoul/,
  /Ιωάννη/,
  /Ioannis/,
  /example-clinic/,
  /example_clinic/,
  /example\.clinic/,
  /example-papadopoulos/,
  /cid=123456789/,
  /Συγγρού/,
  /Syngrou/,
  /11741/,
  /Νέο[ςυ]? Κόσμο/,
  /Neos Kosmos/,
  // The example's city as a place of the practice; «University of Athens» in its CV is the CV's own text.
  /(?:στην|, ) ?Αθήνα|της Αθήνας/,
  /(?:in|,) Athens(?! Medical School)/,
];

test("after the import no example name, link, e-mail or address is left anywhere in the document", { skip: TEMPLATES_SKIP }, () => {
  const { content } = applyClientPreset(exampleDoctor(), examplePreset());
  const leftovers = stringsOf(content).filter(([, text]) => EXAMPLE_MARKERS.some((marker) => marker.test(text)));
  assert.deepEqual(leftovers, []);
  checkedContent(content, "test");
});

test("names in every case, with the article turned to the client's gender", { skip: TEMPLATES_SKIP }, () => {
  const { content } = applyClientPreset(exampleDoctor(), examplePreset());
  const doc = content as Record<string, any>;
  const home = doc.pages.find((page: { slug: string }) => page.slug === "home");
  const about = doc.pages.find((page: { slug: string }) => page.slug === "about");
  const contact = doc.pages.find((page: { slug: string }) => page.slug === "contact");
  assert.equal(home.sections[0].props.portraitAlt.el, "Πορτρέτο της Δρ. Ελένης Ιωαννίδου");
  // The hero holds no copy of the name (RS-UX-FIX-02); the practice does, and the hero shows it.
  assert.equal(home.sections[0].props.doctorName, undefined);
  assert.equal(doc.practice.doctorName.en, "Dr. Eleni Ioannidou");
  assert.equal(about.sections[0].props.title.el, "Δρ. Ελένη Ιωαννίδου");
  assert.match(about.sections[0].props.body.el, /^Η Δρ\. Ιωαννίδου είναι /);
  assert.match(contact.seo.description.el, /Κλείστε ραντεβού με την Δρ\. Ιωαννίδου\.$/);
  assert.match(home.seo.title.el, /^Δρ\. Ελένη Ιωαννίδου – /);
});

test("the practice, the address and the e-mail inside texts; the map points at the new address", { skip: TEMPLATES_SKIP }, () => {
  const { content } = applyClientPreset(exampleDoctor(), examplePreset());
  const texts = stringsOf(content).map(([, text]) => text);
  assert.ok(texts.some((text) => text.includes("του Ιατρείου Ιωαννίδου")), "the practice's genitive");
  // RS-ONBOARD-09-c: the privacy page's placeholder sentence is filled from the legal facts, not rewritten from the example's.
  assert.ok(texts.some((text) => text.startsWith("Ο ιστότοπος αυτός ανήκει στο Ελένη Ιωαννίδου, ΑΦΜ 000000000, Οδός Παραδείγματος 1, 54600 Θεσσαλονίκη.")));
  assert.ok(texts.some((text) => text.includes("επικοινωνήστε στο info@iatreio-ioannidou.example.")));
  assert.ok(texts.some((text) => text.includes("Ioannidou Medical Office")));
  const maps = texts.filter((text) => text.startsWith("https://maps.google.com/maps?"));
  assert.ok(maps.length > 0);
  for (const map of maps) assert.equal(new URL(map).searchParams.get("q"), "Οδός Παραδείγματος 1, Θεσσαλονίκη");
  assert.ok(texts.includes("PhD, Athens Medical School"), "a place inside another name is not a place phrase");
});

test("links: the client's where he has one, none where he has not; the fictional reviews are gone", { skip: TEMPLATES_SKIP }, () => {
  const { content } = applyClientPreset(exampleDoctor(), examplePreset());
  const doc = content as Record<string, any>;
  assert.equal(doc.presence.doctoranytime, "https://www.doctoranytime.gr/d/Pathologos/example-ioannidou");
  // UXF-33 (UX-009): the header button keeps no copy of the link; it follows «Σύνδεσμος DoctorAnytime».
  assert.equal(doc.site.header.cta.href, "");
  assert.deepEqual(doc.site.header.cta.label, { el: "Ραντεβού", en: "Book" });
  // The example's rating and quoted reviews are gone altogether (plan 62): none can point at the client.
  assert.equal(doc.rating, null);

  const withoutBooking = parseClientPreset({ presetVersion: 1, vertical: "doctor", links: { facebook: "https://www.facebook.com/x" } });
  assert.ok(withoutBooking.ok);
  const bare = applyClientPreset(exampleDoctor(), withoutBooking.preset).content as Record<string, any>;
  assert.equal(bare.site.header.cta, null, "no booking link: no booking button");
});

test("without client values nothing changes: the example's texts stay (listed, and blocked by the checks)", () => {
  const minimal = parseClientPreset({ presetVersion: 1, vertical: "doctor" });
  assert.ok(minimal.ok);
  const base = exampleDoctor();
  const { content } = applyClientPreset(base, minimal.preset);
  // A new site starts clean (plan 62): its links, header button, rating, reviews, registry number and services go.
  const startsClean = ["identity.", "contact.socials.", "presence.", "rating.", "site.header.cta.", "practice.services.", "practice.registrationNo"];
  // The two texts that send visitors to the example's DoctorAnytime page are made neutral with the links.
  const isDoctorAnytimeText = (path: string, text: string) => /DoctorAnytime/.test(text) && /\.props\.(note|intro)\./.test(path);
  // The example's parking card is another office's fact: a new site starts with it empty (RS-ONBOARD-09-d).
  const isParkingText = (path: string) => /\.props\.parking(Title|Body)\./.test(path);
  const before = stringsOf(base).filter(([path, text]) => !startsClean.some((prefix) => path.startsWith(prefix)) && !isDoctorAnytimeText(path, text) && !isParkingText(path));
  const after = new Map(stringsOf(content));
  // The hero's own name and specialty are dropped (RS-UX-FIX-02): it shows the practice's, which are the example's here.
  // Its tagline is the example doctor's claim, so it goes too (RS-UX-FIX-03).
  const droppedHeroCopy = (path: string) => /^pages.0.sections.0.props.(doctorName|specialty|trustLine)./.test(path);
  for (const [path, text] of before) if (!droppedHeroCopy(path)) assert.equal(after.get(path), text, path);
});
