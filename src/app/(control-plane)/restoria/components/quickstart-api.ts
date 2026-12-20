/**
 * The browser side of the quick-start file (RS-QUICKSTART-FILE, Stream D): one small function per request, each
 * answering the value or the sentence (and problems) to show. The browser only picks files, sends them as base64
 * inside JSON and saves a download; everything else happens in the routes (`QUICKSTART_ROUTES`).
 *
 * - A file's size is checked before it is read (`arrangeUpload`), and it is read as base64 in chunks.
 * - A download is a blob saved through an object URL that is revoked afterwards.
 * - Imports only the contract (`../lib/quickstart-types`) and existing client modules: this module ships to the browser.
 */
import { loadFailureMessage, readJsonBody } from "@/app/admin/host";
import { isRecord } from "@/lib/is-record";
import { describeRequestFailure, type DraftSaveFailureBody } from "@/lib/publish-status";
import {
  QUICKSTART_ROUTES,
  TEMPLATE_FILE_STEM,
  type ConvertRequest,
  type ExportQuery,
  type ImportCheck,
  type ImportCreated,
  type QuickstartProblem,
  type QuickstartUpload,
  type UpdateApplied,
  type UpdateNothing,
  type UpdatePreview,
  type UpdateRequest,
  type UploadedFile,
} from "../lib/quickstart-types";
import { ui } from "@/lib/ui-text";
import { FILE_UNREADABLE } from "../lib/quickstart-copy";
import { requestJson } from "./site-api";

/** Bytes per `btoa` call: a multiple of three, so the pieces join into one valid base64 text. */
const BASE64_CHUNK_BYTES = 3 * 10_922;
/** How long the browser keeps a download's file address before it is freed. */
const DOWNLOAD_URL_LIFETIME_MS = 60_000;
/** The convert route may send its warnings beside the file in this header: URL-encoded JSON `QuickstartProblem[]`. */
const QUICKSTART_PROBLEMS_HEADER = "X-Quickstart-Problems";

type QuickstartFailure = {
  ok: false;
  status: number | null;
  /** The route's `error` code (`refused`, `stale`, `site_exists`, `read_only`, …), or `null`. */
  code: string | null;
  /** A full sentence in the editor's language. */
  message: string;
  problems: QuickstartProblem[];
};
export type QuickstartResult<T> = { ok: true; value: T } | QuickstartFailure;

/** Base64 of `bytes`, in pieces, so a 25 MiB file never goes through one huge string or call. */
export function base64Of(bytes: Uint8Array): string {
  const pieces: string[] = [];
  for (let start = 0; start < bytes.length; start += BASE64_CHUNK_BYTES) {
    const chunk = bytes.subarray(start, start + BASE64_CHUNK_BYTES);
    pieces.push(btoa(String.fromCharCode(...chunk)));
  }
  return pieces.join("");
}

/** The slice of a browser `File` this module needs. */
interface ReadableFile {
  readonly name: string;
  arrayBuffer(): Promise<ArrayBuffer>;
}

async function uploadedFileOf(file: ReadableFile): Promise<UploadedFile> {
  return { name: file.name, data: base64Of(new Uint8Array(await file.arrayBuffer())) };
}

/** The request body's upload from the arranged picks (`arrangeUpload`); the caller checked the sizes first. */
export async function buildUpload(arranged: { file: ReadableFile; zip: ReadableFile | null; photos: readonly ReadableFile[] }): Promise<QuickstartUpload> {
  const upload: QuickstartUpload = { file: await uploadedFileOf(arranged.file) };
  if (arranged.zip) upload.zip = await uploadedFileOf(arranged.zip);
  if (arranged.photos.length > 0) upload.photos = await Promise.all(arranged.photos.map(uploadedFileOf));
  return upload;
}

/**
 * `buildUpload` for a dialog: a file the browser cannot read (moved, deleted or locked after it was picked) is the
 * answer «Το αρχείο δεν διαβάζεται», never a thrown error, so the dialog always gets to end its busy state.
 */
export async function readUpload(arranged: Parameters<typeof buildUpload>[0]): Promise<QuickstartResult<QuickstartUpload>> {
  try {
    return { ok: true, value: await buildUpload(arranged) };
  } catch {
    return { ok: false, status: null, code: "unreadable", message: ui(FILE_UNREADABLE), problems: [] };
  }
}

const isProblem = (value: unknown): value is QuickstartProblem =>
  isRecord(value) && typeof value.code === "string" && typeof value.message === "string" && (value.severity === "refusal" || value.severity === "warning");

/** The problems a body carries (`QuickstartRefused`, `ImportCheck`), or none. */
export function problemsOf(body: unknown): QuickstartProblem[] {
  return isRecord(body) && Array.isArray(body.problems) ? body.problems.filter(isProblem) : [];
}

/**
 * The codes whose `message` is already a sentence in the editor's language (`QuickstartRefused`, and the quick-start
 * routes' own `invalid_request`, always worded with `ui()`). Not left to `describeRequestFailure`: it shows a route's
 * message only when it is Greek, so in English the sentence was dropped for the generic «δεν δέχτηκε το αίτημα».
 */
const OWN_SENTENCE_CODES: ReadonlySet<string> = new Set(["refused", "stale", "site_exists", "read_only", "nothing_to_change", "invalid_request"]);

function failureOf(status: number | null, body: Record<string, unknown> | null, message: string): QuickstartFailure {
  const code = typeof body?.error === "string" ? body.error : null;
  const own = code && OWN_SENTENCE_CODES.has(code) && typeof body?.message === "string" && body.message.trim() ? body.message.trim() : null;
  return { ok: false, status, code, message: own ?? message, problems: problemsOf(body) };
}

/** One JSON request: the value `pick` takes from a success body, else the failure with its problems. */
async function jsonRequest<T>(
  url: string,
  init: { method: string; body?: unknown },
  pick: (body: Record<string, unknown>) => T,
  accept?: (body: Record<string, unknown>) => boolean,
): Promise<QuickstartResult<T>> {
  const result = await requestJson(url, init, pick, accept);
  if (result.ok) return result;
  return failureOf(result.status, result.body, result.message);
}

// ---- downloads ----
/** The file name a `Content-Disposition` header names (`filename*=UTF-8''…` first), or `null`. */
export function fileNameFromDisposition(header: string | null): string | null {
  if (!header) return null;
  const starred = /filename\*\s*=\s*UTF-8''([^;]+)/i.exec(header);
  if (starred) {
    try {
      return decodeURIComponent(starred[1].trim());
    } catch {
      // Fall through to the plain name.
    }
  }
  const plain = /filename\s*=\s*"?([^";]+)"?/i.exec(header);
  return plain ? plain[1].trim() : null;
}

/** Hand bytes to the browser as a download, with no page change. */
function saveBlob(blob: Blob, fileName: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = fileName;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}

export type Downloaded = { fileName: string; warnings: QuickstartProblem[] };

/**
 * What a conversion that worked found, as warnings: the file was made, so a detail the source lacks (a blank template
 * has no name yet) is a note for the person, never an «error» (the convert route sends every problem it found).
 */
function warningsFromHeader(header: string | null): QuickstartProblem[] {
  if (!header) return [];
  try {
    return problemsOf({ problems: JSON.parse(decodeURIComponent(header)) as unknown }).map((problem) => ({ ...problem, severity: "warning" as const }));
  } catch {
    return [];
  }
}

/**
 * A request whose answer is a file: saved at once; a JSON answer without an attachment is the refusal. The file is
 * told by its `Content-Disposition: attachment` (downloadResponse always sends it), not by its type: a .json
 * template is itself `application/json` and used to be read as a refusal («Το αίτημα απέτυχε (200)»).
 */
async function downloadRequest(url: string, init: { method: string; body?: unknown }, fallbackName: string): Promise<QuickstartResult<Downloaded>> {
  let response: Response;
  try {
    response = await fetch(url, {
      method: init.method,
      cache: "no-store",
      headers: init.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
    });
  } catch {
    return { ok: false, status: null, code: null, message: loadFailureMessage({ kind: "unavailable" }), problems: [] };
  }
  const disposition = response.headers.get("content-disposition");
  const isAttachment = /^\s*attachment\b/i.test(disposition ?? "");
  const isJson = (response.headers.get("content-type") ?? "").includes("application/json");
  if (response.ok && (isAttachment || !isJson)) {
    const fileName = fileNameFromDisposition(disposition) ?? fallbackName;
    try {
      saveBlob(await response.blob(), fileName);
    } catch {
      // The connection broke while the file arrived: the same sentence as a server that does not answer.
      return { ok: false, status: null, code: null, message: loadFailureMessage({ kind: "unavailable" }), problems: [] };
    }
    return { ok: true, value: { fileName, warnings: warningsFromHeader(response.headers.get(QUICKSTART_PROBLEMS_HEADER)) } };
  }
  const body = await readJsonBody(response);
  const record = isRecord(body) ? body : null;
  const failure: DraftSaveFailureBody | null = record && typeof record.error === "string" ? (record as DraftSaveFailureBody) : null;
  return failureOf(response.status, record, describeRequestFailure(response.status, failure));
}

const query = (options: ExportQuery) => `format=${encodeURIComponent(options.format)}&labels=${encodeURIComponent(options.labels)}`;

/** «Λήψη κενού αρχείου»: the blank template in the chosen format, labelled in the editor's language; `design` is the «Επιλογές εμφάνισης» tick (off when not given). */
export function templateRequest(options: ExportQuery): Promise<QuickstartResult<Downloaded>> {
  const url = `${QUICKSTART_ROUTES.template}?${query(options)}&design=${options.design ? 1 : 0}`;
  return downloadRequest(url, { method: "GET" }, `${TEMPLATE_FILE_STEM}.${options.format}`);
}

/** «Μετατροπή»: the picked file in another format or label language. */
export function convertRequest(request: ConvertRequest): Promise<QuickstartResult<Downloaded>> {
  return downloadRequest(QUICKSTART_ROUTES.convert, { method: "POST", body: request }, `quickstart.${request.format}`);
}

/** «Εξαγωγή»: a site's data in a quick-start file (a .zip when the site has photos the format cannot hold). */
export function exportRequest(slug: string, options: ExportQuery): Promise<QuickstartResult<Downloaded>> {
  return downloadRequest(`${QUICKSTART_ROUTES.site(slug)}?${query(options)}`, { method: "GET" }, `${slug}.${options.format}`);
}

// ---- import and update ----
/** «Έλεγχος αρχείου» of an import: reads the file and answers what it holds; nothing is written. */
export function checkImportRequest(upload: QuickstartUpload): Promise<QuickstartResult<ImportCheck>> {
  return jsonRequest(
    QUICKSTART_ROUTES.import,
    { method: "POST", body: { upload, check: true } },
    (body) => body as unknown as ImportCheck,
    (body) => isRecord(body.proposed) && typeof body.ok === "boolean",
  );
}

/** «Δημιουργία ιστότοπου»: the new draft site. */
export function createImportRequest(upload: QuickstartUpload, site: { folder: string; listName: string }): Promise<QuickstartResult<ImportCreated>> {
  return jsonRequest(
    QUICKSTART_ROUTES.import,
    { method: "POST", body: { upload, check: false, site } },
    (body) => body as unknown as ImportCreated,
    (body) => body.ok === true && typeof body.slug === "string" && typeof body.editorUrl === "string",
  );
}

/** «Έλεγχος αρχείου» of an update: what the file would change. */
export function updatePreviewRequest(slug: string, upload: QuickstartUpload): Promise<QuickstartResult<UpdatePreview>> {
  const body: UpdateRequest = { upload, mode: "preview" };
  return jsonRequest(QUICKSTART_ROUTES.site(slug), { method: "POST", body }, (answer) => answer as unknown as UpdatePreview, (answer) => answer.ok === true && isRecord(answer.diff));
}

/** «Εφαρμογή»: the checked changes as one new version. A file that changes nothing answers ok with no `revision` (`UpdateNothing`). */
export function updateApplyRequest(
  slug: string,
  upload: QuickstartUpload,
  base: { siteId: string; revision: number },
  clear: string[],
): Promise<QuickstartResult<UpdateApplied | UpdateNothing>> {
  const body: UpdateRequest = { upload, mode: "apply", base, clear };
  return jsonRequest(QUICKSTART_ROUTES.site(slug), { method: "POST", body }, (answer) => answer as unknown as UpdateApplied | UpdateNothing, (answer) => answer.ok === true);
}
