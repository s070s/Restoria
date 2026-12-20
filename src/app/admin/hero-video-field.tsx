"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef, useState, type RefObject } from "react";
import { HERO_VIDEO_MAX_FILES, heroVideoFiles, playsElsewhere, playsOnApple } from "@/lib/hero-video";
import { pickCaption } from "@/lib/media-pick";
import { mediaFileName } from "@/lib/media-usage";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { useKnownMediaPaths, useMediaUpload, usePickableVideos } from "./media-context";
import { uploadVideoAndChoose } from "./video-upload";

/**
 * The video lines under the first screen's photo on «Χρώμα και φωτογραφία» (RS-UI-HERO-VIDEO): up to two files of one
 * short video that plays over the photo. The photo stays required; one line says where it shows instead of the video.
 */

const HELP =
  "Προαιρετικά, ένα σύντομο βουβό βίντεο έως 3 MB και 10 δευτερόλεπτα στη θέση της φωτογραφίας: WebM με διάφανο φόντο (και, για iPhone και Safari, το ίδιο σε MOV), ή ένα MP4 τραβηγμένο σε επίπεδο φόντο. Η φωτογραφία φαίνεται πρώτη και όπου το βίντεο δεν παίζει.";

/** The stored list of video paths; anything else counts as none. */
function storedVideos(value: unknown): string[] {
  return Array.isArray(value) ? value.filter((path): path is string => typeof path === "string" && path !== "") : [];
}

/** The list without `path`; `undefined` when nothing is left, so the prop's key is deleted. */
export function withoutVideo(files: readonly string[], path: string): string[] | undefined {
  const left = files.filter((file) => file !== path);
  return left.length > 0 ? left : undefined;
}

/** An upload that came in while both places were taken (a video chosen from the list meanwhile, an undo): said, not dropped in silence. */
const UPLOADED_NOT_CHOSEN = "Το βίντεο ανέβηκε, αλλά δεν επιλέχθηκε: υπάρχουν ήδη δύο αρχεία. Αφαιρέστε ένα και διαλέξτε το από τη λίστα.";

/** The list with `path` added; `null` when no place is left. */
export function withVideo(files: readonly string[], path: string): string[] | null {
  return files.length < HERO_VIDEO_MAX_FILES ? [...files, path] : null;
}

/** What the chosen files mean for a visitor, or `null` when every browser plays them (or nothing usable is chosen). */
function videoNote(files: readonly string[]): string | null {
  const video = heroVideoFiles(files, (path) => String(path));
  if (video === null) return null;
  if (video.form === "flat") return "Βίντεο με επίπεδο φόντο: οι άκρες του σβήνουν απαλά μέσα στο χρώμα.";
  if (!playsOnApple(video)) return "Σε iPhone και Safari θα φαίνεται η φωτογραφία: λείπει το αρχείο .mov.";
  if (!playsElsewhere(video)) return "Σε Chrome, Edge και Firefox θα φαίνεται η φωτογραφία: λείπει το αρχείο .webm.";
  return null;
}

export function HeroVideoField({ photo, value, onChange }: { photo: string | null; value: unknown; onChange: (next: string[] | undefined) => void }) {
  const files = storedVideos(value);
  const videos = usePickableVideos();
  const upload = useMediaUpload();
  const knownPaths = useKnownMediaPaths();
  const id = useId();
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // The field as it is now: an upload answers after a moment, and an edit made meanwhile must not be written back as it
  // was. `null` once the field is gone, so a late answer writes nothing.
  const current = useRef<{ photo: string | null; files: string[]; onChange: typeof onChange } | null>(null);
  useEffect(() => {
    current.current = { photo, files, onChange };
  });
  useEffect(
    () => () => {
      current.current = null;
    },
    [],
  );

  /** `false` when the video found no place left. */
  function chooseVideo(path: string): boolean {
    const now = current.current;
    if (now === null || now.photo === null) return true;
    const next = withVideo(now.files, path);
    if (next) now.onChange(next);
    return next !== null;
  }

  async function uploadVideo(file: File | undefined) {
    if (fileInputRef.current) fileInputRef.current.value = "";
    if (!file || upload === null) return;
    setUploading(true);
    setProblem(null);
    try {
      const taken = knownPaths ?? new Set(videos.map((video) => video.path));
      let placed = true;
      const failure = await uploadVideoAndChoose(file, taken, upload, (path) => {
        placed = chooseVideo(path);
      });
      setProblem(failure ?? (placed ? null : ui(UPLOADED_NOT_CHOSEN)));
    } finally {
      setUploading(false);
    }
  }

  const headingId = `${id}-heading`;
  const helpId = `${id}-help`;
  const note = videoNote(files);
  const canAdd = photo !== null && files.length < HERO_VIDEO_MAX_FILES;
  return (
    <div className="field" role="group" aria-labelledby={headingId} aria-describedby={helpId} aria-busy={uploading}>
      <span id={headingId} className="field-label">
        {ui("Βίντεο (προαιρετικό)")}
      </span>
      <p id={helpId} className="field-desc">
        {ui(HELP)}
      </p>
      <HeroVideoFieldFiles files={files} onRemove={(path) => onChange(withoutVideo(files, path))} />
      {photo === null ? <p className="field-desc">{ui("Διαλέξτε πρώτα τη φωτογραφία: το βίντεο παίζει πάνω της.")}</p> : null}
      {canAdd ? (
        <HeroVideoFieldAdd
          files={files}
          videos={videos}
          canUpload={Boolean(upload)}
          uploading={uploading}
          fileInputRef={fileInputRef}
          onChoose={chooseVideo}
          onUpload={(file) => void uploadVideo(file)}
        />
      ) : null}
      {note && photo !== null ? <p className="field-desc">{ui(note)}</p> : null}
      <p className={problem ? "save-status save-status-error" : "visually-hidden"} role="status">
        {problem ?? ""}
      </p>
    </div>
  );
}

type PickableVideos = ReturnType<typeof usePickableVideos>;
type FileInputRef = RefObject<HTMLInputElement | null>;

/** The chosen files, one line each with its remove button. */
function HeroVideoFieldFiles({ files, onRemove }: { files: string[]; onRemove: (path: string) => void }) {
  return (
    <>
      {files.map((path) => (
        <div key={path} className="media-path-row">
          <span className="field-desc">{mediaFileName(path)}</span>
          <button type="button" className="button-ghost" aria-label={ui("Αφαίρεση βίντεο {name}", { name: mediaFileName(path) })} onClick={() => onRemove(path)}>
            <X aria-hidden />
          </button>
        </div>
      ))}
    </>
  );
}

/** The place for one more file: the list of videos already on the site and, when the site allows it, an upload. */
function HeroVideoFieldAdd({
  files,
  videos,
  canUpload,
  uploading,
  fileInputRef,
  onChoose,
  onUpload,
}: {
  files: string[];
  videos: PickableVideos;
  canUpload: boolean;
  uploading: boolean;
  fileInputRef: FileInputRef;
  onChoose: (path: string) => unknown;
  onUpload: (file: File | undefined) => void;
}) {
  return (
    <div className="media-path-row">
      <select className={`field-input ${fieldSizeClass("video", "select")}`} aria-label={ui("Επιλογή βίντεο…")} value="" onChange={(e) => onChoose(e.target.value)}>
        <option value="">{ui("Επιλογή βίντεο…")}</option>
        {videos
          .filter((video) => !files.includes(video.path))
          .map((video) => (
            <option key={video.path} value={video.path}>
              {pickCaption(video.path)}
            </option>
          ))}
      </select>
      {canUpload ? (
        <>
          <button type="button" className="button-ghost" disabled={uploading} onClick={() => fileInputRef.current?.click()}>
            {uploading ? ui("Μεταφόρτωση…") : ui("Ανέβασμα βίντεο")}
          </button>
          <input ref={fileInputRef} type="file" accept="video/webm,video/mp4,video/quicktime" hidden onChange={(e) => onUpload(e.target.files?.[0])} />
        </>
      ) : null}
    </div>
  );
}
