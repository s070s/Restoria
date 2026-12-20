import assert from "node:assert/strict";
import { test } from "node:test";
import {
  inlineValue,
  matchMediaTargets,
  matchTextTargets,
  mediaTargets,
  textTargets,
  type MediaTarget,
  type TextTarget,
} from "@/lib/inline-fields";

/**
 * Field marks (plan 34, DESIGN §3.5): which element of a rendered section shows which prop. The preview turns
 * a section's DOM into plain candidate lists; these pure helpers decide the matches.
 */

const HERO = {
  kicker: "Ουρολόγος",
  doctorName: "Δρ. Γιώργος Παπαδόπουλος",
  specialty: "",
  intro: "Εξειδίκευση στη λαπαροσκοπική χειρουργική.\nΙατρείο στο Μαρούσι.",
  layout: "split",
  photo: "content/media/hero/portrait.jpg",
  bookingUrl: "https://www.doctoranytime.gr/x",
  phoneLabel: "Call now",
  note: "Note: parking nearby",
  count: 3,
  gallery: [{ src: "content/media/g/1.jpg", alt: "Αναμονή" }, { src: null }, { src: "content/media/g/3.jpg" }],
};

test("text targets: the inline fields first, in the editor's order, then every other prose prop", () => {
  const targets = textTargets(HERO, ["doctorName", "kicker", "specialty", "missing"], ["photo", "gallery.src"]);
  assert.deepEqual(targets, [
    { name: "doctorName", value: "Δρ. Γιώργος Παπαδόπουλος", inline: true },
    { name: "kicker", value: "Ουρολόγος", inline: true },
    { name: "intro", value: "Εξειδίκευση στη λαπαροσκοπική χειρουργική.\nΙατρείο στο Μαρούσι.", inline: false },
    { name: "phoneLabel", value: "Call now", inline: false },
    { name: "note", value: "Note: parking nearby", inline: false },
  ]);
});

test("text targets never claim a keyword, a URL, a path or a number", () => {
  const names = textTargets(
    { layout: "split", tone: "surface", url: "https://x.example/a b", path: "/images/a b.jpg", media: "content/media/a b.jpg", tel: "tel:+30 210", n: 4 },
    [],
    [],
  ).map((target) => target.name);
  assert.deepEqual(names, []);
});

test("media targets: top-level paths and every row of a list's image sub-field, resolved like the page resolves them", () => {
  const resolve = (path: unknown) => (typeof path === "string" ? `/restoria/sites/a/media/${path.replace("content/media/", "")}` : null);
  assert.deepEqual(mediaTargets(HERO, ["photo", "gallery.src", "absent", "absent.src"], resolve), [
    { name: "photo", url: "/restoria/sites/a/media/hero/portrait.jpg", item: null },
    { name: "gallery.src", url: "/restoria/sites/a/media/g/1.jpg", item: 0 },
    { name: "gallery.src", url: "/restoria/sites/a/media/g/3.jpg", item: 2 },
  ]);
});

test("a text target claims the first unclaimed element with exactly its (trimmed) text", () => {
  const targets: TextTarget[] = [
    { name: "title", value: "Υπηρεσίες", inline: true },
    { name: "kicker", value: "Υπηρεσίες", inline: true },
    { name: "intro", value: "Κάτι άλλο", inline: false },
  ];
  const candidates = [null, "  Υπηρεσίες ", "Υπηρεσίες για όλους", "Υπηρεσίες", null];
  assert.deepEqual(matchTextTargets(targets, candidates), [null, targets[0], null, targets[1], null]);
  assert.deepEqual(matchTextTargets([], candidates), [null, null, null, null, null]);
});

test("an image target claims the first unclaimed <img> whose src is its URL", () => {
  const targets: MediaTarget[] = [
    { name: "photos.src", url: "/media/a.jpg", item: 0 },
    { name: "photos.src", url: "/media/a.jpg", item: 1 },
    { name: "portrait", url: "blob:http://x/1", item: null },
  ];
  assert.deepEqual(matchMediaTargets(targets, ["/media/b.jpg", "/media/a.jpg", null, "/media/a.jpg", "blob:http://x/1"]), [
    null,
    targets[0],
    null,
    targets[1],
    targets[2],
  ]);
});

test("the committed inline value is one line, trimmed", () => {
  assert.equal(inlineValue("  Νέος τίτλος \n"), "Νέος τίτλος");
  assert.equal(inlineValue("Γραμμή 1\r\nΓραμμή 2"), "Γραμμή 1 Γραμμή 2");
  assert.equal(inlineValue(null), "");
});
