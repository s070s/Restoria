/**
 * The quickstart catalogue (RS-QUICKSTART-FILE, plan §3): it covers what a site can say about a doctor, with an
 * explicit and justified list of what it leaves out; its keys, labels and anchors are sound; its choice lists are the
 * engine's own.
 */
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";
import { z } from "zod";
import { ANNOUNCEMENT_TONES } from "@/lib/announcement";
import { DOCTOR_HERO_LAYOUTS } from "@/lib/doctor-hero";
import { retiredNameIn } from "@/lib/editor-glossary";
import { MOBILE_MENUS } from "@/lib/mobile-layout";
import { MOTION_LEVELS } from "@/lib/motion";
import type { FieldSpec } from "@/lib/field-spec";
import { specFor } from "@/lib/field-specs";
import { ContentSchema } from "@/lib/schema";
import { THEME_KITS } from "@/lib/theme-kits";
import { SHAPE_BUTTONS, SHAPE_CORNERS, SHAPE_MENU_BARS } from "@/lib/theme-shape";
import { ACCOUNT_KINDS } from "./client-accounts";
import { EMPTY_CLIENT_FORM } from "./client-form";
import { PRESET_FIELDS } from "./client-preset";
import type { ClientFields } from "./client-rules";
import { SPECIALTY_CHOICES } from "./specialties";
import { fieldOf, KEY_PATTERN, patternOf, QUICKSTART_CATALOGUE, repeatSlots } from "./quickstart-catalogue";
import { GROUP_IDS, type CatalogueField, type QuickstartDocument } from "./quickstart-types";

/** Every key in the order the file shows it: the group's plain fields, then its repeated items. */
function orderedKeys(presentKeys: readonly string[], minimum: boolean): string[] {
  const keys: string[] = [];
  for (const group of QUICKSTART_CATALOGUE.groups) {
    keys.push(...group.fields);
    for (const slot of repeatSlots(group, presentKeys, minimum)) keys.push(...slot.keys);
  }
  return keys;
}

const REPO_ROOT = path.resolve(import.meta.dirname, "../../../../..");
const FIELDS = [...QUICKSTART_CATALOGUE.fields.values()];

// ---- the leaves of the content schema (the walk of scripts/lint-editor-labels.mjs) ----

type JsonNode = Record<string, unknown> & { properties?: Record<string, JsonNode>; items?: JsonNode; additionalProperties?: unknown; oneOf?: JsonNode[]; anyOf?: JsonNode[]; type?: string };

function walk(node: JsonNode, at: string, leaves: Set<string>): void {
  if ("const" in node) return;
  const options = node.oneOf ?? node.anyOf;
  if (Array.isArray(options)) {
    let structural = false;
    for (const option of options) {
      if (option.type === "null") continue;
      if (option.properties || option.additionalProperties !== undefined || option.items) {
        structural = true;
        walk(option, at, leaves);
      }
    }
    if (!structural) leaves.add(at);
    return;
  }
  if (node.type === "object" && node.properties) {
    for (const [key, sub] of Object.entries(node.properties)) walk(sub, at ? `${at}.${key}` : key, leaves);
    return;
  }
  if (node.type === "object" && node.additionalProperties !== undefined) {
    const value = node.additionalProperties as JsonNode;
    if (value && typeof value === "object" && (value.type || value.properties || value.oneOf || value.anyOf)) walk(value, at, leaves);
    else leaves.add(at);
    return;
  }
  if (node.type === "array" && node.items) {
    walk(node.items, at, leaves);
    return;
  }
  leaves.add(at);
}

function schemaLeaves(): string[] {
  const leaves = new Set<string>();
  walk(z.toJSONSchema(ContentSchema, { unrepresentable: "any", io: "input" }) as JsonNode, "", leaves);
  return [...leaves].map((leaf) => leaf.replace(/\.(el|en)$/, "")).sort();
}

/** What the catalogue leaves out on purpose: a leaf (or every leaf under a prefix) and why. */
const SCHEMA_EXCLUSIONS: readonly { prefix: string; reason: string }[] = [
  { prefix: "blocks", reason: "layout blocks are page structure, not facts about the doctor" },
  { prefix: "blog", reason: "the blog is not part of a doctor's first site" },
  { prefix: "forms", reason: "form definitions (fields, labels, messages) are the site's own structure; only the receiving e-mail is a fact (forms.email)" },
  { prefix: "pages.enabled", reason: "which pages exist is decided by the smart-inclusion rules, not typed" },
  { prefix: "pages.nav", reason: "navigation labels are never touched by a file (plan D14)" },
  { prefix: "pages.navLeft", reason: "the editor-only memory of a hidden page's menu entry (AUD-01-c-001), never touched by a file" },
  { prefix: "pages.sections", reason: "the section list, its order and every section prop no field names are never touched by a file; the props a field does name are reached through its section target, not a content path (plan D14)" },
  { prefix: "pages.seo.ogImage", reason: "share cards are generated, and those of the example are dropped on a new site (plan D16)" },
  { prefix: "announcement.enabled", reason: "derived: the announcement is on exactly when it has a message (plan §3.2)" },
  { prefix: "announcement.showFrom", reason: "an announcement starts when the site is published; only its end date is asked" },
  { prefix: "pages.slug", reason: "page addresses are structure" },
  { prefix: "redirects", reason: "redirects are the Owner's" },
  { prefix: "theme", reason: "the look is chosen through the design.* choices, never as raw theme tokens" },
  { prefix: "translationReview", reason: "translation-review state is editor workflow" },
  { prefix: "unassigned", reason: "sections not on a page are editor workflow" },
  { prefix: "identity.icons", reason: "icons are generated from the logo" },
  { prefix: "identity.noindex", reason: "the search-engine switch is the Owner's, never a doctor's detail" },
  { prefix: "identity.robotsExtra", reason: "robots rules are the Owner's" },
  { prefix: "integrations.analytics", reason: "analytics settings are integration secrets of the Owner" },
  { prefix: "integrations.turnstile", reason: "bot-protection keys are integration secrets of the Owner" },
  { prefix: "integrations.formDelivery.enabled", reason: "form delivery is provisioning (plan D10); only the recipient is a fact (forms.email)" },
  { prefix: "integrations.brevo.doiTemplateId", reason: "mail template ids are integration settings of the Owner" },
  { prefix: "integrations.brevo.returnPage", reason: "the return page is derived by the site" },
  { prefix: "contact.address.full", reason: "derived from street, postcode, area and city" },
  { prefix: "contact.closures", reason: "closed days (a holiday, leave) are dated and short-lived: the Owner adds them in the editor when they come, never in a client file (UXF2-B6-B)" },
  { prefix: "contact.address.region", reason: "the region only the structured data reads is entered by the Owner in the editor (SEO-13), never typed in a client file" },
  { prefix: "practice.cv.education.url", reason: "only the years, title and place of CV entries are asked; the link of an entry is not" },
  { prefix: "practice.cv.experience.url", reason: "only the years, title and place of CV entries are asked; the link of an entry is not" },
  { prefix: "practice.cv.collaborations.url", reason: "only the years, title and place of CV entries are asked; the link of an entry is not" },
  { prefix: "practice.cv.memberships.url", reason: "only the years, title and place of CV entries are asked; the link of an entry is not" },
  { prefix: "practice.cv.publications.url", reason: "only the years, title and place of CV entries are asked; the link of an entry is not" },
  { prefix: "practice.services.icon", reason: "icons are chosen in the editor" },
  { prefix: "practice.services.iconFrame", reason: "the free and no-background frames are options the Owner chooses in the editor, never set by a file" },
  { prefix: "practice.services.imageFrame", reason: "the free and no-background frames are options the Owner chooses in the editor, never set by a file" },
  { prefix: "rating.candidates", reason: "review candidates are editor workflow" },
  { prefix: "rating.sources", reason: "per-source ratings come from the rating scan, not from the doctor" },
  { prefix: "rating.featuredReviews.source", reason: "review sources are set by the rating page link (reviews.source) or by the editor" },
  { prefix: "site.easyUse", reason: "«Εύκολη χρήση» is a site switch the Owner chooses in the editor, never set by a file" },
  { prefix: "site.footer.brandIcons", reason: "footer icons are structure" },
  { prefix: "site.footer.layout", reason: "the footer's look is structure" },
  { prefix: "site.footer.showLocation", reason: "footer switches are structure" },
  { prefix: "site.footer.showRegistry", reason: "footer switches are structure" },
  { prefix: "site.footer.showUpdated", reason: "footer switches are structure" },
  { prefix: "site.footer.newsletter.successMessage", reason: "the newsletter's thank-you message is stock text" },
  { prefix: "site.header.cta.href", reason: "the booking button's destination is derived by the booking rules (plan §3.2)" },
  { prefix: "site.header.groups", reason: "menu groups are page structure, never touched by a file" },
  { prefix: "site.header.homeLink", reason: "header structure is never touched by a file" },
  { prefix: "site.header.logoBacking", reason: "header structure is never touched by a file" },
  { prefix: "site.header.mobileLayout", reason: "header structure is never touched by a file" },
  { prefix: "site.header.mobileMenu", reason: "chosen through design.phoneMenu, never as a raw setting" },
  { prefix: "site.header.nameBesideLogo", reason: "header structure is never touched by a file" },
  { prefix: "site.header.overHero", reason: "header structure is never touched by a file" },
  { prefix: "site.header.showBrandLine", reason: "header structure is never touched by a file" },
  { prefix: "site.footer.newsletter.pages", reason: "which pages show the footer newsletter is page structure, chosen in the editor" },
  { prefix: "site.mobileBar", reason: "the mobile bar is structure" },
  { prefix: "site.notFound", reason: "the not-found page is stock text" },
  { prefix: "site.showLinks", reason: "a footer switch, which is page structure" },
];

function targetedPaths(): string[] {
  return FIELDS.flatMap((field) => field.targets.filter((target) => target.kind === "content").map((target) => target.path));
}

const covers = (target: string, leaf: string): boolean => leaf === target || leaf.startsWith(`${target}.`);

describe("quickstart catalogue: coverage", () => {
  it("every leaf of the content schema is targeted by a field or excluded with a reason", () => {
    const targets = targetedPaths();
    const uncovered = schemaLeaves().filter((leaf) => {
      if (targets.some((target) => covers(target, leaf))) return false;
      return !SCHEMA_EXCLUSIONS.some((exclusion) => covers(exclusion.prefix, leaf));
    });
    assert.deepEqual(uncovered, [], "add a field for these leaves to the catalogue, or list them in SCHEMA_EXCLUSIONS with the reason");
  });

  it("every exclusion names something that still exists, and no excluded leaf is also targeted", () => {
    const leaves = schemaLeaves();
    const targets = targetedPaths();
    for (const exclusion of SCHEMA_EXCLUSIONS) {
      assert.ok(leaves.some((leaf) => covers(exclusion.prefix, leaf)), `${exclusion.prefix} matches no leaf of the schema any more`);
      assert.ok(exclusion.reason.length > 20, `${exclusion.prefix} needs a real reason`);
    }
    for (const leaf of leaves) {
      const excluded = SCHEMA_EXCLUSIONS.some((exclusion) => covers(exclusion.prefix, leaf));
      assert.ok(!(excluded && targets.includes(leaf)), `${leaf} is both excluded and targeted`);
    }
  });

  it("every target path of a content field names a leaf or a branch of the schema", () => {
    const leaves = schemaLeaves();
    const unknown = targetedPaths().filter((target) => !leaves.some((leaf) => covers(target, leaf)));
    assert.deepEqual(unknown, []);
  });

  /** Which catalogue field each key of the form «Νέος πελάτης…» is. */
  const FORM_FIELDS: Readonly<Record<string, string>> = {
    nameEl: "doctor.name", nameEn: "doctor.name", specialtyId: "doctor.specialty", specialtyOtherEl: "doctor.specialtyOther", specialtyOtherEn: "doctor.specialtyOther",
    bioEl: "doctor.bio", bioEn: "doctor.bio", servicesText: "services.*.name", registrationNo: "doctor.registrationNo", associationEl: "doctor.association", associationEn: "doctor.association",
    practiceNameEl: "practice.name", practiceNameEn: "practice.name", street: "contact.street", zip: "contact.zip", area: "contact.area", city: "contact.city", areaEn: "contact.area", cityEn: "contact.city",
    phone: "contact.phone", mobile: "contact.mobile", email: "contact.email", hours: "hours.monday", legalName: "legal.legalName", vatNumber: "legal.vatNumber", doy: "legal.doy", gemi: "legal.gemi",
    registeredAddress: "legal.registeredAddress", accounts: "handover.accounts.cloudflare.login", portrait: "doctor.portrait", logo: "practice.logo",
    accountId: "handover.cloudflareAccountId", domain: "handover.domain",
  };

  it("every key of the client form is a catalogue field", () => {
    for (const key of Object.keys(EMPTY_CLIENT_FORM)) {
      assert.ok(FORM_FIELDS[key], `the client form key ${key} has no catalogue field`);
      assert.ok(QUICKSTART_CATALOGUE.fields.has(FORM_FIELDS[key]), `${FORM_FIELDS[key]} is not in the catalogue`);
    }
    for (const key of Object.keys(FORM_FIELDS)) assert.ok(key in EMPTY_CLIENT_FORM, `${key} is no longer a client form key`);
  });

  /** The keys of a client record (`ClientFields`) and the catalogue field each one is, or why it has none: the record's own are the Owner's. */
  const RECORD_KEYS: Readonly<Record<keyof ClientFields, string>> = {
    name: "doctor.name", specialtyId: "doctor.specialty", city: "contact.city", email: "contact.email", phone: "contact.phone",
    accounts: "handover.accounts.*.login",
    status: "", notes: "", siteSlug: "",
  };

  it("every key of the client record is a catalogue field or the Owner's own (status, notes, the linked site)", () => {
    const own = Object.entries(RECORD_KEYS).filter(([, field]) => field === "").map(([key]) => key).sort();
    assert.deepEqual(own, ["notes", "siteSlug", "status"]);
    for (const [key, pattern] of Object.entries(RECORD_KEYS)) {
      if (pattern !== "") assert.ok(QUICKSTART_CATALOGUE.fields.has(pattern.replace("*", ACCOUNT_KINDS[0])), `${key} -> ${pattern}`);
    }
    const sample: ClientFields = { name: "", status: "prospect", specialtyId: "", city: "", email: "", phone: "", notes: "", siteSlug: "", accounts: undefined };
    assert.deepEqual(Object.keys(RECORD_KEYS).sort(), Object.keys(sample).sort(), "a key of ClientFields the catalogue does not account for");
  });

  it("the domain and the Cloudflare account are fields of the handover group with their preset and content targets", () => {
    const domain = fieldOf("handover.domain")!;
    assert.deepEqual(domain.targets.map((target) => `${target.kind}:${"path" in target ? target.path : ""}`), ["preset:domain", "content:identity.domain"]);
    assert.equal(domain.fill, "ignored-on-update");
    assert.equal(domain.label.el, "Τομέας");
    const account = fieldOf("handover.cloudflareAccountId")!;
    assert.deepEqual(account.targets.map((target) => `${target.kind}:${"path" in target ? target.path : ""}`), ["preset:cloudflare.accountId"]);
    assert.equal(account.fill, "ignored-on-update");
    assert.ok(QUICKSTART_CATALOGUE.groups.find((group) => group.id === "handover")!.fields.includes("handover.domain"));
  });

  const PRESET_EXCLUSIONS: Readonly<Record<string, string>> = {
    $schema: "file metadata", $comment: "file metadata", presetVersion: "file metadata", vertical: "always the doctor vertical",
    photosFolder: "the staging folder of an import, generated (plan D12)", owner: "the retired /admin addresses of an older client file",
  };

  it("every top-level key of a client preset is targeted by a field or excluded with a reason", () => {
    const targeted = new Set(FIELDS.flatMap((field) => field.targets.filter((target) => target.kind === "preset").map((target) => target.path.split(".")[0])));
    const uncovered = PRESET_FIELDS.filter((key) => !targeted.has(key) && !PRESET_EXCLUSIONS[key]);
    assert.deepEqual(uncovered, []);
  });

  it("the record's account fields are the catalogue's handover accounts", () => {
    for (const kind of ACCOUNT_KINDS) {
      for (const part of ["login", "recovery"]) assert.ok(QUICKSTART_CATALOGUE.fields.has(`handover.accounts.${kind}.${part}`));
    }
    assert.equal(FIELDS.filter((field) => field.key.startsWith("handover.accounts.")).length, ACCOUNT_KINDS.length * 2);
  });
});

describe("quickstart catalogue: keys and words", () => {
  it("every key follows the key syntax with a star for an item number, and no part is el or en", () => {
    for (const field of FIELDS) {
      const concrete = field.key.replace(/\*/g, "1");
      assert.match(concrete, KEY_PATTERN, field.key);
      assert.ok(!field.key.split(".").some((part) => part === "el" || part === "en"), `${field.key} has a locale-like part`);
      assert.equal(field.group, field.key.split(".")[0], `${field.key} is in its own group`);
      assert.ok((GROUP_IDS as readonly string[]).includes(field.group));
    }
  });

  it("labels are unique in each language among the fields a reader may match by label", () => {
    for (const language of ["el", "en"] as const) {
      const seen = new Map<string, string>();
      for (const field of FIELDS.filter((candidate) => !candidate.key.includes("*"))) {
        const label = field.label[language].toLowerCase();
        assert.ok(!seen.has(label), `${language} label «${field.label[language]}» is used by ${seen.get(label)} and ${field.key}`);
        seen.set(label, field.key);
      }
    }
  });

  it("labels are unique inside each repeated item", () => {
    for (const group of QUICKSTART_CATALOGUE.groups) {
      for (const repeat of group.repeats) {
        for (const language of ["el", "en"] as const) {
          const labels = repeat.fields.map((key) => QUICKSTART_CATALOGUE.fields.get(key)!.label[language]);
          assert.equal(new Set(labels).size, labels.length, `${repeat.key} ${language}`);
        }
      }
    }
  });

  it("no word of the catalogue uses a name the editor's glossary retired, and every word has both languages", () => {
    const words: string[] = [];
    for (const group of QUICKSTART_CATALOGUE.groups) {
      words.push(group.label.el, ...(group.intro ? [group.intro.el] : []), ...group.repeats.flatMap((repeat) => [repeat.label.el, repeat.itemLabel.el]));
      for (const repeat of group.repeats) assert.ok(repeat.itemLabel.en && repeat.label.en);
      assert.ok(group.label.en);
    }
    for (const field of FIELDS) {
      assert.ok(field.label.el && field.label.en, field.key);
      if (field.help) assert.ok(field.help.el && field.help.en, `${field.key} help`);
      if (field.example) assert.ok(field.example.el && field.example.en, `${field.key} example`);
      words.push(field.label.el, field.help?.el ?? "", field.example?.el ?? "");
      for (const choice of field.choices ?? []) words.push(choice.label.el);
    }
    for (const word of words) assert.equal(retiredNameIn(word), null, word);
  });

  it("the glossary's names are used for their facts", () => {
    assert.equal(fieldOf("legal.registeredAddress")?.label.el, "Έδρα");
    assert.equal(fieldOf("legal.legalName")?.label.el, "Επωνυμία");
    assert.equal(fieldOf("doctor.registrationNo")?.label.el, "Αριθμός μητρώου");
    assert.equal(fieldOf("practice.name")?.label.el, "Όνομα ιατρείου");
    assert.equal(fieldOf("practice.brandLine")?.label.el, "Σλόγκαν");
    assert.equal(fieldOf("site.folder")?.label.el, "Όνομα φακέλου");
    assert.equal(fieldOf("site.listName")?.label.el, "Όνομα στη λίστα");
  });

  it("keys with no place in the schema or record are not in the catalogue (Stream C)", () => {
    const removed = ["hours.note", "newsletter.button", "newsletter.brevoFormUrl", "links.iatronet", "links.website"];
    assert.equal(removed.length, 5);
    for (const key of removed) assert.equal(QUICKSTART_CATALOGUE.fields.has(key), false, key);
  });

  it("every section target names a section type and a prop that exist in the field specs", () => {
    /** The dotted path of every field of a spec, nested lists and objects included (`items.question`). */
    const names = (fields: readonly FieldSpec[], prefix = ""): string[] =>
      fields.flatMap((spec) => [`${prefix}${spec.name}`, ...(spec.kind === "list" || spec.kind === "object" ? names(spec.fields, `${prefix}${spec.name}.`) : [])]);
    const targets = FIELDS.flatMap((field) => field.targets.filter((target) => target.kind === "section"));
    assert.ok(targets.length > 0);
    for (const target of targets) {
      const spec = specFor(target.sectionType);
      assert.ok(spec, `${target.sectionType} has a field spec`);
      assert.ok(names(spec.fields).includes(target.prop), `${target.sectionType}.${target.prop} is a field of the spec`);
    }
  });

  it("the presence links use the schema's presence keys", () => {
    const links = FIELDS.filter((field) => field.key.startsWith("links.") && field.targets.some((target) => "path" in target && target.path.startsWith("presence."))).map((field) => field.key.slice(6));
    assert.deepEqual(links.sort(), ["doctoranytime", "google", "googleMaps", "vrisko", "xrysosOdigos"]);
  });

  it("every file anchor of a target names an existing file", () => {
    const files = new Set(FIELDS.flatMap((field) => field.targets.map((target) => target.file.split(":")[0])));
    for (const file of files) assert.ok(existsSync(path.join(REPO_ROOT, file)), file);
  });

  it("no example repeats a fixture value, so a filled-in fixture is never taken for an example left unchanged", async () => {
    const { fullFixture } = await import("./quickstart-fixtures");
    for (const [key, value] of fullFixture().document.values) {
      const field = fieldOf(key);
      if (!field?.example) continue;
      const texts = typeof value === "string" ? [value] : [value.el, value.en];
      assert.ok(!texts.includes(field.example.el) && !texts.includes(field.example.en), `${key} equals its example`);
    }
  });
});

describe("quickstart catalogue: mandatory details and choices", () => {
  it("only the doctor's name, specialty and (for «other») the other specialty are required among plain fields", () => {
    const required = FIELDS.filter((field) => field.required && !field.key.includes("*")).map((field) => `${field.key}:${field.required}`);
    assert.deepEqual(required, ["doctor.name:true", "doctor.specialty:true", "doctor.specialtyOther:otherSpecialty"]);
    assert.deepEqual(FIELDS.filter((field) => field.required && field.key.includes("*")).map((field) => field.key), ["services.*.name", "gallery.*.photo"]);
  });

  const options = (key: string) => (fieldOf(key) as CatalogueField).choices?.map((choice) => choice.value) ?? [];

  it("every kit has an English name of its own in the style list (never its id)", () => {
    const labels = (fieldOf("design.style") as CatalogueField).choices?.map((choice) => choice.label.en) ?? [];
    assert.equal(labels.length, THEME_KITS.length);
    assert.equal(new Set(labels).size, THEME_KITS.length, "no two kits share a name");
    THEME_KITS.forEach((kit, index) => assert.notEqual(labels[index], kit.id, kit.id));
  });

  it("the choice lists are generated from the engine's own constants", () => {
    assert.deepEqual(options("doctor.specialty"), [...SPECIALTY_CHOICES.map((specialty) => specialty.id), "other"]);
    assert.deepEqual(options("design.style"), THEME_KITS.map((kit) => kit.id));
    assert.deepEqual(options("design.palette"), THEME_KITS.map((kit) => kit.id));
    assert.deepEqual(options("design.fonts"), THEME_KITS.map((kit) => kit.id));
    assert.deepEqual(options("design.home"), [...DOCTOR_HERO_LAYOUTS]);
    assert.deepEqual(options("design.phoneMenu"), [...MOBILE_MENUS]);
    assert.deepEqual(options("design.corners"), [...SHAPE_CORNERS]);
    assert.deepEqual(options("design.buttons"), [...SHAPE_BUTTONS]);
    assert.deepEqual(options("design.menuBar"), [...SHAPE_MENU_BARS]);
    assert.deepEqual(options("design.motion"), [...MOTION_LEVELS]);
    assert.deepEqual(options("practice.heroBlur"), ["none", "soft", "strong"]);
    assert.deepEqual(options("announcement.tone"), [...ANNOUNCEMENT_TONES]);
  });

  it("a specialty is found by its Greek word, its female form, its English word and its id", () => {
    const general = fieldOf("doctor.specialty")?.choices?.find((choice) => choice.value === "PrimaryCare");
    assert.ok(general);
    assert.deepEqual([general.label.el, general.label.en, ...(general.aliases ?? [])], ["Γενικός Ιατρός", "General Practitioner", "Γενική Ιατρός"]);
  });

  it("the design group is optional and says that what is left empty is chosen at random", () => {
    const design = QUICKSTART_CATALOGUE.groups.find((group) => group.id === "design");
    assert.match(design?.optional?.el ?? "", /τυχαία/);
    assert.ok(FIELDS.filter((field) => field.group === "design").every((field) => !field.required && field.fill === "ignored-on-update"));
  });

  it("DRK1112: the roundness and motion choices are owner-only design fields that an update ignores, like the other design choices", () => {
    for (const key of ["design.corners", "design.buttons", "design.menuBar", "design.motion"]) {
      const field = fieldOf(key) as CatalogueField;
      assert.equal(field.type, "choice", key);
      assert.equal(field.fill, "ignored-on-update", key);
      assert.equal(field.ownerOnly, true, key);
      assert.deepEqual(field.targets.map((target) => `${target.kind}:${"path" in target ? target.path : ""}`), [`preset:quickstart.design.${key.slice(7)}`], key);
    }
    const design = QUICKSTART_CATALOGUE.groups.find((group) => group.id === "design")!;
    for (const key of ["design.corners", "design.buttons", "design.menuBar", "design.motion"]) assert.ok(design.fields.includes(key), key);
  });

  it("DRK1112: the blur of the cover photo is a practice choice, and the audio players a repeat of the media group (title and link)", () => {
    const blur = fieldOf("practice.heroBlur") as CatalogueField;
    assert.equal(blur.group, "practice");
    assert.equal(blur.type, "choice");
    assert.equal(blur.required, false);
    assert.ok(QUICKSTART_CATALOGUE.groups.find((group) => group.id === "practice")!.fields.includes("practice.heroBlur"));
    const media = QUICKSTART_CATALOGUE.groups.find((group) => group.id === "media")!;
    const audio = media.repeats.find((repeat) => repeat.key === "media.audio")!;
    assert.deepEqual(audio.fields, ["media.audio.*.title", "media.audio.*.url"]);
    assert.equal(audio.max, 20);
    assert.equal((fieldOf("media.audio.2.url") as CatalogueField).type, "url");
    assert.equal(patternOf("media.audio.3.title"), "media.audio.*.title");
  });
});

describe("quickstart catalogue: keys of a document", () => {
  it("a pattern is found from an instance key, two stars included", () => {
    assert.equal(patternOf("services.2.name"), "services.*.name");
    assert.equal(patternOf("services.12.faq.3.answer"), "services.*.faq.*.answer");
    assert.equal(patternOf("about.expertise.4"), "about.expertise.*");
    assert.equal(patternOf("doctor.name"), "doctor.name");
    assert.equal(patternOf("services.0.name"), null);
    assert.equal(patternOf("nothing.here"), null);
  });

  it("every group lists its fields and repeats, and every field belongs to exactly one place", () => {
    const placed = new Map<string, number>();
    for (const group of QUICKSTART_CATALOGUE.groups) {
      for (const key of [...group.fields, ...group.repeats.flatMap((repeat) => repeat.fields)]) placed.set(key, (placed.get(key) ?? 0) + 1);
    }
    for (const field of FIELDS) assert.equal(placed.get(field.key), 1, field.key);
    assert.equal(placed.size, FIELDS.length);
  });

  it("the blank template shows the blank item counts, nested items inside their item", () => {
    const services = QUICKSTART_CATALOGUE.groups.find((group) => group.id === "services")!;
    const slots = repeatSlots(services, [], true);
    assert.deepEqual(slots.map((slot) => slot.numbers.join(".")), ["1", "1.1", "1.1", "2", "2.1", "2.1", "3", "3.1", "3.1"]);
    assert.equal(slots[1].keys[0], "services.1.faq.1.question");
    assert.equal(slots[2].keys[0], "services.1.sections.1.heading");
  });

  it("a filled item beyond the blank count is shown, and the ordered keys follow the catalogue", () => {
    const keys = orderedKeys(["services.5.name", "services.2.faq.3.answer"], true);
    assert.ok(keys.includes("services.5.name"));
    assert.ok(keys.includes("services.2.faq.3.question"));
    assert.ok(!keys.includes("services.6.name"));
    assert.ok(keys.indexOf("doctor.name") < keys.indexOf("services.1.name"));
  });

  it("UXF3-C14-O (C1-14): the «Επικοινωνία» group says the office's phone and address are needed to publish", () => {
    const contact = QUICKSTART_CATALOGUE.groups.find((group) => group.id === "contact");
    assert.ok(contact?.intro, "the group has an intro");
    assert.equal(contact.intro.el, "Το τηλέφωνο και η διεύθυνση του ιατρείου χρειάζονται για να δημοσιευτεί ο ιστότοπος.");
    assert.equal(contact.intro.en, "The office's phone and address are needed before the site can be published.");
  });
});
