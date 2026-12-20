"use client";

import { useContext } from "react";
import { EnglishEnabledContext } from "@/app/admin/locale-context";
import { KitStyles } from "@/app/admin/ui-kit/kit-styles";
import { LOCALE_TAB_TEXT, localeTabName } from "@/lib/field-labels";
import type { Locale } from "@/lib/types";
import { textsSwitchWord } from "@/lib/task-bar-copy";
import { ui } from "@/lib/ui-text";
import { BAR_TEXTS_CLASS, TOOLBAR_TEXTS_CLASS } from "./shell-styles";

interface TextLanguageTabsProps {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /**
   * Where it is drawn: «bar» is the task bar's switch (from 1200 px); «toolbar» is the same switch in the toolbar row under
   * 1200 px, where the bar has no room (UXF-30). Both say «Κείμενα:» at every width (UXF2 V3-4). CSS shows exactly one of
   * them (`TASKBAR_TEXTS_IN_TOOLBAR_QUERY`).
   */
  place: "bar" | "toolbar";
}

/**
 * «ΕΛ | EN» of the site's texts (which half of each text is edited). Its group name «Γλώσσα κειμένων» is its accessible
 * name and tooltip in both places, so the Owner can tell it from «Γλώσσα επεξεργαστή» (the editor's own words).
 */
export function TextLanguageTabs({ locale, setLocale, place }: TextLanguageTabsProps) {
  // A Greek-only site has no second language to switch to (UXF2 V3-5).
  const englishShown = useContext(EnglishEnabledContext);
  if (!englishShown) return null;
  const inBar = place === "bar";
  const className = inBar ? `locale-tabs editor-wide-only ${BAR_TEXTS_CLASS}` : `locale-tabs ${TOOLBAR_TEXTS_CLASS}`;
  return (
    <div className={className} role="group" aria-label={ui("Γλώσσα κειμένων")} title={ui("Γλώσσα των κειμένων του ιστότοπου που επεξεργάζεστε")}>
      {/* Said on screen too (EDUX-008): this pair switches the site's texts being edited, «Γλώσσα επεξεργαστή» the editor's own. */}
      <span className="ui-language-name editor-texts-name" aria-hidden="true">
        {textsSwitchWord()}
      </span>
      <span className="kit-track">
        <KitStyles />
        {(["el", "en"] as const).map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={locale === option}
            aria-label={localeTabName(option, false)}
            className={locale === option ? "locale-tab locale-tab-active" : "locale-tab"}
            onClick={() => setLocale(option)}
          >
            {/* The name is in the interface language, like the button's inherited `lang`; only the letters are the option's own (UXF2 B7-14). */}
            <span lang={option}>{LOCALE_TAB_TEXT[option]}</span>
          </button>
        ))}
      </span>
    </div>
  );
}
