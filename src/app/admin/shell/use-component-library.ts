"use client";

import { useState, type Dispatch, type SetStateAction } from "react";
import { isRecord } from "@/lib/is-record";
import type { MediaLibraryEntry } from "@/lib/media-library";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import type { CommitOptions, EditorLibrary } from "../editor-context";
import { isDraftResponse, readJsonBody, type EditorHost, type HostUrls, type SiteCommands } from "../host";
import type { PersistenceController } from "../use-persistence";
import type { Notice } from "./shell-types";

/** The component library's request did not start: this tab's work could not be saved first. */
const LIBRARY_NEEDS_SAVE = "Οι αλλαγές σας δεν αποθηκεύτηκαν ακόμη, οπότε η ενέργεια δεν έγινε. Αποθηκεύστε (Ctrl+S) και δοκιμάστε ξανά.";
/** The library's route saved the site, but the editor could not read it back. */
const LIBRARY_RELOAD_FAILED = "Η αλλαγή αποθηκεύτηκε, αλλά ο επεξεργαστής δεν μπόρεσε να τη φορτώσει. Ανανεώστε τη σελίδα (F5) πριν συνεχίσετε.";

/** Local: the saved site as `GET <draft>` answers it now (after a library route wrote it), or null. */
async function readSavedSite(draftUrl: string): Promise<{ base: Content; revision: number; siteId: string | undefined } | null> {
  try {
    const response = await fetch(draftUrl, { cache: "no-store" });
    const body = await readJsonBody(response);
    if (!response.ok || !isDraftResponse(body) || typeof body.revision !== "number") return null;
    return { base: body.base, revision: body.revision, siteId: body.siteId };
  } catch {
    return null;
  }
}

interface ComponentLibraryOptions {
  readOnly: boolean;
  urls: HostUrls;
  commands: SiteCommands | undefined;
  controller: PersistenceController<Content>;
  setCommittedMedia: Dispatch<SetStateAction<MediaLibraryEntry[]>>;
  setContentStep: (next: Content) => void;
  clearHistory: () => void;
  setNotice: Dispatch<SetStateAction<Notice | null>>;
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
}

/**
 * The component library (plan 42 phase 4): its routes save the site themselves, so this tab saves first and
 * then takes the document they wrote. Only on a writable local site whose host offers it (D9 a). Made once.
 */
export function useComponentLibrary({ readOnly, urls, commands, controller, setCommittedMedia, setContentStep, clearHistory, setNotice, commit }: ComponentLibraryOptions) {
  const [library] = useState<EditorLibrary | null>(() => {
    const libraryCommands = commands?.library;
    if (!libraryCommands || readOnly) return null;
    const refused = (message: string) => ({ ok: false as const, message: ui(message), code: null, details: null });
    return {
      commands: libraryCommands,
      async run(request, after) {
        if (!(await controller.flush())) return refused(LIBRARY_NEEDS_SAVE);
        const ifMatch = controller.savedRevision();
        if (!ifMatch) return refused(LIBRARY_NEEDS_SAVE);
        const result = await request(ifMatch);
        if (!result.ok) return result;
        // A component copied in brings its pictures: the media list follows at once (sale audit D10).
        const media = isRecord(result.value) ? result.value.media : undefined;
        if (Array.isArray(media)) setCommittedMedia(media as MediaLibraryEntry[]);
        const saved = await readSavedSite(urls.draft);
        if (!saved) return refused(LIBRARY_RELOAD_FAILED);
        controller.adoptSaved(saved.base, saved.revision, saved.siteId);
        // No service identifier joins the editor's sets (EDITOR-PANELS-02): the routes never touch the services, and
        // the saved document holds the ones typed this session, which keep following their names.
        // The route's change is no step «Αναίρεση» could take back: what it wrote is on disk already.
        setContentStep(saved.base);
        clearHistory();
        setNotice(null);
        const placed = after?.(saved.base, result.value);
        if (placed) commit(placed.doc, placed.text);
        return result;
      },
    };
  });
  return library;
}
