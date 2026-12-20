/**
 * The root layout of `/admin/preview` — the same-origin route the editor's iframe points at
 * (`src/app/admin/live-preview.tsx`). Next 16.4 stops a build with a page that has no root layout, and this route
 * needs its own document: it mirrors `src/app/[locale]/layout.tsx` exactly — the same `globals.css`, the same font
 * loaders (`src/generated/fonts.ts`, shared so they cannot drift — it is written from `theme.fonts` at
 * `predev`/`prebuild`, so a font change in a draft shows here only after publish) and the same `<html>`/`<body>`
 * classes, so the page inside looks like the page outside. `lang` starts as "el" and `PreviewApp` updates it from
 * each message's locale (a client effect — there is no request to read it from).
 */
import type { ReactNode } from "react";
import { UiLanguageProvider } from "@/app/admin/ui-language-provider";
import { fontClassNames } from "@/generated/fonts";
import { controlPlaneAccess } from "../../restoria/lib/access-gate";
import { applyStoredUiLanguage, UNREADABLE_SETTINGS } from "../../restoria/lib/editor-settings";
import "../../../globals.css";

/**
 * The preview's own chrome (the placeholders and notices `PreviewApp` draws) is in the editor's interface language:
 * the setting is read here like the dashboard's layout does, so the frame's first render needs no switch.
 */
export default async function AdminPreviewLayout({ children }: { children: ReactNode }) {
  // The gate first, like every control-plane page; an unreadable store keeps the default and never triggers adoption.
  const access = await controlPlaneAccess();
  const settings = access.ok ? await applyStoredUiLanguage().catch(() => UNREADABLE_SETTINGS) : UNREADABLE_SETTINGS;
  return (
    <html lang="el" className={`${fontClassNames} h-full`}>
      <head />
      <body className="flex min-h-full flex-col">
        <UiLanguageProvider language={settings.uiLanguage} stored={settings.stored}>
          {children}
        </UiLanguageProvider>
      </body>
    </html>
  );
}
