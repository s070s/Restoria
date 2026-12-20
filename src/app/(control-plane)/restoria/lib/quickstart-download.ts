/**
 * «Αρχείο γρήγορης έναρξης», the file a route answers (plan §5.5, D23): `<slug|quickstart>-<YYYY-MM-DD>.<ext>`, ASCII only,
 * with the headers of a download that is never cached or sniffed. The browser never sends or receives a path.
 */
import { FORMAT_MIME, QUICKSTART_FORMATS, ZIP_MIME, type QuickstartFormat, type QuickstartProblem } from "./quickstart-types";

const DEFAULT_STEM = "quickstart";
const MAX_STEM_LENGTH = 60;

/** The convert answer's header with the problems the conversion found: `encodeURIComponent(JSON.stringify(problems))`. Same-origin, so not exposed to other origins. */
const PROBLEMS_HEADER = "X-Quickstart-Problems";

export interface DownloadFile {
  readonly fileName: string;
  readonly mime: string;
  readonly bytes: Uint8Array;
}

/** `dr-papadopoulou` → itself; anything else reduced to lower-case ASCII words joined by hyphens; `quickstart` when nothing is left. */
function safeStem(slug: string | null): string {
  const stem = (slug ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, MAX_STEM_LENGTH)
    .replace(/-+$/g, "");
  return stem || DEFAULT_STEM;
}

/** The extension of the file the writer made (`docx`, or `zip` when photos travel beside the document). */
function extensionOf(fileName: string): string {
  const match = /\.([A-Za-z0-9]+)$/.exec(fileName);
  return match ? match[1].toLowerCase() : "bin";
}

/** The D23 name of a download: the writer's own extension under this feature's stem and the date. */
export function downloadName(slug: string | null, writerFileName: string, now: Date = new Date()): string {
  return `${safeStem(slug)}-${now.toISOString().slice(0, 10)}.${extensionOf(writerFileName)}`;
}

/** The writer's answer under its D23 name. */
export function namedDownload(slug: string | null, written: DownloadFile, now: Date = new Date()): DownloadFile {
  return { ...written, fileName: downloadName(slug, written.fileName, now) };
}

/** The content type for a download: the format's own, or zip. */
export function mimeFor(fileName: string, fallback: string): string {
  const extension = extensionOf(fileName);
  if (extension === "zip") return ZIP_MIME;
  const format = QUICKSTART_FORMATS.find((candidate) => candidate === extension || (candidate === "yaml" && extension === "yml"));
  return format ? FORMAT_MIME[format as QuickstartFormat] : fallback;
}

/** The download as a response (`Content-Disposition: attachment`, never cached, never sniffed). */
export function downloadResponse(file: DownloadFile): Response {
  const body = new Uint8Array(file.bytes);
  return new Response(body, {
    status: 200,
    headers: {
      "Content-Type": file.mime,
      "Content-Disposition": `attachment; filename="${file.fileName}"`,
      "Content-Length": String(body.byteLength),
      "Cache-Control": "no-store",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

/** The convert answer: the download plus the problems the conversion found (`[]` when none), URI-encoded because Greek text is not a valid header value. */
export function convertResponse(file: DownloadFile, problems: readonly QuickstartProblem[]): Response {
  const response = downloadResponse(file);
  response.headers.set(PROBLEMS_HEADER, encodeURIComponent(JSON.stringify(problems)));
  return response;
}
