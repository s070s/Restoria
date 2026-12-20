"use client";

import { useEffect, useState } from "react";
import { PreviewApp } from "@/app/admin/preview/PreviewApp";
import { PREVIEW_CONTENT, PREVIEW_LOCALE, PREVIEW_NAVIGATE, PREVIEW_READY, type PreviewContentMessage, type PreviewEditorState } from "@/app/admin/preview/protocol";
import type { EditorLocale } from "@/app/admin/locale-context";
import type { MediaDimensionsMap } from "@/lib/media-optimize";
import { readChildMessage } from "@/lib/preview-messages";
import type { Content } from "@/lib/schema";

/**
 * A local site drawn as its visitors see it, with no editor around it (plan 39 task 6: what «Δείγμα ιστότοπου»
 * photographs and saves offline). It is the editor's own preview (`PreviewApp`, the same drawing as the editor's
 * canvas) as the whole page: this window is its own parent, so the preview's «ready» and its links come back here,
 * and the content goes to it with `postMessage`. Read-only: nothing is edited or saved.
 */

/** Nothing to edit: no outlines, no toolbar, no empty-section cards. */
const VIEW_EDITOR: PreviewEditorState = { editable: false, showOutlines: false, scale: 1, keys: [], inlineFields: {}, mediaFields: {}, emptyHints: {} };

export function SiteView({ content, mediaSizes, mediaBase, publicBase }: { content: Content; mediaSizes: MediaDimensionsMap; mediaBase: string | null; publicBase: string | null }) {
  const [page, setPage] = useState<string | undefined>(undefined);
  const [locale, setLocale] = useState<EditorLocale>("el");

  useEffect(() => {
    const origin = window.location.origin;
    const message: PreviewContentMessage = {
      source: PREVIEW_CONTENT,
      content,
      activePageSlug: page,
      locale,
      stagedMedia: {},
      mediaSizes,
      mediaBase,
      publicBase,
      liveFonts: true,
      editor: VIEW_EDITOR,
    };
    function onMessage(event: MessageEvent) {
      if (event.origin !== origin || event.source !== window) return;
      const data = readChildMessage(event.data);
      if (data?.source === PREVIEW_READY) window.postMessage(message, origin);
      else if (data?.source === PREVIEW_NAVIGATE) setPage(data.slug);
      else if (data?.source === PREVIEW_LOCALE) setLocale(data.locale);
    }
    window.addEventListener("message", onMessage);
    // The preview's listener is a child's, so it is already attached: the first page goes at once.
    window.postMessage(message, origin);
    return () => window.removeEventListener("message", onMessage);
  }, [content, mediaSizes, mediaBase, publicBase, page, locale]);

  // The control plane's body carries the editor's ink, page colour and font inline, which beat the site's body rule;
  // the site is drawn in its own (AUD-12-f-002).
  return (
    <div className="min-h-svh bg-background text-foreground font-sans antialiased">
      <PreviewApp />
    </div>
  );
}
