/**
 * The documents a new local site starts from (plan 34, DESIGN §3.2 "Seeds"): the doctor **example** (copied as
 * it is, media included), a **starter** (the vertical's basic pages built from the section field specs'
 * defaults, with obvious placeholder copy and three stock photos) and a **blank** site (the home page and its
 * hero only). Every document leaves here re-parsed and dropped-keys-checked, so a seed bug throws instead of
 * writing a document the editor cannot open.
 *
 * Reads only: the engine's `content/examples/`, `templates/_shared-media/<vertical>/` and a client preset's
 * photos folder. Writing the site is `lib/sites.ts`'s job.
 */
import { closeSync, existsSync, lstatSync, openSync, readdirSync, readFileSync, readSync, statSync } from "node:fs";
import { basename, join, resolve } from "node:path";
import { DROPPED_KEYS_IGNORE, findDroppedKeys } from "@/lib/dropped-keys";
import { defaultPropsFor } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import { parseContent, SUPPORTED_VERTICALS, type Content, type Vertical } from "@/lib/schema";
import { listExamples } from "@/lib/example-names.mjs";
import {
  applyClientPreset,
  type ApplyPresetOptions,
  CLIENT_MEDIA_PREFIX,
  clientPhotoName,
  handoffOfPreset,
  isNetworkPath,
  PHOTO_EXTENSION,
  type ClientPreset,
  type SiteHandoff,
} from "./client-preset";
import { SiteError } from "./site-error";
import { hasImageSignature, MIME_BY_EXT, SIGNATURE_BYTES } from "@/worker/staged-media";
import { ui } from "@/lib/ui-text";

export type SiteVertical = Vertical;
/** The kinds of site the editor makes and opens: the schema's own list (`SUPPORTED_VERTICALS`). */
export const SITE_VERTICALS: readonly SiteVertical[] = SUPPORTED_VERTICALS;

/** The losses a stored document may legitimately show on parse: defined with the check itself. */
export { DROPPED_KEYS_IGNORE };

/** Where the starter's stock photos land inside a site. */
export const STOCK_MEDIA_PREFIX = "content/media/stock/";

/** The file name of the stock photos' source note, in the template folder and in a site. */
const STOCK_NOTE_NAME = "LICENSE-NOTE.md";

/** A file a seed copies into the new site: an absolute `source`, and its `content/media/…` path. */
export interface SeedMediaFile {
  source: string;
  path: string;
}

/** Parse + dropped-keys check of a document this module or a caller built. Throws (a plain `Error`) on a bug. */
export function checkedContent(candidate: unknown, what: string): Content {
  const content = parseContent(candidate);
  const dropped = findDroppedKeys(candidate, content, { ignore: DROPPED_KEYS_IGNORE });
  if (dropped.length > 0) {
    throw new Error(`${what}: parsing dropped ${dropped.length} key(s): ${dropped.join(", ")}`);
  }
  return content;
}

/** The engine's examples (`src/lib/example-names.mjs`, shared with `scripts/use-example.mjs`), e.g. `["doctor"]`. */
export function exampleNames(engineRoot: string): string[] {
  return listExamples(engineRoot);
}

/**
 * An example's document and media folder. `name` must be one of `exampleNames()` (so it cannot leave
 * `content/examples/`); the media folder is `null` when the example carries none.
 */
export function exampleSeed(name: string, engineRoot: string): { content: Content; mediaDir: string | null } {
  if (!exampleNames(engineRoot).includes(name)) {
    throw new SiteError("invalid_request", 400, ui("Το παράδειγμα που ζητήθηκε δεν υπάρχει σε αυτή την εγκατάσταση του επεξεργαστή."));
  }
  const examples = join(engineRoot, "content", "examples");
  const raw: unknown = JSON.parse(readFileSync(join(examples, `${name}.content.json`), "utf8"));
  const mediaDir = join(examples, name, "media");
  return {
    content: checkedContent(raw, `example "${name}"`),
    mediaDir: existsSync(mediaDir) && statSync(mediaDir).isDirectory() ? mediaDir : null,
  };
}

/** The document a blank or starter site of `vertical` is cut from: the vertical's example (the doctor one). */
export function seedBase(vertical: SiteVertical, engineRoot: string): Content {
  return exampleSeed(vertical, engineRoot).content;
}

/** The vertical's stock photos (`templates/_shared-media/<vertical>/*.jpg`), sorted, as `content/media/stock/…`. */
export function stockMedia(vertical: SiteVertical, engineRoot: string): SeedMediaFile[] {
  const dir = join(engineRoot, "templates", "_shared-media", vertical);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((file) => /^[a-z0-9][a-z0-9._-]*\.jpe?g$/i.test(file))
    .sort()
    .map((file) => ({ source: join(dir, file), path: `${STOCK_MEDIA_PREFIX}${file}` }));
}

/**
 * The note on where the vertical's stock photos come from and under which licenses
 * (`templates/_shared-media/<vertical>/LICENSE-NOTE.md`), as `content/media/stock/LICENSE-NOTE.md`, so it travels
 * beside the photos into a new site (AUD-24-c-002). `null` when the vertical has none. It is never a photo: it stays
 * out of `stockMedia`, so the starter's hero still takes `stock[0]`.
 */
export function stockNote(vertical: SiteVertical, engineRoot: string): SeedMediaFile | null {
  const source = join(engineRoot, "templates", "_shared-media", vertical, STOCK_NOTE_NAME);
  if (!existsSync(source)) return null;
  return { source, path: `${STOCK_MEDIA_PREFIX}${STOCK_NOTE_NAME}` };
}

/**
 * The props a freshly inserted section of `type` gets: its field spec's `defaults` (DESIGN §3.4, the same bag
 * the insert picker uses, `FIELD_SPECS`), or `{}` while a type has no spec.
 * `overrides` are the few seed-specific values (the variant, a stock photo).
 */
export function seedSection(type: string, overrides: Record<string, unknown> = {}): { type: string; props: Record<string, unknown> } {
  const spec = specFor(type);
  return { type, props: { ...(spec ? defaultPropsFor(spec) : {}), ...overrides } };
}

const localized = (el: string, en: string) => ({ el, en });

function navEntry(el: string, en: string, order: number, area: "header" | "legal" = "header") {
  return { label: localized(el, en), order, area };
}

/** The hero: the only section of a blank site, and the one that gives its home page the `<h1>`. */
function heroSection(overrides: Record<string, unknown>) {
  return seedSection("doctor-hero", overrides);
}

/**
 * The three legal pages, each with one `legal` section and a link in the footer's legal row. The legal pages can never
 * be deleted (`canDeletePage`) and the footer and forms link to them, so every site starts with them (AUD-24-d-001).
 */
function legalPages() {
  return [
    { slug: "privacy", nav: navEntry("Πολιτική απορρήτου", "Privacy policy", 1, "legal"), sections: [seedSection("legal")] }, // ui-text-keep: site text, not interface text
    { slug: "terms", nav: navEntry("Όροι χρήσης", "Terms of use", 2, "legal"), sections: [seedSection("legal")] }, // ui-text-keep: site text, not interface text
    { slug: "cookies", nav: navEntry("Πολιτική cookies", "Cookie policy", 3, "legal"), sections: [seedSection("legal")] }, // ui-text-keep: site text, not interface text
  ];
}

/**
 * A blank site: `base` with the identity renamed to `displayName`, every fact of the base's own business
 * removed (contact, presence, rating, practice lists, integrations, blocks, announcement), and its pages — `home`,
 * whose only section is the hero (`doctor-hero` in its `text-only` layout), and the three legal pages (`legalPages`).
 */
export function blankContent(base: Content, displayName: string): Content {
  const name = localized(displayName, displayName);
  const candidate: Record<string, unknown> = {
    schemaVersion: base.schemaVersion,
    vertical: base.vertical,
    identity: {
      name,
      wordmark: null,
      domain: null,
      seoSiteName: null,
      noindex: true,
      logo: null,
      icons: null,
      robotsExtra: [],
      legal: null,
    },
    theme: base.theme,
    contact: {
      phone: "",
      mobile: null,
      email: null,
      address: { street: "", zip: "", area: "", city: "", full: "" },
      coords: null,
      hours: [],
      socials: {},
    },
    integrations: {},
    presence: {},
    rating: null,
    announcement: null,
    site: {
      header: { ...base.site.header, cta: null, groups: [] },
      footer: { ...base.site.footer, blurb: localized("", ""), newsletter: null },
      notFound: base.site.notFound,
    },
    blocks: {},
    unassigned: [],
    pages: [
      {
        slug: "home",
        nav: navEntry("Αρχική", "Home", 0), // ui-text-keep: site text, not interface text
        sections: [heroSection({ layout: "text-only" })],
      },
      ...legalPages(),
    ],
    blog: {},
    redirects: [],
    forms: base.forms,
    practice: {
      doctorName: name,
      specialty: localized("", ""),
      credentials: [],
      services: [],
      insurance: [],
      languages: [],
      registrationNo: null,
      expertise: [],
      cv: {},
    },
  };
  return checkedContent(candidate, `blank ${base.vertical} seed`);
}

/** The doctor starter's three obvious placeholder services, so its `services` section shows on first open. */
function placeholderServices() {
  return [1, 2, 3].map((n) => ({
    slug: `ypiresia-${n}`,
    name: localized(`Υπηρεσία ${n} — γράψτε εδώ τον τίτλο`, `Service ${n} — write the title here`), // ui-text-keep: site text, not interface text
    description: localized("Γράψτε εδώ μια σύντομη περιγραφή της υπηρεσίας.", "Write a short description of the service here."), // ui-text-keep: site text, not interface text
  }));
}

/**
 * A starter site: the blank document plus the basic pages, each section seeded with its spec defaults (DESIGN
 * §3.2): home (full-bleed hero over a stock photo, services, steps, FAQ, call to action, map), about
 * (presentation, CV), contact (details, map, form) and the three legal pages (`legalPages`); three placeholder services. `stock` are the
 * `content/media/stock/…` paths the caller copies in (`stockMedia`).
 */
export function starterContent(base: Content, displayName: string, stock: readonly string[]): Content {
  const photo = stock[0] ?? null;
  const blank = blankContent(base, displayName);

  const candidate: Record<string, unknown> = {
    ...blank,
    practice: { ...blank.practice, services: placeholderServices() },
    pages: [
      {
        slug: "home",
        nav: navEntry("Αρχική", "Home", 0), // ui-text-keep: site text, not interface text
        sections: [
          heroSection(photo ? { layout: "full-bleed", background: photo } : { layout: "full-bleed" }),
          seedSection("services"),
          seedSection("steps"),
          seedSection("faq"),
          seedSection("cta-band"),
          seedSection("map-embed"),
        ],
      },
      { slug: "about", nav: navEntry("Ο ιατρός", "The doctor", 1), sections: [seedSection("about-doctor"), seedSection("cv")] }, // ui-text-keep: site text, not interface text
      {
        slug: "contact",
        nav: navEntry("Επικοινωνία", "Contact", 2), // ui-text-keep: site text, not interface text
        // The spec's default `formId` is "contact", the form the doctor base (the example) defines.
        sections: [seedSection("contact-details"), seedSection("map-embed"), seedSection("contact-form")],
      },
      ...legalPages(),
    ],
  };
  return checkedContent(candidate, `starter ${blank.vertical} seed`);
}

/** The photos a preset folder may give: the editor's own upload limits (`writeSiteMedia`). */
const MAX_PRESET_PHOTOS = 50;
const MAX_PHOTO_BYTES = 25 * 1024 * 1024;

/** What a preset's photos folder gave: the files to copy, how many were left out, and whether the folder exists. */
interface PresetPhotos {
  readonly files: SeedMediaFile[];
  readonly skipped: number;
  readonly folderFound: boolean;
}

/** Whether the file starts with its extension's image signature: a renamed text file is not a photo. */
function hasPhotoBytes(source: string, entry: string): boolean {
  const extension = entry.slice(entry.lastIndexOf(".") + 1).toLowerCase();
  const mimeType = MIME_BY_EXT[extension];
  if (!mimeType) return false;
  const head = Buffer.alloc(SIGNATURE_BYTES);
  const handle = openSync(source, "r");
  try {
    readSync(handle, head, 0, SIGNATURE_BYTES, 0);
  } finally {
    closeSync(handle);
  }
  return hasImageSignature(mimeType, head.toString("latin1"));
}

/**
 * The photos of a preset's folder: regular `.jpg`/`.png`/`.webp` files whose bytes are that image type (never a link, at most 25 MiB each, at most
 * 50), sorted, as `content/media/client/…`. A folder that does not exist gives nothing (the dialog says so); a
 * network folder is never opened (`parseClientPreset` refuses it already; checked again before any disk call).
 */
export function presetPhotos(folder: string | null): PresetPhotos {
  if (!folder || isNetworkPath(folder)) return { files: [], skipped: 0, folderFound: false };
  const dir = resolve(folder);
  if (!existsSync(dir) || !lstatSync(dir).isDirectory()) return { files: [], skipped: 0, folderFound: false };
  const entries = readdirSync(dir).sort();
  const used = new Set<string>();
  const files: SeedMediaFile[] = [];
  let skipped = 0;
  for (const entry of entries) {
    const source = join(dir, entry);
    const info = lstatSync(source);
    const usable =
      info.isFile() && PHOTO_EXTENSION.test(entry) && info.size <= MAX_PHOTO_BYTES && files.length < MAX_PRESET_PHOTOS && hasPhotoBytes(source, entry);
    if (!usable) {
      if (!info.isDirectory()) skipped += 1;
      continue;
    }
    files.push({ source, path: `${CLIENT_MEDIA_PREFIX}${clientPhotoName(entry, files.length, used)}` });
  }
  return { files, skipped, folderFound: true };
}

/**
 * A site from a client preset (plan 36 task 6): the doctor example with the preset's values (`applyClientPreset`),
 * re-parsed; the example's media folder; the preset's photos; and the `handoff` block for `site.json`.
 */
export function presetSeed(
  preset: ClientPreset,
  engineRoot: string,
  options: ApplyPresetOptions = {},
): { content: Content; example: Content; mediaDir: string | null; photos: PresetPhotos; handoff: SiteHandoff } {
  const example = exampleSeed("doctor", engineRoot);
  const photos = presetPhotos(preset.photosFolder);
  const applied = applyClientPreset(example.content, preset, presetPhotoPaths(preset, photos.files), options);
  const content = checkedContent(applied.content, "client preset");
  return { content, example: example.content, mediaDir: example.mediaDir, photos, handoff: handoffOfPreset(preset, applied.unfilled) };
}

/**
 * Where the portrait and the logo the client file names are in the site: the copied folder file of that name (it
 * may have been renamed to stay unique), else the name as «Νέος πελάτης…» uploads it.
 */
function presetPhotoPaths(preset: ClientPreset, copied: readonly SeedMediaFile[]): { portrait: string | null; logo: string | null } {
  const pathOf = (name: string | null): string | null => {
    if (!name) return null;
    const file = copied.find((candidate) => basename(candidate.source) === name);
    return file ? file.path : `${CLIENT_MEDIA_PREFIX}${clientPhotoName(name, 0, new Set())}`;
  };
  return { portrait: pathOf(preset.photos.portrait), logo: pathOf(preset.photos.logo) };
}

/**
 * A blank or starter site's document and the media files to copy into it: the starter's stock photos and their
 * source note (a blank site has no media).
 */
export function seedSite(
  kind: "starter" | "blank",
  vertical: SiteVertical,
  displayName: string,
  engineRoot: string,
): { content: Content; media: SeedMediaFile[] } {
  const base = seedBase(vertical, engineRoot);
  const stock = stockMedia(vertical, engineRoot);
  if (kind === "blank") return { content: blankContent(base, displayName), media: [] };
  const content = starterContent(base, displayName, stock.map((file) => file.path));
  const note = stockNote(vertical, engineRoot);
  return { content, media: note ? [...stock, note] : stock };
}
