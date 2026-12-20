import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { getContent } from "@/lib/content";
import { parseContent } from "@/lib/schema";
import { buildSeededContent, serializeSeededContent, type SeedIntake } from "./content-seed";

const doctorExample = parseContent(
  JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")),
);

const CLINIC_INTAKE: SeedIntake = {
  identity: {
    name: { el: "Ιατρείο Το Πηγάδι", en: "" },
    domain: null,
  },
  contact: {
    phone: "2101234567",
    address: { street: "Οδός Δοκιμής 1", zip: "11111", area: "Αθήνα", city: "Αθήνα", full: "Οδός Δοκιμής 1, Αθήνα" },
  },
  presence: { google: "https://www.google.com/maps/place/example" },
};

test("buildSeededContent overlays identity/contact/presence onto a valid base and re-validates", () => {
  const base = getContent();
  const { content, droppedKeys } = buildSeededContent(base, CLINIC_INTAKE);

  assert.deepEqual(droppedKeys, []);
  // The overlay keeps the vertical the template already is, never forces one.
  assert.equal(content.vertical, base.vertical);
  assert.equal(content.identity.name.el, "Ιατρείο Το Πηγάδι");
  assert.equal(content.contact.phone, "2101234567");
  assert.equal(content.presence.google, "https://www.google.com/maps/place/example");
  // Untouched by the overlay — inherited from the template as-is.
  assert.deepEqual(content.practice, base.practice);
  assert.deepEqual(content.pages, base.pages);
});

test("noindex defaults true (every new site starts unlisted) even when the base template ships false", () => {
  const base = getContent();
  assert.equal(base.identity.noindex, true, "sanity: the engine's own reference content already ships noindex true");
  const withExplicitFalse = { ...base, identity: { ...base.identity, noindex: false } } as typeof base;
  const { content } = buildSeededContent(parseContent(withExplicitFalse), CLINIC_INTAKE);
  assert.equal(content.identity.noindex, true);
});

test("an explicit noindex: false in intake is honored (launch-day override)", () => {
  const base = getContent();
  const { content } = buildSeededContent(base, { ...CLINIC_INTAKE, noindex: false });
  assert.equal(content.identity.noindex, false);
});

test("theme color tokens overlay onto (not replace) the base template's token map", () => {
  // Built from getContent() plus one synthetic pre-existing token, rather
  // than asserting the live content/content.json already has one — that
  // file is live editorial content (theme tokens are a design choice, not a
  // schema guarantee) and must not be a test dependency.
  const base = getContent();
  const baseWithToken = parseContent({
    ...base,
    theme: { ...base.theme, tokens: { ...base.theme.tokens, "--existing-token": { light: "#000000", dark: "#ffffff" } } },
  });

  const { content } = buildSeededContent(baseWithToken, {
    ...CLINIC_INTAKE,
    themeTokens: { "--brand-new-token": { light: "#112233", dark: "#eeddcc" } },
  });
  assert.deepEqual(content.theme.tokens["--brand-new-token"], { light: "#112233", dark: "#eeddcc" });
  assert.deepEqual(content.theme.tokens["--existing-token"], { light: "#000000", dark: "#ffffff" });
});

test("works unmodified on the doctor vertical (coreShape fields are shared across the discriminated union)", () => {
  const { content, droppedKeys } = buildSeededContent(doctorExample, {
    identity: { name: { el: "Ιατρείο Δοκιμής", en: "Test Practice" } },
    contact: {
      phone: "2107654321",
      address: { street: "Λεωφόρος Δοκιμής 9", zip: "22222", area: "Αθήνα", city: "Αθήνα", full: "Λεωφόρος Δοκιμής 9" },
    },
    presence: { doctoranytime: "https://www.doctoranytime.gr/example" },
  });

  assert.deepEqual(droppedKeys, []);
  assert.equal(content.vertical, "doctor");
  assert.equal(content.identity.name.el, "Ιατρείο Δοκιμής");
  assert.equal(content.presence.doctoranytime, "https://www.doctoranytime.gr/example");
  if (content.vertical === "doctor" && doctorExample.vertical === "doctor") {
    assert.deepEqual(content.practice, doctorExample.practice);
  }
});

test("buildSeededContent throws zod's own message on an intake value the schema rejects", () => {
  const base = getContent();
  assert.throws(
    () =>
      buildSeededContent(base, {
        ...CLINIC_INTAKE,
        presence: { google: "not-a-url" },
      }),
    /must be a full http\(s\) URL/,
  );
});

test("serializeSeededContent round-trips through JSON.parse + parseContent, 2-space indent, trailing newline", () => {
  const base = getContent();
  const { content } = buildSeededContent(base, CLINIC_INTAKE);
  const serialized = serializeSeededContent(content);

  assert.ok(serialized.endsWith("\n"));
  assert.ok(serialized.includes('\n  "schemaVersion"') || serialized.includes('{\n  "schemaVersion"'));
  const reparsed = parseContent(JSON.parse(serialized));
  assert.deepEqual(reparsed, content);
});
