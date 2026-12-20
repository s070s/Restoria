import assert from "node:assert/strict";
import { test } from "node:test";
import { BlogIndex, parseContent } from "@/lib/schema";
import { isWindowsSafeFileName, isWindowsSafeName } from "@/lib/windows-names";

/** AUD-02-d-003: a blog category or tag becomes a file name of the build, so Windows must be able to hold it. */
const REFUSED = ['a"b', "a?b", "a/b", "a\\b", "a<b", "a>b", "a:b", "a|b", "a*b", "aux", "AUX.txt", "a\u0001", "a\u001f", "a.", "a "];
const ACCEPTED = ["Ουρολογία & Νεφρολογία", "news", "console", "a-b_c", "a'b", "a.b"];

const post = (categories: string[], tags: string[] = []) => ({
  slug: "first-post",
  title: { el: "Τίτλος", en: "Title" },
  excerpt: { el: "Σύνοψη", en: "Excerpt" },
  categories,
  tags,
  status: "draft",
  updatedAt: "2026-01-01",
});

const contentWithBlogCategories = (categories: string[]) =>
  parseContent({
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
      services: [{ slug: "consultation", name: { el: "Υπηρεσία", en: "Service" }, description: { el: "Περιγραφή.", en: "Description." } }],
    },
    pages: [{ slug: "home", sections: [{ type: "doctor-hero" }] }],
    blog: { enabled: true, categories },
  });

test("isWindowsSafeFileName refuses device names, forbidden and control characters", () => {
  for (const name of REFUSED) assert.equal(isWindowsSafeFileName(name), false, JSON.stringify(name));
});

test("isWindowsSafeFileName accepts ordinary names, Greek letters, spaces and an ampersand", () => {
  for (const name of ACCEPTED) assert.equal(isWindowsSafeFileName(name), true, name);
});

test("the content schema refuses a blog category Windows cannot hold and accepts a Greek one", () => {
  assert.throws(() => contentWithBlogCategories(['x"y']), /Windows/);
  assert.doesNotThrow(() => contentWithBlogCategories(["Ουρολογία & Νεφρολογία"]));
});

test("BlogIndex refuses a category or tag Windows cannot hold and accepts a Greek one", () => {
  assert.throws(() => BlogIndex.parse([post(['x"y'])]), /Windows/);
  assert.throws(() => BlogIndex.parse([post([], ["a?b"])]), /Windows/);
  assert.doesNotThrow(() => BlogIndex.parse([post(["Ουρολογία & Νεφρολογία"], ["Ουρολογία & Νεφρολογία"])]));
});

test("AUD-03-f-007: COM0, LPT0 and the superscript-digit device names are unsafe; com10 and computer are safe", () => {
  for (const name of ["com0", "LPT0", "COM¹", "COM²", "lpt³.txt"]) assert.equal(isWindowsSafeName(name), false, name);
  for (const name of ["com10", "computer"]) assert.equal(isWindowsSafeName(name), true, name);
});

test("AUD-03-f-001/-003: a blog category must not be empty, edged with a space, or hold # or %", () => {
  for (const name of ["", " Α", "Α ", "100% #υγεία", "a#b", "a%b"]) {
    assert.throws(() => contentWithBlogCategories([name]), /./, JSON.stringify(name));
  }
  assert.doesNotThrow(() => contentWithBlogCategories(["Ουρολογία & Νεφρολογία"]));
});

test("AUD-03-f-003: category names that differ only in letter case are duplicates", () => {
  assert.throws(() => contentWithBlogCategories(["Α", "α"]), /duplicate category/);
  assert.throws(() => contentWithBlogCategories(["Prevention", "prevention"]), /duplicate category/);
  assert.throws(() => contentWithBlogCategories(["Ενημέρωση", "Ενημέρωση"]), /duplicate category/);
  assert.doesNotThrow(() => contentWithBlogCategories(["Ενημέρωση", "Πρόληψη"]));
});

test("AUD-03-z1-005: Greek capitals written without accents are the same category as the accented name", () => {
  assert.throws(() => contentWithBlogCategories(["Ενημέρωση", "ΕΝΗΜΕΡΩΣΗ"]), /duplicate category/);
  assert.throws(() => contentWithBlogCategories(["Ενημέρωση", "Ενημερωση"]), /duplicate category/);
  assert.doesNotThrow(() => contentWithBlogCategories(["Ενημέρωση", "Ενημέρωσης"]));
});

test("AUD-03-f-001: a tag with # or % is refused in the blog index", () => {
  assert.throws(() => BlogIndex.parse([post([], ["100% #υγεία"])]), /address/);
});

test("AUD-03-f-004/-005: BlogIndex refuses duplicate post slugs and a slug that is not the one slug shape", () => {
  assert.throws(() => BlogIndex.parse([post([]), post([])]), /duplicate post slug/);
  assert.throws(() => BlogIndex.parse([{ ...post([]), slug: "../x" }]));
  assert.throws(() => BlogIndex.parse([{ ...post([]), slug: "a/b" }]));
  assert.throws(() => BlogIndex.parse([{ ...post([]), slug: "First-Post" }]));
  assert.doesNotThrow(() => BlogIndex.parse([post([]), { ...post([]), slug: "second-post" }]));
});
