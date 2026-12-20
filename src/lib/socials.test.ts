import assert from "node:assert/strict";
import { test } from "node:test";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { SOCIAL_PLATFORMS, visibleSocials } from "@/lib/socials";

/** A minimal document of this suite's own (whatever `content/content.json` is), with the given socials. */
const readersWith = (socials: Record<string, string | null>) =>
  createReaders(
    parseContent({
      schemaVersion: 2,
      vertical: "doctor",
      identity: { name: { el: "Δοκιμή", en: "Test" } },
      theme: {},
      contact: {
        phone: "+302100000000",
        address: { street: "Οδός 1", zip: "16345", area: "Ηλιούπολη", city: "Αθήνα", full: "Οδός 1 Ηλιούπολη 16345" },
        socials,
      },
      presence: {},
      pages: [{ slug: "home", sections: [] }],
      practice: { doctorName: { el: "Ιατρός", en: "Doctor" }, specialty: { el: "Καρδιολόγος", en: "Cardiologist" } },
    }),
    { assertSample: false },
  );

test("getContactFacts().social has exactly the SOCIAL_PLATFORMS keys, in list order — set ones as authored, the rest null", () => {
  const none = readersWith({}).getContactFacts().social;
  assert.deepEqual(none, Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, null])));
  assert.deepEqual(Object.keys(none), SOCIAL_PLATFORMS.map((p) => p.key));

  const all = Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, `https://example.com/${key}`]));
  assert.deepEqual(readersWith(all).getContactFacts().social, all);
  const some = readersWith({ youtube: "https://www.youtube.com/@example" }).getContactFacts().social;
  assert.equal(some.youtube, "https://www.youtube.com/@example");
  assert.equal(some.linkedin, null);
});

test("SOCIAL_PLATFORMS: the eight platforms in display order (the existing four keep their order)", () => {
  assert.deepEqual(
    SOCIAL_PLATFORMS.map((p) => p.key),
    ["linkedin", "instagram", "facebook", "tiktok", "youtube", "x", "threads", "pinterest"],
  );
});

test("SOCIAL_PLATFORMS: chat apps are derived from contact.mobile, never social keys", () => {
  assert.ok(
    !SOCIAL_PLATFORMS.some((p) => ["whatsapp", "viber", "telegram"].includes(p.key)),
    "chat apps are derived from contact.mobile (src/lib/messengers.ts), never social keys: buildSameAs would publish a wa.me/<mobile digits> link as sameAs",
  );
});

test("visibleSocials: an empty, blank or missing URL renders nothing", () => {
  assert.deepEqual(visibleSocials({ linkedin: null, instagram: "", facebook: "   ", tiktok: undefined }), []);
  assert.deepEqual(visibleSocials({}), []);
});

test("visibleSocials: platform order (never input order), URLs trimmed", () => {
  assert.deepEqual(
    visibleSocials({
      youtube: "https://www.youtube.com/@example",
      linkedin: " https://linkedin.com/in/x ",
    }),
    [
      { key: "linkedin", label: "LinkedIn", url: "https://linkedin.com/in/x" },
      { key: "youtube", label: "YouTube", url: "https://www.youtube.com/@example" },
    ],
  );
});

test("visibleSocials: every platform can be shown, labelled, in list order", () => {
  const all = Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, `https://example.com/${key}`]));
  assert.deepEqual(
    visibleSocials(all).map(({ key, label, url }) => [key, label, url]),
    SOCIAL_PLATFORMS.map(({ key, label }) => [key, label, `https://example.com/${key}`]),
  );
});
