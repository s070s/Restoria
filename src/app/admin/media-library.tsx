"use client";

import { Film } from "lucide-react";
import dynamic from "next/dynamic";
import { memo, useEffect, useId, useRef, useState, type ComponentProps } from "react";
import { croppableType } from "@/lib/editor-crop";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { isHeroVideoPath } from "@/lib/media-pick";
import { sizedMediaUrl, THUMB_WIDTH } from "@/lib/media-thumb";
import { mediaFileName } from "@/lib/media-usage";
import { SNIFF_BYTES, sniffImageType, withDataUrlType } from "@/lib/image-sniff";
import { editedMediaPath, stagedUploadPath } from "@/lib/staged-media-paths";
import { fileSizeText } from "@/lib/number-format";
import { quoted, ui, uiLanguage } from "@/lib/ui-text";
import { EditorImage } from "./editor-image";
import type { CropResult, EditTarget } from "./media-crop-editor";
import { MediaLibraryPanelStatus, MediaLibraryPanelToolbar } from "./media-library-parts";
import { EmptyState } from "./ui-kit/empty-state";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * The media library panel (plan 15 task 13 / SPEC.md §3.5; plan 34, DESIGN §4.6): browse the site's files
 * under `content/media/` (`committed`), upload new ones, and crop/rotate any raster image via a plain
 * `<canvas>` (`./media-crop-editor`, loaded with `next/dynamic` only when a crop starts) — no image library.
 *
 * A new file goes straight into the site's folder: `onUpload` writes each one (`POST <base>/api/media`, one file
 * per request) and the frame replaces `committed` with the answer.
 *
 * Single-image fields pick from the same lists through `media-context.tsx` (`MediaPathField`); galleries take
 * several at once (the list picker).
 */
/** One chosen file, read and named, before it is written into the site's folder. */
interface PreparedFile {
  /** The `content/media/…` path it is written to. */
  path: string;
  /** The name the operator chose it under. */
  filename: string;
  /** The image bytes, a base64 `data:` URL. */
  dataUrl: string;
}

/** Writes files into the site's folder; resolves to a Greek sentence when that failed, else `null`. */
export type UploadFiles = (files: readonly { path: string; dataUrl: string }[]) => Promise<UploadOutcome>;

/**
 * What a local upload did: how many of the files, in order, were written before it stopped, and the Greek
 * sentence of what stopped it (`null` when every file was written). The files go one per request, so a failure
 * part-way leaves the earlier ones on disk.
 */
export interface UploadOutcome {
  written: number;
  failure: string | null;
}

/**
 * What a rename or a delete of one photo did, or `null` when the Owner cancelled: the sentence for the panel's status line
 * and whether it is a failure (UXF-05). A delete also offers its way back, «Επαναφορά» (UXF3-E), shown beside the
 * sentence until the next action. The dialogs and the requests are `TabMedia`'s.
 */
interface MediaOutcome {
  text: string;
  failed: boolean;
  undo?: { label: string; run: () => Promise<MediaOutcome> };
  /** The photo whose card is shown and gets the keyboard once it is drawn (after a restore, UXF3-E2 review F2). */
  reveal?: string;
}

/** Whether the keyboard focus fell to the page: the focused button went with what it acted on (a deleted card). */
function focusLost(): boolean {
  const active = document.activeElement;
  return active === null || active === document.body;
}
export type MediaAction = (path: string) => Promise<MediaOutcome | null>;

/** plan 15 §3.5 / `00-index.md` §4a decision 7: 25 MB/file. */
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

/** Said on a card with no crop button (SVG, an icon…): the crop editor works on pictures only (audit 38 MEDIA-14). */
const NOT_CROPPABLE_NOTE = "Η περικοπή γίνεται μόνο σε JPG, PNG, WebP και GIF.";

export const MediaEditor = dynamic(() => import("./media-crop-editor"), {
  ssr: false,
  loading: () => <p className="field-desc">{ui("Φόρτωση επεξεργασίας εικόνας…")}</p>,
});

// Where an upload or a crop lands — the file's slug, an extension taken from its image type, a length the media
// route accepts, de-duplicated against the site's paths (`takenPaths`) — is `@/lib/staged-media-paths`: the local
// route refuses a path that breaks those rules.

function readAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(reader.error ?? new Error("read failed"));
    reader.readAsDataURL(file);
  });
}

/** Loads `src` as an image: a file the browser cannot draw is refused before it is written. */
function decodeImage(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve();
    img.onerror = () => reject(new Error("image failed to load"));
    img.src = src;
  });
}

type Prepared = { file: PreparedFile; error: null } | { file: null; error: string };

/** The attribute a card carries its file's path in (`data-media-path` on `MediaCard`), so the panel finds a new copy's card. */
const MEDIA_PATH_ATTRIBUTE = "data-media-path";

const UNSUPPORTED_FORMAT = "αυτή η μορφή εικόνας δεν γίνεται δεκτή — ανεβάστε JPG, PNG, WebP ή GIF.";

/** The first bytes of `file`: what it really is, whatever its name or the browser's guess from the name says. */
async function readImageType(file: File): Promise<string | null> {
  const head = new Uint8Array(await file.slice(0, SNIFF_BYTES).arrayBuffer());
  return sniffImageType(head);
}

/**
 * One chosen file, read and named, or the sentence saying why it was left out. The type is read from the file's
 * bytes, so a JPEG saved as «photo.png» is taken in as a JPEG instead of being refused by the site's own check
 * later (audit 38 MEDIA-06); a type the site would refuse (SVG, AVIF, BMP…) is turned away here. A file the browser
 * gives no type at all (no extension, a type Windows does not know) is let through to the bytes; only a file the
 * browser names as something else than an image (a PDF) is refused by its declared type.
 */
export async function prepareFile(file: File, paths: ReadonlySet<string>): Promise<Prepared> {
  const fail = (reason: string): Prepared => ({ file: null, error: `${quoted(file.name)}: ${reason}` });
  if (file.type !== "" && !file.type.startsWith("image/")) return fail(ui("μόνο αρχεία εικόνας γίνονται δεκτά."));
  if (file.size > MAX_UPLOAD_BYTES) return fail(ui("υπερβαίνει το όριο των 25 MB ανά αρχείο."));
  try {
    const mimeType = await readImageType(file);
    if (mimeType === null) return fail(ui(UNSUPPORTED_FORMAT));
    const path = stagedUploadPath(file.name, mimeType, paths);
    if (path === null) return fail(ui(UNSUPPORTED_FORMAT));
    const dataUrl = withDataUrlType(await readAsDataUrl(file), mimeType);
    await decodeImage(dataUrl);
    return { file: { path, filename: file.name, dataUrl }, error: null };
  } catch {
    return fail(ui("αποτυχία ανάγνωσης του αρχείου."));
  }
}

function formatBytes(n: number | null): string {
  if (n === null) return "—";
  return fileSizeText(n, uiLanguage());
}

/**
 * Reads, names and writes the files an image picker chose, as the media card does (`prepareFile`, then `onUpload`): the
 * paths that went up, in order, and the sentence of what was left out or failed (`null` when nothing was). `taken` is
 * every path the site has, so the new names never collide with it.
 */
export async function uploadChosenFiles(
  files: readonly File[],
  taken: ReadonlySet<string>,
  upload: UploadFiles,
): Promise<{ paths: string[]; error: string | null }> {
  const names = new Set(taken);
  const additions: PreparedFile[] = [];
  const errors: string[] = [];
  for (const file of files) {
    const prepared = await prepareFile(file, names);
    if (prepared.error !== null) {
      errors.push(prepared.error);
      continue;
    }
    names.add(prepared.file.path);
    additions.push(prepared.file);
  }
  let paths: string[] = [];
  if (additions.length > 0) {
    const { written, failure } = await upload(additions.map(({ path, dataUrl }) => ({ path, dataUrl })));
    paths = additions.slice(0, written).map((file) => file.path);
    if (failure) errors.push(failure);
  }
  return { paths, error: errors.length > 0 ? errors.join(" ") : null };
}

/**
 * `uploadChosenFiles` for an image picker: each file that went up is then chosen (`onChoose`, as if its tile had been
 * pressed), in order. Answers the sentence of what was left out or failed, or `null`.
 */
export async function uploadAndChoose(
  files: readonly File[],
  taken: ReadonlySet<string>,
  upload: UploadFiles,
  onChoose: (path: string) => void,
): Promise<string | null> {
  const outcome = await uploadChosenFiles(files, taken, upload);
  for (const uploaded of outcome.paths) onChoose(uploaded);
  return outcome.error;
}

/**
 * A crop opened from a photo field (UXF2-B4-F): writes the cropped picture as a new file beside `source` and chooses it
 * (`onChoose`, as if its tile had been pressed). The original stays in the site's files. Answers the sentence of
 * what failed, or `null`; on a failure nothing is chosen.
 */
export async function saveCropAndChoose(
  source: string,
  result: CropResult,
  taken: ReadonlySet<string>,
  upload: UploadFiles,
  onChoose: (path: string) => void,
): Promise<string | null> {
  const path = editedMediaPath(source, result.mimeType, taken);
  const { failure } = await upload([{ path, dataUrl: result.dataUrl }]);
  if (failure) return failure;
  onChoose(path);
  return null;
}

/** What a finished upload or crop says, in the panel's status line: the file's name, not its path. */
export function writtenSentence(kind: "upload" | "crop", paths: readonly string[]): string {
  const name = mediaFileName(paths[0]);
  if (kind === "crop") return ui("Η επεξεργασμένη εικόνα αποθηκεύτηκε ως νέο αρχείο: {name}. Εμφανίζεται πρώτη στη λίστα.", { name });
  return paths.length === 1
    ? ui("Η εικόνα ανέβηκε: {name}. Εμφανίζεται πρώτη στη λίστα.", { name })
    : ui("Ανέβηκαν {count} εικόνες· εμφανίζονται πρώτες στη λίστα.", { count: paths.length });
}

/**
 * What is added to a failed upload's sentence when several files were sent — which of them did not
 * go up, by the names the operator chose them under, so a second try sends those alone (the ones already written
 * would otherwise be written again as copies, «-2»).
 */
export function notUploadedSentence(fileNames: readonly string[]): string {
  const list = fileNames.map((name) => quoted(name)).join(", ");
  if (fileNames.length === 1) return ui("Δεν ανέβηκε το αρχείο {list}· ανεβάστε ξανά μόνο αυτό.", { list });
  return ui("Δεν ανέβηκαν τα αρχεία {list}· ανεβάστε ξανά μόνο αυτά.", { list });
}

/**
 * The site's files as the panel lists them: those the search matches, the files the last local upload or crop
 * wrote (`fresh`) leading them. The search narrows the fresh files too, so a search that matches nothing says
 * «Καμία αντιστοίχιση.» and the count is what is shown (audit 38 MEDIA-10).
 */
export function listedFiles<M extends { path: string }>(committed: readonly M[], query: string, fresh: ReadonlySet<string>): M[] {
  const q = query.trim().toLowerCase();
  const matching = q ? committed.filter((m) => m.path.toLowerCase().includes(q)) : committed;
  return [...matching.filter((m) => fresh.has(m.path)), ...matching.filter((m) => !fresh.has(m.path))];
}

/** The list's empty block: no file yet, or none the search matches. Its upload button stands above the list. */
export function NoFiles({ searching }: { searching: boolean }) {
  return searching ? <EmptyState title="Καμία αντιστοίχιση" text="Δοκιμάστε άλλη λέξη." /> : <EmptyState title="Καμία φωτογραφία ακόμη" text="Δεν υπάρχουν ακόμη αρχεία." />;
}

/**
 * The paths a new upload or crop must avoid (audit 37 B-17): the frame's `takenPaths` plus the ones this panel
 * named itself and the frame may not list yet — it learns them only once the upload answers, so a second upload or
 * crop started meanwhile would pick the same name and get a 409 «Υπάρχει ήδη».
 */
export function pathsInUse(takenPaths: ReadonlySet<string>, namedHere: ReadonlySet<string>): Set<string> {
  return new Set([...takenPaths, ...namedHere]);
}

/** What the last upload, crop or action wrote, and its «Επαναφορά» when it was a delete. */
type WrittenFiles = { paths: string[]; text: string; copy?: true; undo?: MediaOutcome["undo"] };

export const MediaLibraryPanel = memo(function MediaLibraryPanel({
  committed,
  takenPaths,
  onUpload,
  usedPaths,
  onRename,
  onDelete,
  readOnly = false,
}: {
  committed: MediaLibraryEntry[];
  /** Every path a new upload or crop must avoid: the site's files. */
  takenPaths: ReadonlySet<string>;
  /** Writes new files into the site's folder. */
  onUpload: UploadFiles;
  /** The photos the document uses: a card says «Σε χρήση» for them, so the Owner sees what a delete would refuse. */
  usedPaths: ReadonlySet<string>;
  /** «Μετονομασία…» of one photo. */
  onRename: MediaAction;
  /** «Διαγραφή…» of one photo. */
  onDelete: MediaAction;
  /** A read-only site: «Ανέβασμα εικόνας» and «Περικοπή / περιστροφή» are locked; the search changes nothing and stays. */
  readOnly?: boolean;
}) {
  const [query, setQuery] = useState("");
  const [editTarget, setEditTarget] = useState<EditTarget | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  /** The files the last upload or crop wrote — said in the status line and listed first, marked «νέο». */
  const [written, setWritten] = useState<WrittenFiles | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  // Set at once, unlike `uploading` (a state lands only on the next render): a second click while files are still
  // being read or sent is ignored (audit 37 B-17).
  const busyRef = useRef(false);
  // «Επαναφορά» is described by the status line, which names the photo; a refused restore's line takes the keyboard.
  const statusId = useId();
  const restoreRef = useRef<HTMLButtonElement | null>(null);
  const errorRef = useRef<HTMLParagraphElement | null>(null);
  // The delete took the focused card's button away: «Επαναφορά» takes the keyboard, unless the Owner already moved on.
  useEffect(() => {
    if (written?.undo && focusLost()) restoreRef.current?.focus();
  }, [written]);
  // Every path this panel has named, so the next upload or crop never takes one of them again (`pathsInUse`).
  const namedHereRef = useRef(new Set<string>());
  // The «Περικοπή / περιστροφή» button that opened the crop editor: focus returns to it when the editor closes.
  const editOpener = useRef<HTMLElement | null>(null);
  function openEditor(target: EditTarget) {
    editOpener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    setEditTarget(target);
  }
  function closeEditor() {
    const opener = editOpener.current;
    if (opener?.isConnected) opener.focus();
    setEditTarget(null);
  }
  // The image «Αποθήκευση ως νέα εικόνα» just made: once its card is drawn it is scrolled into view and gets the
  // keyboard (live test plan 41: the editor closed, the list jumped and nothing said the copy was there).
  const [revealPath, setRevealPath] = useState<string | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (revealPath === null) return;
    const card = panelRef.current?.querySelector(`[${MEDIA_PATH_ATTRIBUTE}="${CSS.escape(revealPath)}"]`);
    // The file is listed only after the frame reads the folder again: wait for that draw.
    if (!(card instanceof HTMLElement)) return;
    card.scrollIntoView({ block: "nearest" });
    card.querySelector("button")?.focus({ preventScroll: true });
    setRevealPath(null);
  }, [revealPath, committed]);
  /** After a saved crop: closes the editor, says where the copy is, and shows its card. */
  function showSavedCopy(path: string, text: string) {
    setEditTarget(null);
    setWritten({ paths: [path], text, copy: true });
    setRevealPath(path);
  }

  const searching = query.trim() !== "";
  const fresh = new Set(written?.paths ?? []);
  // The card of the copy just saved says so too: the status line above may be out of sight by then.
  const savedCopyPath = written?.copy ? written.paths[0] : null;
  const visibleCommitted = listedFiles(committed, query, fresh);

  /** Marks the panel busy for `run` (the upload button shows «Μεταφόρτωση…»); `false` when it already was. */
  async function whileBusy(run: () => Promise<void>): Promise<boolean> {
    if (busyRef.current) return false;
    busyRef.current = true;
    setUploading(true);
    try {
      await run();
    } finally {
      busyRef.current = false;
      setUploading(false);
    }
    return true;
  }

  async function handleUpload(fileList: FileList | null) {
    if (!fileList || fileList.length === 0) return;
    // Busy from the start, while the files are still being read, not only while they are sent.
    const started = await whileBusy(() => uploadFiles(Array.from(fileList)));
    if (!started && fileInputRef.current) fileInputRef.current.value = "";
  }

  async function uploadFiles(fileList: File[]) {
    setUploadError(null);
    setWritten(null);
    const paths = pathsInUse(takenPaths, namedHereRef.current);
    const additions: PreparedFile[] = [];
    const errors: string[] = [];
    for (const file of fileList) {
      const prepared = await prepareFile(file, paths);
      if (prepared.error !== null) {
        errors.push(prepared.error);
        continue;
      }
      paths.add(prepared.file.path);
      namedHereRef.current.add(prepared.file.path);
      additions.push(prepared.file);
    }
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (additions.length > 0) {
      const { written: count, failure } = await onUpload(additions.map(({ path, dataUrl }) => ({ path, dataUrl })));
      // A file that did not go up frees its name for the second try.
      for (const file of additions.slice(count)) namedHereRef.current.delete(file.path);
      // What did go up is said and listed first even when a later file failed; what did not is named.
      const done = additions.slice(0, count).map((file) => file.path);
      if (done.length > 0) setWritten({ paths: done, text: writtenSentence("upload", done) });
      if (failure) {
        errors.push(additions.length > 1 ? `${failure} ${notUploadedSentence(additions.slice(count).map((file) => file.filename))}` : failure);
      }
    }
    if (errors.length > 0) setUploadError(errors.join(" "));
  }

  /** Runs a rename or a delete and says what it did in the status line (nothing when the Owner cancelled). */
  async function runPhotoAction(action: MediaAction, path: string) {
    showOutcome(await action(path));
  }

  /** Says what an action did; a delete's «Επαναφορά» stays beside its sentence until the next one (UXF3-E). */
  function showOutcome(outcome: MediaOutcome | null) {
    if (outcome === null) return;
    setUploadError(outcome.failed ? outcome.text : null);
    setWritten(outcome.failed ? null : { paths: [], text: outcome.text, undo: outcome.undo });
    if (outcome.reveal) setRevealPath(outcome.reveal);
  }

  /**
   * Runs the last delete's «Επαναφορά» (UXF3-E) and says what it did. The pressed button goes with its line, so the
   * keyboard moves on: to the photo's card after a restore (`reveal`), to the refusal's line after a refusal.
   */
  function restoreLast(undo: MediaOutcome["undo"]) {
    if (!undo) return;
    void whileBusy(async () => {
      const outcome = await undo.run();
      showOutcome(outcome);
      if (outcome.failed) errorRef.current?.focus();
    });
  }

  async function handleEditSave(result: CropResult) {
    if (!editTarget) return;
    // A second «Αποθήκευση» while the first is still being written is ignored (audit 37 B-17).
    await whileBusy(() => saveEditedFile(editTarget, result, onUpload));
  }

  /** Writes a crop as a new file of the site, and says so; the editor closes only once it is written. */
  async function saveEditedFile(target: EditTarget, result: CropResult, upload: UploadFiles) {
    const path = editedMediaPath(target.sourcePath, result.mimeType, pathsInUse(takenPaths, namedHereRef.current));
    namedHereRef.current.add(path);
    setWritten(null);
    const { failure } = await upload([{ path, dataUrl: result.dataUrl }]);
    if (failure) {
      namedHereRef.current.delete(path);
      setUploadError(failure);
      return;
    }
    showSavedCopy(path, writtenSentence("crop", [path]));
  }

  return (
    <div className="field-group" ref={panelRef}>
      <p className="field-desc">
        {ui(
          "Οι φωτογραφίες του ιστότοπου. Ό,τι ανεβάζετε ή περικόπτετε αποθηκεύεται αμέσως στον φάκελο του ιστότοπου, ως νέο αρχείο. Δεκτές μορφές: JPG, PNG, WebP και GIF, έως 25 MB η καθεμία· το όνομα του αρχείου απλοποιείται αυτόματα (μικρά λατινικά γράμματα και παύλες).",
        )}
      </p>

      <MediaLibraryPanelToolbar
        query={query}
        onQueryChange={setQuery}
        uploading={uploading}
        readOnly={readOnly}
        fileInputRef={fileInputRef}
        onUploadFiles={handleUpload}
      />
      <MediaLibraryPanelStatus
        uploadError={uploadError}
        written={written}
        statusId={statusId}
        errorRef={errorRef}
        restoreRef={restoreRef}
        readOnly={readOnly}
        onRestore={() => restoreLast(written?.undo)}
      />

      {/* Above the lists: below them it opened out of sight, a whole grid of files away from the pressed button. */}
      {editTarget ? <MediaEditor target={editTarget} onCancel={closeEditor} onSave={handleEditSave} /> : null}

      {visibleCommitted.some((m) => !croppableType(m.path)) ? <p className="field-desc">{ui(NOT_CROPPABLE_NOTE)}</p> : null}

      <MediaLibraryPanelFiles
        files={visibleCommitted}
        searching={searching}
        fresh={fresh}
        savedCopyPath={savedCopyPath}
        usedPaths={usedPaths}
        readOnly={readOnly}
        onEdit={openEditor}
        onRename={(path) => runPhotoAction(onRename, path)}
        onDelete={(path) => runPhotoAction(onDelete, path)}
      />
    </div>
  );
});

/** A set of the site's file paths, as the panel takes them. */
type PathSet = ComponentProps<typeof MediaLibraryPanel>["usedPaths"];

/** The «Αρχεία του ιστότοπου» group: its title with the count, then the grid of cards or the empty block. */
function MediaLibraryPanelFiles({
  files,
  searching,
  fresh,
  savedCopyPath,
  usedPaths,
  readOnly,
  onEdit,
  onRename,
  onDelete,
}: {
  files: readonly MediaLibraryEntry[];
  searching: boolean;
  fresh: PathSet;
  savedCopyPath: string | null;
  usedPaths: PathSet;
  readOnly: boolean;
  onEdit: (target: EditTarget) => unknown;
  onRename: (path: string) => unknown;
  onDelete: (path: string) => unknown;
}) {
  return (
    <div className="field-group">
      <SubgroupTitle>
        {ui("Αρχεία του ιστότοπου")} ({files.length})
      </SubgroupTitle>
      {files.length === 0 ? (
        <NoFiles searching={searching} />
      ) : (
        <div className="media-grid">
          {files.map((m) => (
            <MediaCard
              key={m.path}
              // A small copy (a grid of camera originals is slow on a weak laptop); the crop editor below still
              // opens the original.
              thumbUrl={sizedMediaUrl(m.url, THUMB_WIDTH)}
              path={m.path}
              badge={fresh.has(m.path) ? ui("νέο") : undefined}
              sizeLabel={[m.width && m.height ? `${m.width}×${m.height}` : null, formatBytes(m.sizeBytes)].filter(Boolean).join(" — ")}
              onEdit={
                croppableType(m.path)
                  ? () => onEdit({ label: mediaFileName(m.path), url: m.url, sourcePath: m.path, mimeType: croppableType(m.path) ?? "image/jpeg" })
                  : undefined
              }
              inUse={usedPaths.has(m.path)}
              onRename={() => onRename(m.path)}
              onDelete={() => onDelete(m.path)}
              savedCopy={savedCopyPath === m.path}
              readOnly={readOnly}
            />
          ))}
        </div>
      )}
    </div>
  );
}

function MediaCard({
  thumbUrl,
  path,
  sizeLabel,
  badge,
  onEdit,
  inUse,
  onRename,
  onDelete,
  savedCopy = false,
  readOnly = false,
}: {
  thumbUrl: string;
  path: string;
  sizeLabel: string;
  badge?: string;
  onEdit?: () => void;
  /** The document uses this photo (a delete would be refused). */
  inUse: boolean;
  onRename: () => void;
  onDelete: () => void;
  /** The image «Αποθήκευση ως νέα εικόνα» just made: its card says so. */
  savedCopy?: boolean;
  /** A read-only site: «Περικοπή / περιστροφή» writes a new file, so it is locked. */
  readOnly?: boolean;
}) {
  return (
    <figure className="media-card" data-media-path={path}>
      <div className="media-thumb-wrap">
        {isHeroVideoPath(path) ? (
          // A video has no picture to show (RS-UI-HERO-VIDEO): its tile says what it is, the name below says which.
          <span className="media-thumb media-thumb-video">
            <Film aria-hidden />
          </span>
        ) : (
          <EditorImage src={thumbUrl} alt="" className="media-thumb" width={0} height={0} loading="lazy" decoding="async" />
        )}
        {badge ? <span className="media-badge">{badge}</span> : null}
      </div>
      <figcaption className="media-caption" title={mediaFileName(path)}>
        {mediaFileName(path)}
      </figcaption>
      <p className="field-desc">{sizeLabel}</p>
      <p className="field-desc">{inUse ? ui("Σε χρήση") : ui("Δεν χρησιμοποιείται")}</p>
      {savedCopy ? <p role="status" className="save-status save-status-ok">{ui("✓ Νέα εικόνα")}</p> : null}
      <div className="media-card-actions">
        <button type="button" className="button-ghost" onClick={onRename} disabled={readOnly} aria-label={ui("Μετονομασία: {name}", { name: mediaFileName(path) })}>
          {ui("Μετονομασία…")}
        </button>
        <button type="button" className="button-ghost" onClick={onDelete} disabled={readOnly} aria-label={ui("Διαγραφή: {name}", { name: mediaFileName(path) })}>
          {ui("Διαγραφή…")}
        </button>
        {onEdit ? (
          <button type="button" className="button-ghost" onClick={onEdit} disabled={readOnly} aria-label={ui("Περικοπή / περιστροφή: {name}", { name: mediaFileName(path) })}>
            {ui("Περικοπή / περιστροφή")}
          </button>
        ) : null}
      </div>
    </figure>
  );
}
