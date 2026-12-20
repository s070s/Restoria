"use client";

import type { Dispatch, SetStateAction } from "react";
import type { FinderTarget } from "@/lib/editor-finder";
import type { Content } from "@/lib/schema";
import type { Locale } from "@/lib/types";
import { ui } from "@/lib/ui-text";
import { EDITOR_TABS, SITE_GROUP_LABELS, type EditorTab, type SiteGroup } from "../editor-context";
import { invalidFieldPlace, type InvalidFieldTarget } from "../invalid-field";
import { openPageSettings } from "../panels/page-settings-state";
import type { OpenDialog } from "./shell-types";
import type { usePageSelection } from "./use-page-selection";
import type { usePanes } from "./use-panes";

interface NavigationOptions {
  panes: ReturnType<typeof usePanes>;
  pages: ReturnType<typeof usePageSelection>;
  content: Content;
  locale: Locale;
  setActiveBlockId: Dispatch<SetStateAction<string | null>>;
  setDialog: Dispatch<SetStateAction<OpenDialog>>;
  announce: (text: string) => void;
}

function isSiteGroup(id: string): id is SiteGroup {
  return Object.hasOwn(SITE_GROUP_LABELS, id);
}

/** The visible name of a card that is a former tab. */
function tabLabel(tab: EditorTab): string {
  return EDITOR_TABS.find((entry) => entry.id === tab)?.label ?? "";
}

/** The openers of the settings sheet's cards, of a block and of a page or section: each shows its place, puts the keyboard there and says the switch. */
function cardOpeners(
  panes: NavigationOptions["panes"],
  pages: NavigationOptions["pages"],
  setActiveBlockId: NavigationOptions["setActiveBlockId"],
  announce: NavigationOptions["announce"],
) {
  const { showTab, setSiteFocus, setBlockFocus } = panes;
  const { activePageSlug, choosePage, nextNonce, select } = pages;

  /** A group of the site's own data: the settings sheet at its card, with the card (or `field`) focused, and said. */
  function openSiteGroup(group: SiteGroup, field?: string) {
    showTab("site");
    setSiteFocus({ group, field, nonce: nextNonce() });
    announce(ui("Άνοιξαν οι «Ρυθμίσεις ιστότοπου», στην κάρτα «{group}».", { group: ui(SITE_GROUP_LABELS[group]) }));
  }

  /** A former tab's card (Στυλ, Πολυμέσα, Φόρμες, «Κοινές ενότητες»): the settings sheet at it, and said. */
  function openTabCard(tab: Exclude<EditorTab, "pages" | "site">) {
    showTab(tab);
    announce(ui("Άνοιξαν οι «Ρυθμίσεις ιστότοπου», στην κάρτα «{group}».", { group: ui(tabLabel(tab)) }));
  }

  /** Any card of the settings sheet, by its id (the command search, the toolbar). */
  function openCard(id: string) {
    if (isSiteGroup(id)) {
      openSiteGroup(id);
      return;
    }
    const tab = EDITOR_TABS.find((entry) => entry.id === id)?.id;
    if (tab && tab !== "pages" && tab !== "site") openTabCard(tab);
  }

  /** «Ρυθμίσεις ιστότοπου» from the toolbar: the sheet from its start (a modal dialog, which says itself). */
  function openSettings() {
    showTab("site");
  }

  /** The sheet closes: the page and its sections again. */
  function closeSettings() {
    showTab("pages");
  }

  /**
   * A synced block placement's «Άνοιγμα κοινής ενότητας»: the sheet's «Κοινές ενότητες» card on that block, whose button takes the focus
   * the pressed one had, and the switch said.
   */
  function openBlock(id: string) {
    setActiveBlockId(id);
    showTab("blocks");
    setBlockFocus({ nonce: nextNonce() });
    announce(ui("Άνοιξαν οι «Ρυθμίσεις ιστότοπου», στην κοινή ενότητα «{id}».", { id }));
  }

  /** Page `slug` (named `name`) with nothing selected — its own settings in the inspector — and the switch said. */
  function openPage(slug: string, name: string) {
    showTab("pages");
    choosePage(slug);
    openPageSettings(slug);
    announce(ui("Άνοιξαν οι ρυθμίσεις της σελίδας «{name}».", { name }));
  }

  /** Section `key` of page `slug`, selected, scrolled to in the preview, with its first field focused. */
  function openSection(slug: string, key: string) {
    showTab("pages");
    if (slug !== activePageSlug) choosePage(slug);
    select({ key, scroll: true, focus: true });
  }

  return { openSiteGroup, openTabCard, openCard, openSettings, closeSettings, openBlock, openPage, openSection };
}

/** The openers that lead to a field (a refused save, a search result, a link): each shows its place, puts the keyboard there and says the switch. */
function fieldOpeners(
  panes: NavigationOptions["panes"],
  pages: NavigationOptions["pages"],
  cards: ReturnType<typeof cardOpeners>,
  options: Pick<NavigationOptions, "content" | "locale" | "setDialog" | "announce">,
) {
  const { content, locale, setDialog, announce } = options;
  const { showTab, setFocusRequest } = panes;
  const { activePageSlug, choosePage, nextNonce, select } = pages;
  const { openSiteGroup, openTabCard, openCard, openBlock, openPage, openSection } = cards;

  /** «Μετάβαση» of a refused save: the place of the field the server named (`invalid-field.ts`). */
  function goToInvalidField(target: InvalidFieldTarget) {
    switch (target.kind) {
      case "section":
        showTab("pages");
        if (target.slug !== activePageSlug) choosePage(target.slug);
        select({ key: target.key, field: target.field, scroll: true, focus: true });
        return;
      case "page":
        openPage(target.slug, target.name);
        // A field of the page's own settings takes the focus once they show.
        if (target.field) setFocusRequest({ kind: "page-field", slug: target.slug, field: target.field, nonce: nextNonce() });
        return;
      case "site-group":
        openSiteGroup(target.group, target.field);
        return;
      case "tab":
        openCard(target.tab);
        return;
      case "block":
        openBlock(target.id);
        return;
    }
  }

  /** A command search result that leads somewhere: the search closes, and the editor goes there. */
  function chooseFound(target: FinderTarget) {
    setDialog(null);
    switch (target.kind) {
      case "page":
        openPage(target.slug, target.name);
        return;
      case "page-setting":
        openPage(target.slug, target.name);
        setFocusRequest({ kind: "page-field", slug: target.slug, field: target.field, nonce: nextNonce() });
        return;
      case "section":
        openSection(target.slug, target.key);
        return;
      case "site-group":
        openSiteGroup(target.group);
        return;
      case "setting":
        openSiteGroup(target.group, target.field);
        return;
      case "tab":
        openCard(target.tab);
        return;
    }
  }

  /** A «Μετάβαση» link's field (`?field=…`, plan 39 task 2a), opened the way a refused save's is. */
  function openLinkedField(path: readonly (string | number)[]) {
    const place = invalidFieldPlace(content, path, locale);
    if (place) goToInvalidField(place.target);
  }

  /** The contrast notice's «Άνοιγμα ρυθμίσεων»: the sheet's «Στυλ» card. */
  function showStyleTab() {
    openTabCard("style");
  }

  return { goToInvalidField, chooseFound, openLinkedField, showStyleTab };
}

/**
 * The ways to every place of the editor: a card of «Ρυθμίσεις ιστότοπου», a block, a page's own settings, a section —
 * from the command search, a notice's «Άνοιγμα ρυθμίσεων», a refused save's «Μετάβαση» and a dashboard link's field.
 * Each shows its place, puts the keyboard there and says the switch.
 */
export function useNavigation({ panes, pages, content, locale, setActiveBlockId, setDialog, announce }: NavigationOptions) {
  const cards = cardOpeners(panes, pages, setActiveBlockId, announce);
  const fields = fieldOpeners(panes, pages, cards, { content, locale, setDialog, announce });
  const { openSiteGroup, openCard, openSettings, closeSettings, openBlock } = cards;
  const { goToInvalidField, openLinkedField, chooseFound, showStyleTab } = fields;

  return { openSiteGroup, openCard, openSettings, closeSettings, openBlock, goToInvalidField, openLinkedField, chooseFound, showStyleTab };
}
