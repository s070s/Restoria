"use client";

import { useEffect, type ReactNode } from "react";
import { followUiLanguageChanges, initUiLanguage, type UiLanguage } from "@/lib/ui-text";
import { ENGLISH } from "@/lib/ui-text/english";
import { adoptLegacyUiLanguage } from "@/lib/ui-text/ui-language-setting";

/**
 * Puts the page in the editor's interface language before anything under it draws (plan RS-EDITOR-EN): the
 * layouts of the control plane read the stored setting on the server and hand it down as `language`, so the
 * server's page and the browser's first render both show it — no Greek flash, no switch after hydration. It imports
 * the English entries up front, which is why only the control plane's layouts (never a site's pages) use it.
 *
 * After hydration it follows a choice made in another tab or the preview's frame, and, while the setting was never
 * stored (`stored` false), adopts this browser's old choice once (`adoptLegacyUiLanguage`).
 */
export function UiLanguageProvider({ language, stored, children }: { language: UiLanguage; stored: boolean; children: ReactNode }) {
  initUiLanguage(language, ENGLISH);

  useEffect(() => {
    followUiLanguageChanges();
    void adoptLegacyUiLanguage(stored);
  }, [stored]);

  return children;
}
