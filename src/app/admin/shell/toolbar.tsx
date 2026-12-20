"use client";

import { ListTree, Settings } from "lucide-react";
import { useRef, type ReactNode } from "react";
import type { Locale } from "@/lib/types";
import { ui } from "@/lib/ui-text";
import { DeviceSwitch } from "../ui-kit/device-switch";
import { OUTLINE_LABEL, SITE_SETTINGS_LABEL, SITE_SETTINGS_SHORT_LABEL } from "../ui-kit/labels";
import { Popover } from "../ui-kit/popover";
import { TextLanguageTabs } from "./text-language-tabs";
import { useTipDismiss } from "./use-tip-dismiss";

export { SITE_SETTINGS_LABEL };

interface ToolbarProps {
  /** The page tabs (`PageTabs`): the pages, «+ Νέα σελίδα» and «Ενέργειες σελίδας: …». */
  pageTabs: ReactNode;
  /** The outline popover's body (`OutlinePopoverBody`), drawn only while it is open. */
  outline: (close: () => void) => ReactNode;
  outlineOpen: boolean;
  setOutlineOpen: (open: boolean) => void;
  onOpenSettings: () => void;
  /** The site-text language: its two pills sit here under 1200 px, where the task bar has no room for them (UXF-30). */
  locale: Locale;
  setLocale: (locale: Locale) => void;
}

/**
 * The toolbar under the task bar (plan 62 Phase 5): the page tabs, the one device switch, «Ενότητες» (the sections of
 * the page in a popover: order, actions, «+ Προσθήκη ενότητας») and «Ρυθμίσεις ιστότοπου» (the settings sheet); under
 * 1200 px also the «Κείμενα: ΕΛ EN» switch of the site's texts (drawn here, outside the page tabs, shown by `shell-styles.ts`).
 * The two tools keep their words from 600 px («Ρυθμίσεις» below 1200 px); under it they are icons whose tip Esc hides.
 */
export function Toolbar({ pageTabs, outline, outlineOpen, setOutlineOpen, onOpenSettings, locale, setLocale }: ToolbarProps) {
  const outlineButton = useRef<HTMLButtonElement>(null);
  const closeOutline = () => setOutlineOpen(false);
  const outlineTip = useTipDismiss();
  const settingsTip = useTipDismiss();
  return (
    <div className="editor-toolbar">
      {pageTabs}
      <div className="editor-toolbar-tools">
        <TextLanguageTabs locale={locale} setLocale={setLocale} place="toolbar" />
        <DeviceSwitch place="toolbar" />
        <span className="editor-outline-anchor">
          <button
            ref={outlineButton}
            type="button"
            className="editor-tool"
            aria-expanded={outlineOpen}
            aria-haspopup="dialog"
            data-outline-button=""
            onClick={() => setOutlineOpen(!outlineOpen)}
            {...outlineTip}
          >
            <ListTree aria-hidden="true" />
            <span className="editor-tool-word">{ui(OUTLINE_LABEL)}</span>
          </button>
          <Popover anchorRef={outlineButton} open={outlineOpen} onClose={closeOutline} label={OUTLINE_LABEL}>
            {outlineOpen ? outline(closeOutline) : null}
          </Popover>
        </span>
        <button type="button" className="editor-tool" aria-haspopup="dialog" data-site-settings-button="" onClick={onOpenSettings} {...settingsTip}>
          <Settings aria-hidden="true" />
          <span className="editor-tool-word editor-tool-word-long">{ui(SITE_SETTINGS_LABEL)}</span>
          <span className="editor-tool-short" aria-hidden="true">
            {ui(SITE_SETTINGS_SHORT_LABEL)}
          </span>
        </button>
      </div>
    </div>
  );
}
