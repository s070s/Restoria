/**
 * Writing a quickstart file (RS-QUICKSTART-FILE, plan §4.5): `writeQuickstart` renders a bundle in one format and one
 * labels language; the blank template is an empty bundle (`blankBundle`); a conversion is `readQuickstartUpload` then
 * `writeQuickstart`. Photos travel inside docx, xlsx and pdf when they are JPEG or PNG; every other photo, and every
 * photo of the other formats, goes in a `.zip` next to the data file (`<name>.<ext>` and `photos/<name>`).
 */
import type { UiLanguage } from "@/lib/ui-text";
import { fieldOf } from "./quickstart-catalogue";
import { codecFor } from "./quickstart-formats";
import { buildLayout } from "./quickstart-layout";
import { currentLanguage, refusal, say } from "./quickstart-model";
import { writeZip } from "./quickstart-zip";
import {
  EMBEDDING_FORMATS,
  FORMAT_EXTENSIONS,
  FORMAT_MIME,
  QUICKSTART_KIND,
  QuickstartRefusal,
  TEMPLATE_VERSION,
  ZIP_MIME,
  type GroupId,
  type QuickstartBundle,
  type QuickstartFormat,
  type QuickstartPhoto,
} from "./quickstart-types";

const DEFAULT_FILE_BASE = "quickstart";

/** An empty document with the header only: the blank template's content. */
export function blankBundle(labels: UiLanguage): QuickstartBundle {
  return {
    document: { header: { kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales: ["el", "en"], labels, design: {} }, values: new Map() },
    photos: new Map(),
  };
}

/** `<slug|quickstart>-<YYYY-MM-DD>` (plan D23): ASCII only, the slug from `site.folder` when the document has one. */
function fileBase(bundle: QuickstartBundle, now: Date): string {
  const folder = bundle.document.values.get("site.folder");
  const slug = typeof folder === "string" ? folder.toLowerCase().replace(/[^a-z0-9-]/g, "").replace(/^-+|-+$/g, "") : "";
  return `${slug || DEFAULT_FILE_BASE}-${now.toISOString().slice(0, 10)}`;
}

/** The photos the document is going to carry inside itself: JPEG and PNG, in a format that embeds. */
function embeddedNames(format: QuickstartFormat, photos: ReadonlyMap<string, QuickstartPhoto>, namedByFields: ReadonlySet<string>): Set<string> {
  if (!EMBEDDING_FORMATS.includes(format)) return new Set();
  return new Set([...photos.values()].filter((photo) => photo.mime !== "image/webp" && namedByFields.has(photo.name)).map((photo) => photo.name));
}

/** The photo names the document's photo fields hold. */
function photoFieldNames(bundle: QuickstartBundle): Set<string> {
  const names = new Set<string>();
  for (const [key, value] of bundle.document.values) {
    if (typeof value === "string" && value !== "" && fieldOf(key)?.type === "photo") names.add(value);
  }
  return names;
}

/**
 * The file for `bundle` in `options.format`, labelled in `options.labels`. When some photos cannot be carried inside
 * the file the answer is a `.zip` holding the file and `photos/…` (its name and type say so). `includeDesign` is the
 * «Επιλογές εμφάνισης» tick: false leaves the design group out of the file; absent means included.
 */
export async function writeQuickstart(
  bundle: QuickstartBundle,
  options: { format: QuickstartFormat; labels: UiLanguage; readOnlyGroups?: GroupId[]; now?: Date; includeDesign?: boolean },
): Promise<{ fileName: string; mime: string; bytes: Uint8Array }> {
  const codec = codecFor(options.format);
  if (!codec) {
    const language = currentLanguage();
    throw new QuickstartRefusal([refusal(language, "unknown_format", say(language, "Η μορφή {format} δεν είναι διαθέσιμη ακόμα.", { format: options.format }), { location: { format: options.format } })]);
  }
  const layout = buildLayout(bundle, options.labels, options.readOnlyGroups ?? [], { includeDesign: options.includeDesign });
  const bytes = await codec.write(layout);
  const base = fileBase(bundle, options.now ?? new Date());
  const dataName = `${base}${FORMAT_EXTENSIONS[options.format][0]}`;
  const embedded = embeddedNames(options.format, bundle.photos, photoFieldNames(bundle));
  const outside = [...bundle.photos.values()].filter((photo) => !embedded.has(photo.name));
  if (outside.length === 0) return { fileName: dataName, mime: FORMAT_MIME[options.format], bytes };
  const zip = writeZip([{ name: dataName, data: bytes }, ...outside.map((photo) => ({ name: `photos/${photo.name}`, data: photo.bytes, store: true }))]);
  return { fileName: `${base}.zip`, mime: ZIP_MIME, bytes: zip };
}
