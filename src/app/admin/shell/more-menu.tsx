"use client";

import { Ellipsis } from "lucide-react";
import { useEffect } from "react";
import type { UiLanguage } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { chooseUiLanguageReported } from "../choose-ui-language";
import { MenuButton } from "../menubar";
import { MORE_LABEL } from "../ui-kit/labels";
import { switchShownTheme, useShownDarkTheme } from "../ui-kit/theme-switch";
import { editorMenus, flattenMenus, preferenceItems, withPreferenceItems, type EditorMenuFacts } from "./editor-menus";
import { useMediaQuery } from "./frame-hooks";
import { TASKBAR_PREFERENCES_IN_MENU_QUERY } from "./shell-styles";

/**
 * Set when «Γλώσσα επεξεργαστή: ΕΛ / EN» was chosen here: the editor draws its labels again in the new language
 * (`editor-shell.tsx`, the parts keyed by the language), so the new «Περισσότερα» button takes the focus back once it shows.
 */
let focusAfterLanguageSwitch = false;

function chooseLanguageFromMenu(language: UiLanguage) {
  focusAfterLanguageSwitch = true;
  void chooseUiLanguageReported(language);
}

/**
 * «Περισσότερα» (plan 62 Phase 5, plan 64): the commands that have no control of their own, under the headings
 * Ιστότοπος · Προβολή · Βοήθεια (undo, the section commands, the device and the search are on screen and in Ctrl K;
 * the publishing commands are in the menu of the publish button). The items are built only while the menu is open (`MenuButton`'s lazy
 * form), so a keystroke elsewhere costs nothing here. Under 1600 px (the phone too) the task bar has no room for its
 * «Γλώσσα επεξεργαστή» and theme switches: they are listed here instead, after «Προβολή». The «Κείμενα» pills are never
 * listed: the bar holds them from 1200 px and the toolbar row under it.
 */
export function MoreMenu({ facts }: { facts: EditorMenuFacts }) {
  const preferencesInMenu = useMediaQuery(TASKBAR_PREFERENCES_IN_MENU_QUERY);
  const uiLanguage = useUiLanguage();
  const darkTheme = useShownDarkTheme();

  useEffect(() => {
    if (!focusAfterLanguageSwitch) return;
    focusAfterLanguageSwitch = false;
    document.querySelector<HTMLElement>("[data-more-menu]")?.focus();
  }, []);

  const items = () => {
    const menus = editorMenus(facts);
    if (!preferencesInMenu) return flattenMenus(menus);
    const preferences = preferenceItems({
      uiLanguage,
      setUiLanguage: chooseLanguageFromMenu,
      darkTheme,
      toggleTheme: () => switchShownTheme(darkTheme),
    });
    return flattenMenus(withPreferenceItems(menus, preferences));
  };

  return (
    <MenuButton label={MORE_LABEL} className="editor-icon-button" items={items} menuClassName="admin-menu-compact" triggerProps={{ "data-more-menu": "" }} tooltip>
      <Ellipsis aria-hidden="true" />
    </MenuButton>
  );
}
