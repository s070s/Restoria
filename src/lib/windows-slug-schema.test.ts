import assert from "node:assert/strict";
import { test } from "node:test";
import { BlogIndex, parseContent } from "@/lib/schema";

/** AUD-15-v-001 / AUD-15-f-002: a page, service or blog address is a valid shape and never a Windows device name. Pure parsing only. */
const REFUSED = ["aux", "con", "nul", "prn", "com1", "lpt9", "..", "../x", "a\\b", "C:/x"];
const ACCEPTED = ["home", "about", "syxnes-erotiseis", "p1", "a".repeat(63)];

function doctorWith(pageSlug: string, serviceSlug = "consultation") {
  return parseContent({
    schemaVersion: 2,
    vertical: "doctor",
    identity: { name: { el: "Δοκιμή", en: "Test" } },
    theme: {},
    contact: {
      phone: "+302100000000",
      address: { street: "Οδός 1", zip: "16345", area: "Ηλιούπολη", city: "Αθήνα", full: "Οδός 1 Ηλιούπολη 16345" },
    },
    presence: { doctoranytime: "https://www.doctoranytime.gr/x" },
    practice: {
      doctorName: { el: "Ιατρός", en: "Doctor" },
      specialty: { el: "Καρδιολόγος", en: "Cardiologist" },
      services: [{ slug: serviceSlug, name: { el: "Υπηρεσία", en: "Service" }, description: { el: "Περιγραφή.", en: "Description." } }],
    },
    pages: [{ slug: pageSlug, sections: [{ type: "doctor-hero" }] }],
  });
}

const post = (slug: string, tags: string[] = []) => ({
  slug,
  title: { el: "Τίτλος", en: "Title" },
  excerpt: { el: "Σύνοψη", en: "Excerpt" },
  tags,
  status: "draft",
  updatedAt: "2026-01-01",
});

test("Page.slug refuses device names and path-like addresses, accepts the normal ones", () => {
  for (const slug of REFUSED) assert.throws(() => doctorWith(slug), /./, slug);
  assert.throws(() => doctorWith("a".repeat(64)));
  for (const slug of ACCEPTED) assert.doesNotThrow(() => doctorWith(slug), slug);
});

test("ServiceSlug refuses device names and path-like addresses, accepts the normal ones", () => {
  for (const slug of REFUSED) assert.throws(() => doctorWith("home", slug), /./, slug);
  for (const slug of ["consultation", "e-prescription", "3d", "x1-2", "console", "auxiliary"]) {
    assert.doesNotThrow(() => doctorWith("home", slug), slug);
  }
});

test("blog post slug and tags refuse device names", () => {
  for (const slug of ["aux", "con", "nul", "prn", "com1", "lpt9"]) {
    assert.throws(() => BlogIndex.parse([post(slug)]), /./, slug);
    assert.throws(() => BlogIndex.parse([post("first-post", [slug])]), /./, `tag ${slug}`);
  }
  assert.doesNotThrow(() => BlogIndex.parse([post("first-post", ["καρδιολογία", "console"])]));
});
