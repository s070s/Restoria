import { createElement, createRef } from "react";
import type { EditorHost } from "@/app/admin/host";
import type { PanelProps } from "@/app/admin/panels/panel-props";
import { SiteSettingsSheet } from "@/app/admin/panels/site-settings-sheet";
import type { Content } from "@/lib/schema";
import { editorHtml } from "./spec-harness";

const OWNER_HOST: EditorHost = { mode: "local", base: "/restoria/sites/dr-a", readOnly: false, siteName: null };

/**
 * «Ρυθμίσεις ιστότοπου» as the shell mounts it on the «Ιστότοπος» tab, for the tests that read the site settings'
 * markup: the sheet, not the old tab, as the server renders it, with every card open (UXF-14: the sheet opens one card at a
 * time, and these tests read all of them). `advanced` is «Δεδομένα JSON».
 */
export function siteSheetHtml(content: Content, { advanced = false, readOnly = false, host = OWNER_HOST, saveFailure = null as string | null } = {}): string {
  const noop = () => undefined;
  const props = {
    panes: { tab: "site", siteFocus: null, onSiteFocusHandled: noop, blockFocus: null, onBlockFocusHandled: noop, effectiveDevice: "desktop" },
    pages: {},
    siteMedia: { committedMedia: [], knownMediaPaths: new Set<string>(), uploadLocal: async () => [] },
    content,
    locale: "el",
    advanced,
    setAdvanced: noop,
    activeBlockId: null,
    setActiveBlockId: noop,
    openBlock: noop,
  } as unknown as PanelProps;
  const sheet = createElement(SiteSettingsSheet, { ...props, onClose: noop, notice: null, saveFailure, saveState: "clean", allCardsOpen: true, noticeActionRef: createRef<HTMLButtonElement>() });
  return editorHtml(sheet, {
    readOnly,
    host: { ...host, readOnly },
    setContent: noop,
    commit: noop,
    announce: noop,
    openSiteGroup: noop,
    dialogs: { confirm: async () => false, prompt: async () => null, typeToConfirm: async () => false },
  });
}
