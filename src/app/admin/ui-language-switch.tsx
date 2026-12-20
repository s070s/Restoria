"use client";

import { useEffect, useRef } from "react";
import { ADMIN_COLORS as P, LANGUAGE_PILL_MIN_WIDTH } from "@/lib/admin-palette";
import { localeTabName } from "@/lib/field-labels";
import { ui, UI_LANGUAGES, type UiLanguage } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { chooseUiLanguageReported } from "./choose-ui-language";
import { KitStyles } from "./ui-kit/kit-styles";

/**
 * «Γλώσσα επεξεργαστή: ΕΛ | EN» — the language of the editor's own menus, buttons and messages (plan 39 W3), in the editor's
 * bar and the dashboard's header. A shortcut to the editor's «Editor language» setting: it writes the same
 * setting (`chooseUiLanguage`, stored with the editor, the same in every browser); the page's `<html lang>`
 * follows it. A different control from the site-text language («Κείμενα», `locale-context.tsx`),
 * which picks the half of the site's texts that is edited: this one never changes the site.
 */

/** The visible name: not «Μενού» (the site's own menus, UXF-30), and not the site-text switch's «Κείμενα». */
const SWITCH_NAME = "Γλώσσα επεξεργαστή";
/** The group's accessible name. */
const SWITCH_LABEL = SWITCH_NAME;
const SWITCH_HINT = "Η γλώσσα των μενού και των κουμπιών του επεξεργαστή. Τα κείμενα του ιστότοπου δεν αλλάζουν.";

/** What each button shows: «ΕΛ» in Greek capitals and «EN» in Latin ones, in either interface language. */
const BUTTON_TEXT: Readonly<Record<UiLanguage, string>> = { el: "ΕΛ", en: "EN" };

/**
 * The language the switch was pressed for while it had the keyboard. The editor draws its frame again when the
 * language changes (`editor-shell.tsx`, the frame's `key`), so the pressed button is a new element: it takes the
 * focus back once that language is shown.
 */
let focusAfterSwitch: UiLanguage | null = null;

/** Outside the component: what to focus after the next switch (`null`: nothing, the pointer pressed it). */
function rememberFocus(language: UiLanguage | null) {
  focusAfterSwitch = language;
}

export function UiLanguageSwitch({ className, onSaved }: { className?: string; onSaved?: () => void }) {
  const language = useUiLanguage();
  const group = useRef<HTMLDivElement>(null);

  useEffect(() => {
    document.documentElement.lang = language;
  }, [language]);

  useEffect(() => {
    if (focusAfterSwitch !== language) return;
    rememberFocus(null);
    group.current?.querySelector<HTMLElement>(`[data-ui-language="${language}"]`)?.focus();
  });

  const choose = (option: UiLanguage) => {
    const hadFocus = group.current?.contains(document.activeElement) ?? false;
    rememberFocus(hadFocus ? option : null);
    void chooseUiLanguageReported(option, onSaved);
  };

  return (
    <div
      ref={group}
      role="group"
      aria-label={ui(SWITCH_LABEL)}
      title={ui(SWITCH_HINT)}
      className={className ? `ui-language-switch ${className}` : "ui-language-switch"}
    >
      <style href="ui-language-switch" precedence="default">
        {SWITCH_STYLES}
      </style>
      <span className="ui-language-name" aria-hidden="true">
        {ui(SWITCH_NAME)}:
      </span>
      <span className="kit-track">
        <KitStyles />
        {UI_LANGUAGES.map((option) => (
          <button
            key={option}
            type="button"
            aria-pressed={language === option}
            aria-label={localeTabName(option, false)}
            data-ui-language={option}
            className="ui-language-button"
            onClick={() => choose(option)}
          >
            {/* The name («EN — Αγγλικά») is in the interface language, like the button's inherited `lang`; only the letters are the option's own (UXF2 B7-14). */}
            <span lang={option}>{BUTTON_TEXT[option]}</span>
          </button>
        ))}
      </span>
    </div>
  );
}

const SWITCH_STYLES = `
.ui-language-switch { display: inline-flex; align-items: center; gap: 0.25rem; font-family: system-ui, -apple-system, sans-serif; }
.ui-language-name { font-size: 0.8125rem; color: ${P.muted}; }
.ui-language-button { font: inherit; font-size: 0.8125rem; min-width: ${LANGUAGE_PILL_MIN_WIDTH}; min-height: 28px; padding: 0.2rem 0.5rem; border: 1px solid ${P.border}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.ui-language-button:hover { background: ${P.surfaceAlt}; }
.ui-language-button[aria-pressed="true"], .ui-language-button[aria-pressed="true"]:hover { background: ${P.accentBg}; border-color: ${P.accent}; font-weight: 600; }
.ui-language-button:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; }
@media (pointer: coarse) { .ui-language-button { min-height: 44px; } }
`;
