"use client";

import dynamic from "next/dynamic";
import type { Dispatch, SetStateAction } from "react";
import type { PaletteCommand } from "@/lib/command-search";
import type { Content } from "@/lib/schema";
import type { Page, SectionEntry } from "@/lib/section-ops";
import type { Locale } from "@/lib/types";
import type { CommitOptions } from "../editor-context";
import type { HostUrls } from "../host";
import type { GuideStep } from "./editor-menus";
import type { OpenDialog } from "./shell-types";
import type { useVersionHistory } from "./use-version-history";

const HistoryDialog = dynamic(() => import("../history-dialog"), { ssr: false });
const SectionCatalogue = dynamic(() => import("../panels/section-catalogue"), { ssr: false });
const HelpDialog = dynamic(() => import("../help-dialogs"), { ssr: false });
const VariationDialog = dynamic(() => import("../variation-dialog"), { ssr: false });
const CommandPalette = dynamic(() => import("../ui-kit/command-palette").then((module) => module.CommandPalette), { ssr: false });

/** The command search's placeholder: what the Owner may type. */
const PALETTE_PLACEHOLDER = "Γράψτε τι θέλετε: ανακοίνωση, ωράριο, δημοσίευση…";

interface ShellDialogsProps {
  dialog: OpenDialog;
  setDialog: Dispatch<SetStateAction<OpenDialog>>;
  mac: boolean;
  isPhone: boolean;
  readOnly: boolean;
  urls: HostUrls;
  /** When the site was last saved (the history list follows it), or null. */
  savedAt: number | null;
  versionHistory: ReturnType<typeof useVersionHistory>;
  content: Content;
  locale: Locale;
  activePage: Page | null;
  insertEntry: (at: number, entry: SectionEntry) => void;
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
  /** The command search's entries, built when it opens (`buildEditorCommands`). */
  paletteCommands: () => PaletteCommand[];
  /** The help's task list with the links of the commands that do each step (`guideSteps`), built when the help opens. */
  guideSteps: () => GuideStep[];
}

/** The editor frame's own dialogs, one at a time, each loaded with `next/dynamic` when it first opens. */
export function ShellDialogs({
  dialog,
  setDialog,
  mac,
  isPhone,
  readOnly,
  urls,
  savedAt,
  versionHistory,
  content,
  locale,
  activePage,
  insertEntry,
  commit,
  paletteCommands,
  guideSteps,
}: ShellDialogsProps) {
  const { handleLoadVersion, handleRestore } = versionHistory;
  // A command the search ran may have opened another dialog already: closing the search leaves that one open.
  const closePalette = () => setDialog((current) => (current?.kind === "palette" ? null : current));
  return (
    <>
      {dialog?.kind === "history" ? (
        <HistoryDialog
          historyUrl={urls.history}
          generation={savedAt ?? 0}
          onLoadVersion={handleLoadVersion}
          onRestore={handleRestore}
          readOnly={readOnly}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "insert" && activePage ? (
        <SectionCatalogue
          content={content}
          at={dialog.at}
          pageSlug={activePage.slug}
          onInsert={(entry: SectionEntry) => insertEntry(dialog.at, entry)}
          onClose={() => setDialog(null)}
        />
      ) : null}
      {dialog?.kind === "variation" ? <VariationDialog content={content} onApply={commit} onClose={() => setDialog(null)} /> : null}
      {dialog?.kind === "palette" ? (
        <CommandPalette commands={paletteCommands()} placeholder={PALETTE_PLACEHOLDER} onClose={closePalette} />
      ) : null}
      {dialog?.kind === "shortcuts" || dialog?.kind === "guide" || dialog?.kind === "json" ? (
        <HelpDialog
          kind={dialog.kind}
          mac={mac}
          phone={isPhone}
          content={content}
          steps={dialog.kind === "guide" ? guideSteps() : undefined}
          onClose={() => setDialog(null)}
        />
      ) : null}
    </>
  );
}
