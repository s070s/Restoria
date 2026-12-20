import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { PreviewContent } from "@/app/admin/preview/PreviewApp";
import {
  PREVIEW_CONTENT,
  type PreviewContentMessage,
  type PreviewEditorState,
  type PreviewSelectMessage,
} from "@/app/admin/preview/protocol";
import type { Content } from "@/lib/schema";

/**
 * Renders what the `/admin/preview` frame draws for one content message (`PreviewContent`), in node, for the
 * canvas tests (`preview-canvas.test.ts`, `editor-surface.test.ts`). The site's client chrome needs a stub app
 * router (next-intl's `useRouter`) and a pathname, as in `navbar-golden.test.ts`. The preview's intl provider
 * sets no time zone (the browser's own applies there), so next-intl's one console complaint about it is
 * muted while rendering.
 */

export const TEST_EDITOR: PreviewEditorState = {
  editable: true,
  showOutlines: false,
  scale: 1,
  keys: [],
  inlineFields: {},
  mediaFields: {},
  emptyHints: {},
};

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

export function renderPreview(
  content: Content,
  slug: string,
  options: { editor?: Partial<PreviewEditorState>; selection?: PreviewSelectMessage | null } = {},
): string {
  const message: PreviewContentMessage = {
    source: PREVIEW_CONTENT,
    content,
    activePageSlug: slug,
    locale: "el",
    stagedMedia: {},
    mediaBase: null,
    publicBase: null,
    liveFonts: false,
    editor: { ...TEST_EDITOR, ...options.editor },
  };
  const tree = createElement(
    AppRouterContext.Provider,
    { value: router as never },
    createElement(
      PathnameContext.Provider,
      { value: `/el/${slug}` },
      createElement(PreviewContent, {
        message,
        selection: options.selection ?? null,
        epochs: {},
        editing: { current: null },
        canvasKeys: { current: null },
      }),
    ),
  );
  const error = console.error;
  console.error = (...args: unknown[]) => {
    if (String((args[0] as { code?: string })?.code ?? args[0]).includes("ENVIRONMENT_FALLBACK")) return;
    error(...args);
  };
  try {
    return renderToStaticMarkup(tree);
  } finally {
    console.error = error;
  }
}
