"use client";

import { createContext, useContext } from "react";

/**
 * Whether this render is the editor's preview (plan 34, DESIGN §3.5 "Editor surface"). `/admin/preview` is
 * same-origin with every route that writes a site, so the tree it renders must not run third-party code,
 * post a form or call anyone: under the flag `CalBooking` and `TurnstileWidget` draw an inert placeholder and
 * load no script, and the forms hand the flag to `src/lib/submit.ts`, which then sends nothing.
 *
 * Only `PreviewApp` provides a value (`previewSurface()`, `src/app/admin/preview/surface.ts`), and with it the
 * placeholders' sentences, so they ship in the preview's bundle only. Everywhere else — every page of the built
 * site — the default `null` applies, so the public markup is exactly what it was.
 */
export interface EditorSurface {
  /** What `CalBooking` shows instead of the Cal.com widget. */
  booking: string;
  /** What `TurnstileWidget` shows instead of the Cloudflare challenge. */
  turnstile: string;
}

const EditorSurfaceContext = createContext<EditorSurface | null>(null);

export const EditorSurfaceProvider = EditorSurfaceContext.Provider;

/** Whether this render is the editor's preview. */
export function useEditorSurface(): boolean {
  return useContext(EditorSurfaceContext) !== null;
}

/** The preview's placeholder for a third-party widget, `null` on a public page — so it also answers whether this
 *  render is the preview, and a widget needs this one hook. */
export function useEditorPlaceholder(widget: keyof EditorSurface): string | null {
  return useContext(EditorSurfaceContext)?.[widget] ?? null;
}
