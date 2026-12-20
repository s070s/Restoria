import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { EXAMPLE_SPECIALTY_ID, neutralDoctorAnytimeTexts, sampleContent, type SampleProspect } from "./sample-content";

type Json = Record<string, unknown>;

/** The doctor example as a new sample starts from it. */
function example(): Json {
  return JSON.parse(readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8")) as Json;
}

const PROSPECT: SampleProspect = { name: "Δρ. Ελένη Νικολάου", specialtyId: EXAMPLE_SPECIALTY_ID, phone: "+30 2610 123456", email: "info@nikolaou.gr" };

function contactSections(site: Json): Json[] {
  const pages = site.pages as Json[];
  return (pages.find((page) => page.slug === "contact")?.sections ?? []) as Json[];
}

function contactFormProps(site: Json): Json {
  return contactSections(site).find((section) => section.type === "contact-form")?.props as Json;
}

test("UXF2-B6-E review: a site without DoctorAnytime gets a contact-form intro that holds whether the form sends or not", () => {
  const site = example();
  neutralDoctorAnytimeTexts(site);
  const intro = contactFormProps(site).intro as { el: string; en: string };
  assert.deepEqual(intro, { el: "Για ραντεβού ή ερωτήσεις, επικοινωνήστε μαζί μας.", en: "For appointments or questions, please get in touch." });
  assert.ok(!intro.el.includes("γράψτε μας"), "no «γράψτε μας» above a form that may be off");
});

test("UXF2-B6-E review: a sample whose booking button moves to the contact page loses that page's booking band (it would link to itself)", () => {
  const site = sampleContent(example(), PROSPECT);
  assert.equal(((site.site as Json).header as Json & { cta: { href: string } }).cta.href, "/contact");
  assert.equal(contactSections(site).some((section) => section.type === "cta-band"), false);
  assert.ok(contactSections(site).some((section) => section.type === "contact-details"), "the rest of the page stays");
});

test("UXF2-B6-E review: a sample's form notice offers only the contact ways the sample keeps", () => {
  const notice = (prospect: SampleProspect) => contactFormProps(sampleContent(example(), prospect)).disabledNotice;
  assert.deepEqual(notice(PROSPECT), {
    el: "Η φόρμα δεν είναι διαθέσιμη αυτή τη στιγμή. Καλέστε μας ή στείλτε μας email.",
    en: "The form is not available at the moment. Please call us or send us an email.",
  });
  assert.deepEqual(notice({ ...PROSPECT, email: "" }), {
    el: "Η φόρμα δεν είναι διαθέσιμη αυτή τη στιγμή. Καλέστε μας.",
    en: "The form is not available at the moment. Please call us.",
  });
  assert.deepEqual(notice({ ...PROSPECT, phone: "" }), {
    el: "Η φόρμα δεν είναι διαθέσιμη αυτή τη στιγμή. Στείλτε μας email.",
    en: "The form is not available at the moment. Please send us an email.",
  });
  assert.deepEqual(notice({ ...PROSPECT, phone: "", email: "" }), {
    el: "Η φόρμα δεν είναι διαθέσιμη αυτή τη στιγμή.",
    en: "The form is not available at the moment.",
  });
});
