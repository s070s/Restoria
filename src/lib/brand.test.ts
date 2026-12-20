import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { resolveBrand } from "@/lib/brand";

const CLINIC = {
  name: { el: "Ιατρείο η Γωνιά", en: "Iatreio i Gonia" },
  wordmark: { el: "Η ΓΩΝΙΑ", en: "Η ΓΩΝΙΑ" },
  brandLine: { el: "care close to home", en: "care close to home" },
};

test("resolveBrand prefers the short wordmark over the full name", () => {
  assert.equal(resolveBrand(CLINIC, "el").wordmark, "Η ΓΩΝΙΑ");
  assert.equal(resolveBrand(CLINIC, "el").name, "Ιατρείο η Γωνιά");
});

test("resolveBrand falls back to the name when no wordmark is set", () => {
  // The zero-config case for a client whose logotype is just their name:
  // omitting `wordmark` must render the name, never an empty header.
  const brand = resolveBrand({ name: { el: "Ιατρείο Παπαδόπουλος", en: "" } }, "el");
  assert.equal(brand.wordmark, "Ιατρείο Παπαδόπουλος");
});

test("resolveBrand treats a blank wordmark as unset", () => {
  const brand = resolveBrand({ ...CLINIC, wordmark: { el: "   ", en: "" } }, "el");
  assert.equal(brand.wordmark, "Ιατρείο η Γωνιά");
});

test("resolveBrand resolves en, falling back to el per field", () => {
  const brand = resolveBrand(
    { name: { el: "Ιατρείο", en: "Clinic" }, brandLine: { el: "φροντίδα", en: "" } },
    "en",
  );
  assert.equal(brand.name, "Clinic");
  // `brandLine` has no English, so it falls back rather than blanking out.
  assert.equal(brand.brandLine, "φροντίδα");
});

test("resolveBrand returns an empty brandLine when the client has none", () => {
  assert.equal(resolveBrand({ name: { el: "Χ", en: "" } }, "el").brandLine, "");
});

/* ---------------------------------------------------------------------------
 * Regression guard: a client's own name/tagline/copyright holder must never
 * be hardcoded into a file every other client's build also ships.
 *
 * The defect this file exists to close was not a bug in a function — it was
 * the client's own name typed into five components and two message keys.
 * Nothing about a green build, a passing test or a rendered page reveals it;
 * it only shows up on the *next* client's site, after handover, as a false
 * copyright notice. So the guard has to be a scan, not an assertion about
 * behaviour: no file that ships to every client may contain this client's
 * identity as a literal.
 * ------------------------------------------------------------------------- */

const here = path.dirname(fileURLToPath(import.meta.url));
const repoRoot = path.resolve(here, "..", "..");

/** Uppercase and strip accents, so «Μύλος» matches «ΜΥΛΟΣ». */
const fold = (s: string) =>
  s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();

function sourceFiles(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return /\.tsx?$/.test(e.name) && !e.name.endsWith(".test.ts") ? [full] : [];
  });
}

test("no component hardcodes the client's identity", () => {
  const identity = JSON.parse(
    fs.readFileSync(path.join(repoRoot, "content", "content.json"), "utf8"),
  ).identity;

  // A brand line that is a specialty's own line («Ουρολογικό Ιατρείο», the one the editor writes for the chosen
  // specialty) is a generic text every such office shares, not this client's identity. The specialty list is editor
  // code a site repository does not keep, so it is read as text, only where it exists.
  const specialtiesFile = path.join(repoRoot, "src/app/(control-plane)/restoria/lib/specialties.ts");
  const specialtyLines = new Set(
    fs.existsSync(specialtiesFile) ? [...fs.readFileSync(specialtiesFile, "utf8").matchAll(/"([^"]+)"/g)].map((match) => fold(match[1])) : [],
  );
  const literals = [identity.name, identity.wordmark, identity.brandLine]
    .filter(Boolean)
    .flatMap((v: { el: string; en: string }) => [v.el, v.en])
    .filter((s: string) => s.trim().length > 0)
    .map(fold)
    .filter((literal: string) => !specialtyLines.has(literal));

  const offenders: string[] = [];
  for (const dir of ["src/app", "src/components"]) {
    for (const file of sourceFiles(path.join(repoRoot, dir))) {
      const body = fold(fs.readFileSync(file, "utf8"));
      if (literals.some((lit) => body.includes(lit))) {
        offenders.push(path.relative(repoRoot, file).split(path.sep).join("/"));
      }
    }
  }

  assert.deepEqual(
    offenders,
    [],
    `These files hardcode the client's name instead of reading identity from ` +
      `content.json (see src/lib/brand.ts):\n  ${offenders.join("\n  ")}`,
  );
});
