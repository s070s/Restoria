import assert from "node:assert/strict";
import { test } from "node:test";
import { editorLabels } from "@/lib/editor-labels.el";
import { CURRENT_SCHEMA_VERSION } from "@/lib/migrations";
import { parseContent } from "@/lib/schema";
import { SERVICE_SLUG_PATTERN } from "@/lib/service-pages";

/** A minimal valid doctor document whose only variable part is `practice.services`. */
function doctorWith(services: unknown[]) {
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
      services,
    },
    pages: [{ slug: "home", sections: [{ type: "doctor-hero" }] }],
  });
}

const service = (slug: string, extra: Record<string, unknown> = {}) => ({
  slug,
  name: { el: "Υπηρεσία", en: "Service" },
  description: { el: "Περιγραφή.", en: "Description." },
  ...extra,
});

/** `parseContent` returns the union; these tests only ever build doctor documents. */
function servicesOf(doc: ReturnType<typeof parseContent>) {
  assert.equal(doc.vertical, "doctor");
  return doc.vertical === "doctor" ? doc.practice.services : [];
}

// --- the slug rule ------------------------------------------------------------------

test("SERVICE_SLUG_PATTERN: lowercase latin letters and digits separated by single hyphens", () => {
  for (const ok of ["consultation", "e-prescription", "rezum", "a", "x1-2", "3d", "prostate-exam"]) {
    assert.ok(SERVICE_SLUG_PATTERN.test(ok), `${ok} is a valid slug`);
  }
  for (const bad of ["Ουρολογία", "A", "a/b", "-x", "x-", "x--y", "", "__no-services__", "a b", "a_b", "a.b", "a-Β"]) {
    assert.ok(!SERVICE_SLUG_PATTERN.test(bad), `${JSON.stringify(bad)} is not a valid slug`);
  }
  assert.equal(SERVICE_SLUG_PATTERN.global || SERVICE_SLUG_PATTERN.sticky, false, "a stateful regex would make .test() flaky");
});

test("the schema applies the same rule: a service whose slug cannot be a URL segment fails the parse", () => {
  for (const bad of ["Ουρολογία", "A", "a/b", "-x", "x--y", ""]) {
    assert.throws(() => doctorWith([service(bad)]), /lowercase latin letters and digits/, JSON.stringify(bad));
  }
  assert.doesNotThrow(() => doctorWith([service("prostate-exam"), service("e-prescription")]));
});

test("a duplicate service slug is rejected at the second row, naming the slug", () => {
  assert.throws(
    () => doctorWith([service("a"), service("b"), service("a")]),
    (err: unknown) => {
      const issue = (err as { issues?: { path: unknown[]; message: string }[] }).issues?.[0];
      assert.ok(issue, "a zod error with issues");
      assert.deepEqual(issue.path, ["practice", "services", 2, "slug"]);
      assert.match(issue.message, /duplicate service slug "a"/);
      return true;
    },
  );
  assert.doesNotThrow(() => doctorWith([service("a"), service("b")]));
});

// --- the four additive fields --------------------------------------------------------

test("a legacy service (the five original keys) parses unchanged and gains four null fields", () => {
  const [parsed] = servicesOf(doctorWith([service("consultation", { duration: 20, icon: "content/media/services/x.svg" })]));
  assert.equal(parsed.slug, "consultation");
  assert.deepEqual(parsed.name, { el: "Υπηρεσία", en: "Service" });
  assert.deepEqual(parsed.description, { el: "Περιγραφή.", en: "Description." });
  assert.equal(parsed.duration, 20);
  assert.equal(parsed.icon, "content/media/services/x.svg");
  assert.equal(parsed.image, null);
  assert.equal(parsed.imageAlt, null);
  assert.equal(parsed.body, null);
  assert.equal(parsed.seo, null);
});

test("image, imageAlt, body and seo round-trip; an omitted en falls back to an empty string", () => {
  const [parsed] = servicesOf(
    doctorWith([
      service("cystoscopy", {
        image: "content/media/services/cystoscopy-hero.svg",
        imageAlt: { el: "Σχέδιο" },
        body: { el: "Πρώτη παράγραφος.\n\nΔεύτερη παράγραφος.", en: "First.\n\nSecond." },
        seo: { title: { el: "Κυστεοσκόπηση | Ιατρείο", en: "Cystoscopy" } },
      }),
    ]),
  );
  assert.equal(parsed.image, "content/media/services/cystoscopy-hero.svg");
  assert.deepEqual(parsed.imageAlt, { el: "Σχέδιο", en: "" });
  assert.equal(parsed.body?.el, "Πρώτη παράγραφος.\n\nΔεύτερη παράγραφος.");
  assert.equal(parsed.seo?.title?.en, "Cystoscopy");
  assert.equal(parsed.seo?.description, null, "every seo field is optional");
});

test("imageFrame and iconFrame parse as optional «free» choices, are never written by a default, and the schema version stays 2", () => {
  const [plain] = servicesOf(doctorWith([service("a")]));
  assert.equal("imageFrame" in plain, false, "a service without the key gains none");
  assert.equal("iconFrame" in plain, false);
  assert.equal(JSON.stringify(plain).includes("Frame"), false, "a saved document holds no frame key");
  const [chosen] = servicesOf(doctorWith([service("a", { imageFrame: "free", iconFrame: "free" })]));
  assert.equal(chosen.imageFrame, "free");
  assert.equal(chosen.iconFrame, "free");
  const [framed] = servicesOf(doctorWith([service("a", { imageFrame: "framed" })]));
  assert.equal(framed.imageFrame, "framed");
  const [noBackground] = servicesOf(doctorWith([service("a", { imageFrame: "plain", iconFrame: "plain" })]));
  assert.equal(noBackground.imageFrame, "plain");
  assert.equal(noBackground.iconFrame, "plain");
  for (const bad of ["Free", "Plain", "", true, 1, null]) {
    assert.throws(() => doctorWith([service("a", { imageFrame: bad })]), /imageFrame/, JSON.stringify(bad));
    assert.throws(() => doctorWith([service("a", { iconFrame: bad })]), /iconFrame/, JSON.stringify(bad));
  }
  assert.equal(CURRENT_SCHEMA_VERSION, 2);
});

test("service seo is strict like PageSeo: an unknown key (a typo, ogImage, canonical) fails instead of vanishing", () => {
  for (const extra of [{ canonical: "x" }, { ogImage: "content/media/x.jpg" }, { titel: { el: "x" } }]) {
    assert.throws(() => doctorWith([service("a", { seo: { title: { el: "x" }, ...extra } })]), /Unrecognized key/);
  }
});

// --- the editor's labels ---------------------------------------------------------------

test("the nine new service leaves are labelled, and the slug's help text no longer says it is invisible", () => {
  for (const key of [
    "image",
    "imageAlt.el",
    "imageAlt.en",
    "body.el",
    "body.en",
    "seo.title.el",
    "seo.title.en",
    "seo.description.el",
    "seo.description.en",
  ]) {
    const label = editorLabels[`practice.services.${key}`];
    assert.ok(label && label.label.length > 0 && label.description.length > 0, `practice.services.${key}`);
  }
  const slug = editorLabels["practice.services.slug"];
  assert.ok(!slug.description.includes("δεν εμφανίζεται στον επισκέπτη"), "the slug is now the page's URL, so it IS shown");
  assert.ok(slug.description.includes("/services/"), "it names the address it becomes");
});
