"use client";

import { useCallback, useDeferredValue, useEffect, useMemo, useState, type Dispatch, type SetStateAction } from "react";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { findMissingMediaRefs } from "@/lib/media-refs";
import { describeRequestFailure, type DraftSaveFailureBody } from "@/lib/publish-status";
import type { Content } from "@/lib/schema";
import { loadFailureMessage, readJsonBody, type HostUrls } from "../host";
import { fetchWithinLimit } from "../local-request";
import type { UploadOutcome } from "../media-library";
import type { BlurPhoto, FetchYoutubeThumb } from "../media-context";

/** What `POST <base>/api/media` answers (DESIGN §3.3), `POST <base>/api/media/blur` and `POST <base>/api/media/youtube-thumb` with the file's `path`. */
type MediaAnswer = { ok?: boolean; media?: MediaLibraryEntry[]; path?: string };

/**
 * The route's own sentence (it already speaks the editor's interface language) for a failed YouTube still, which
 * `describeRequestFailure` would drop when it is not Greek. Not for a 403 (the gate's own wording), nor for a message that is data (JSON, braces).
 */
export function routeSentence(status: number, body: unknown): string | null {
  const routeMessage = (body as { error?: unknown; message?: unknown } | null)?.message;
  if (status === 403 || typeof routeMessage !== "string" || !routeMessage.trim() || /[{}[\]"]/.test(routeMessage)) return null;
  return routeMessage;
}

interface SiteMediaOptions {
  /** The media list the editor opened with. */
  media: MediaLibraryEntry[];
  urls: HostUrls;
  content: Content;
}

/** The two media routes that make a new file from an existing one (the blurred copy, the YouTube still); each answers the new list. */
function useMediaHelpers(urls: HostUrls, setCommittedMedia: Dispatch<SetStateAction<MediaLibraryEntry[]>>) {
  // `<base>/api/media/blur` (DRK1112): the editor's server makes the blurred copy of a photo and answers its path and the new list.
  const blurLocal = useCallback<BlurPhoto>(
    async (source, level) => {
      let res: Response;
      try {
        res = await fetchWithinLimit(`${urls.mediaUpload}/blur`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ source, level }) });
      } catch (error) {
        return { failure: error instanceof Error ? error.message : loadFailureMessage({ kind: "unavailable" }) };
      }
      const body = await readJsonBody(res);
      const answer = body as MediaAnswer | null;
      if (!res.ok || !answer?.ok || typeof answer.path !== "string" || !Array.isArray(answer.media)) {
        return { failure: describeRequestFailure(res.status, body as DraftSaveFailureBody | null) };
      }
      setCommittedMedia(answer.media);
      return { path: answer.path };
    },
    [urls.mediaUpload, setCommittedMedia],
  );

  // `<base>/api/media/youtube-thumb` (RS-VIDEO-THUMB): the editor's server keeps the still of a YouTube video in the media and answers its path and the new list.
  const youtubeThumbLocal = useCallback<FetchYoutubeThumb>(
    async (url) => {
      let res: Response;
      try {
        res = await fetchWithinLimit(`${urls.mediaUpload}/youtube-thumb`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ url }) });
      } catch (error) {
        return { failure: error instanceof Error ? error.message : loadFailureMessage({ kind: "unavailable" }) };
      }
      const body = await readJsonBody(res);
      const answer = body as MediaAnswer | null;
      if (!res.ok || !answer?.ok || typeof answer.path !== "string" || !Array.isArray(answer.media)) {
        const routeMessage = routeSentence(res.status, body);
        return { failure: routeMessage ?? describeRequestFailure(res.status, body as DraftSaveFailureBody | null) };
      }
      setCommittedMedia(answer.media);
      return { path: answer.path };
    },
    [urls.mediaUpload, setCommittedMedia],
  );

  return { blurLocal, youtubeThumbLocal };
}

/**
 * The editor's media (DESIGN §3.3): the site's files, the references the document has to files the site does not
 * have, and the upload that writes new files straight into the site's folder.
 */
export function useSiteMedia({ media, urls, content }: SiteMediaOptions) {
  const [committedMedia, setCommittedMedia] = useState(media);
  const knownMediaPaths = useMemo<ReadonlySet<string>>(() => new Set(committedMedia.map((entry) => entry.path)), [committedMedia]);
  // The whole document is walked for media references: on a deferred copy, so a keystroke is drawn first and the
  // walk follows when the editor is idle (audit 37, A-8).
  const deferredContent = useDeferredValue(content);
  const missingMedia = useMemo(() => findMissingMediaRefs(deferredContent, knownMediaPaths), [deferredContent, knownMediaPaths]);

  // The delete guard sees only the saved document, so this tab learns that another tab deleted a photo when it comes
  // back: the list is asked for again, and the missing-photo notice then names it (AUD-17-b-005).
  useEffect(() => {
    let current = true;
    async function refreshMedia(): Promise<void> {
      if (document.visibilityState === "hidden") return;
      try {
        const res = await fetchWithinLimit(urls.mediaUpload, { method: "GET" });
        const answer = (await readJsonBody(res)) as MediaAnswer | null;
        if (current && res.ok && answer?.ok && Array.isArray(answer.media)) setCommittedMedia(answer.media);
      } catch {
        // The list stays as it was.
      }
    }
    document.addEventListener("visibilitychange", refreshMedia);
    window.addEventListener("focus", refreshMedia);
    return () => {
      current = false;
      document.removeEventListener("visibilitychange", refreshMedia);
      window.removeEventListener("focus", refreshMedia);
    };
  }, [urls.mediaUpload]);

  const uploadLocal = useCallback(
    async (files: readonly { path: string; dataUrl: string }[]): Promise<UploadOutcome> => {
      // One file per request: the owner only ever meets the per-file rule, never the per-request size cap. A
      // failure therefore leaves the files before it written: the answer says how many.
      for (const [written, file] of files.entries()) {
        let res: Response;
        try {
          res = await fetchWithinLimit(urls.mediaUpload, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ files: [file] }) });
        } catch (error) {
          // The load screen's own sentence for a local server that does not answer, or answers too late.
          return { written, failure: error instanceof Error ? error.message : loadFailureMessage({ kind: "unavailable" }) };
        }
        const body = await readJsonBody(res);
        const answer = body as MediaAnswer | null;
        if (!res.ok || !answer?.ok || !Array.isArray(answer.media)) {
          return { written, failure: describeRequestFailure(res.status, body as DraftSaveFailureBody | null) };
        }
        setCommittedMedia(answer.media);
      }
      return { written: files.length, failure: null };
    },
    [urls.mediaUpload],
  );

  // `PATCH` and `DELETE <base>/api/media` (UXF-05), `POST <base>/api/media/restore` (UXF3-E): the failure's own sentence (a used photo names where it is used), or null when it worked.
  const changeLocal = useCallback(
    async (method: "PATCH" | "DELETE" | "POST", payload: object, url: string = urls.mediaUpload): Promise<string | null> => {
      let res: Response;
      try {
        res = await fetchWithinLimit(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      } catch (error) {
        return error instanceof Error ? error.message : loadFailureMessage({ kind: "unavailable" });
      }
      const body = await readJsonBody(res);
      const answer = body as MediaAnswer | null;
      if (!res.ok || !answer?.ok || !Array.isArray(answer.media)) {
        return routeSentence(res.status, body) ?? describeRequestFailure(res.status, body as DraftSaveFailureBody | null);
      }
      setCommittedMedia(answer.media);
      return null;
    },
    [urls.mediaUpload],
  );
  const renameLocal = useCallback((path: string, newPath: string) => changeLocal("PATCH", { path, newPath }), [changeLocal]);
  const deleteLocal = useCallback((path: string) => changeLocal("DELETE", { path }), [changeLocal]);
  const restoreLocal = useCallback((path: string) => changeLocal("POST", { path }, `${urls.mediaUpload}/restore`), [changeLocal, urls.mediaUpload]);

  const { blurLocal, youtubeThumbLocal } = useMediaHelpers(urls, setCommittedMedia);

  return { committedMedia, setCommittedMedia, knownMediaPaths, missingMedia, uploadLocal, renameLocal, deleteLocal, restoreLocal, blurLocal, youtubeThumbLocal };
}
