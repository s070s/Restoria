"use client";

import { ArrowLeft, Check, ChevronDown, CircleAlert, Loader, ListChecks, Lock, Megaphone, PenLine, Redo2, Search, Undo2, type LucideIcon } from "lucide-react";
import { useEffect, useId } from "react";
import { DASHBOARD_CRUMB } from "@/lib/editor-crumbs";
import { ariaKeyShortcuts, shortcutLabel } from "@/lib/editor-shortcuts";
import { saveStatusShortLabel, type SaveState } from "@/lib/save-policy";
import type { Content } from "@/lib/schema";
import { announcementChipText, announcementOnWords, missingBadgeShortWords, missingBadgeWords, publishClickTarget, publishFirstWords, undoLifetimeHint } from "@/lib/task-bar-copy";
import type { Locale } from "@/lib/types";
import { ui } from "@/lib/ui-text";
import { ADMIN_TITLE_ID } from "../AdminApp";
import { siteItemDisabled, type EditorApi, type SiteCommands, type SiteMenuItem } from "../host";
import { MenuButton } from "../menubar";
import { KeyCaps } from "../ui-kit/key-caps";
import { PUBLISH_OPTIONS_LABEL } from "../ui-kit/labels";
import { ThemeSwitch } from "../ui-kit/theme-switch";
import { Tooltip } from "../ui-kit/tooltip";
import { UiLanguageSwitch } from "../ui-language-switch";
import type { UndoStack } from "../undo-stack";
import { publishMenuItems, runPublish, type EditorMenuFacts } from "./editor-menus";
import { MoreMenu } from "./more-menu";
import { BAR_PREFERENCE_CLASS } from "./shell-styles";
import { TextLanguageTabs } from "./text-language-tabs";

/** The save status's icon, which stays when a narrow bar drops its words (they remain its tooltip and its text). */
const SAVE_STATE_ICONS: Readonly<Record<SaveState, LucideIcon>> = {
  clean: Check,
  dirty: PenLine,
  saving: Loader,
  error: CircleAlert,
  readonly: Lock,
};

/** Every state's short word is drawn, stacked in one cell, so a narrow bar's slot is as wide as the longest (CSS hides the others). */
const SAVE_STATES = Object.keys(SAVE_STATE_ICONS) as SaveState[];

/** The command field's words and its accessible name (the phone shows only its icon). */
export const COMMAND_FIELD_LABEL = "Τι θέλετε να αλλάξετε;";

/** Whether the site's announcement shows on the site (its switch is on). */
export function announcementIsOn(content: Content): boolean {
  return content.announcement?.enabled === true;
}

/** The task bar's «Δημοσίευση»: the host's first publishing item that publishes, or none. */
function publishItemOf(commands: SiteCommands | undefined): SiteMenuItem | null {
  return commands?.publishing?.find((item) => item.publishes === true) ?? null;
}

interface TaskBarProps {
  facts: EditorMenuFacts;
  mac: boolean;
  readOnly: boolean;
  commands: SiteCommands | undefined;
  editorApi: EditorApi;
  locale: Locale;
  setLocale: (locale: Locale) => void;
  /** The site's name: the page's one heading. */
  heading: string;
  statusId: string;
  statusText: string;
  saveState: SaveState;
  /** A version from the history is only looked at: the unsaved state is worded as a view, not as lost work. */
  previewing: boolean;
  undoStack: UndoStack<Content>;
  announcementOn: boolean;
  onOpenAnnouncement: () => void;
  onOpenPalette: () => void;
  /** A problem of the document blocks publishing (`usePublishGates`). */
  publishBlocked: boolean;
  /** Why, in one sentence (`usePublishGates`): the publish button's description while it is held back. */
  publishBlockedReason: string | null;
}

/**
 * The task bar's last button: «Δημοσίευση» on a site that publishes, with a «▾» menu beside it (status, restore a
 * version, offline, GitHub copy), «Διπλότυπο ιστότοπου…» on a read-only one.
 */
function PrimaryAction({ readOnly, commands, editorApi, publishBlocked, publishBlockedReason }: Pick<TaskBarProps, "readOnly" | "commands" | "editorApi" | "publishBlocked" | "publishBlockedReason">) {
  const reasonId = useId();
  if (readOnly && commands) {
    return (
      <button type="button" className="button-primary" onClick={() => commands.duplicateSite(editorApi)}>
        {ui("Διπλότυπο ιστότοπου…")}
      </button>
    );
  }
  const publish = publishItemOf(commands);
  if (!publish || readOnly) return null;
  const menuItems = () => publishMenuItems({ commands, editorApi, publishBlocked, publishBlockedReason });
  const missing = commands?.missing;
  // `aria-disabled`, not `disabled` (as the menu items): the button stays reachable by Tab and says why it does not run.
  const held = siteItemDisabled(publish, publishBlocked);
  const reason = held && publishBlocked ? publishBlockedReason : null;
  // While rows are missing a press opens «Τι λείπει» first (V3-7): the button keeps its label and look, its description says why.
  const goesToMissing = !held && missing !== undefined && publishClickTarget(missing.count) === "missing";
  const description = reason ?? (goesToMissing && missing.count !== null ? publishFirstWords(missing.count) : null);
  const onPublishClick = () => runPublish(publish, commands, editorApi);
  return (
    <>
      {/* «Τι λείπει πριν τη δημοσίευση»: how many rows stop a publish; it opens the list. */}
      {missing && missing.count !== null && missing.count > 0 ? (
        // The words are the button's name (a phone gets the short form); the full sentence is its tooltip (UXF-13).
        <button type="button" className="editor-missing-badge" data-missing-badge="" title={missing.badgeLabel} onClick={() => missing.open(editorApi)}>
          <ListChecks aria-hidden="true" />
          <span className="editor-missing-wide">{missingBadgeWords(missing.count)}</span>
          <span className="editor-missing-short">{missingBadgeShortWords(missing.count)}</span>
          {/* Under 920 px only the count shows; the short words stay the button's name. */}
          <span className="editor-missing-count" aria-hidden="true">
            {missing.count}
          </span>
        </button>
      ) : null}
      <div className="editor-publish-split">
        <button
          type="button"
          className="button-primary"
          data-publish=""
          aria-disabled={held ? "true" : undefined}
          aria-describedby={description ? reasonId : undefined}
          onClick={held ? undefined : onPublishClick}
          title={publish.phoneLabel ? ui(publish.label) : undefined}
        >
          {publish.phoneLabel ? (
            // A phone shows the short words (the full label pushed the button onto a third row); the label stays the name.
            <>
              <span className="editor-publish-words">{ui(publish.label)}</span>
              <span className="editor-publish-short" aria-hidden="true">
                {ui(publish.phoneLabel)}
              </span>
            </>
          ) : (
            ui(publish.label)
          )}
        </button>
        {description ? (
          <span id={reasonId} className="visually-hidden">
            {description}
          </span>
        ) : null}
        <MenuButton label={PUBLISH_OPTIONS_LABEL} className="button-primary editor-publish-more" items={menuItems} menuClassName="admin-menu-compact" triggerProps={{ "data-publish-menu": "" }}>
          <ChevronDown aria-hidden="true" />
        </MenuButton>
      </div>
    </>
  );
}

type TaskBarBackProps = Pick<TaskBarProps, "editorApi"> & { commands: NonNullable<TaskBarProps["commands"]> };

/** The way back to the dashboard. */
function TaskBarBack({ commands, editorApi }: TaskBarBackProps) {
  return (
    // A phone shows the way back in words (UXF-13); the wider bars keep the arrow, named by its tooltip.
    <Tooltip label={ui(DASHBOARD_CRUMB)}>
      <button type="button" className="editor-icon-button editor-back-button" aria-label={ui(DASHBOARD_CRUMB)} onClick={() => commands.close(editorApi)}>
        <ArrowLeft aria-hidden="true" />
        <span className="editor-back-word" aria-hidden="true">
          {ui(DASHBOARD_CRUMB)}
        </span>
      </button>
    </Tooltip>
  );
}

/** The command field «Τι θέλετε να αλλάξετε;» that opens the palette. */
function TaskBarCommandField({ mac, onOpenPalette }: Pick<TaskBarProps, "mac" | "onOpenPalette">) {
  return (
    <button
      type="button"
      className="editor-command-field"
      aria-label={ui(COMMAND_FIELD_LABEL)}
      aria-keyshortcuts={ariaKeyShortcuts("finder", mac)}
      aria-haspopup="dialog"
      title={`${ui(COMMAND_FIELD_LABEL)} (${shortcutLabel("finder", mac)})`}
      onClick={onOpenPalette}
    >
      <Search aria-hidden="true" />
      <span className="editor-command-text" aria-hidden="true">
        {ui(COMMAND_FIELD_LABEL)}
      </span>
      <KeyCaps shortcut={shortcutLabel("finder", mac)} />
    </button>
  );
}

/** The «Ανακοίνωση» pill. */
function TaskBarAnnouncePill({ announcementOn, announcementText, onOpenAnnouncement }: Pick<TaskBarProps, "announcementOn" | "onOpenAnnouncement"> & { announcementText: string }) {
  return (
    // Below 1800 px the chip shows only while the announcement is on (`data-on`), in words from 1024 px: a dot's colour is no state (UXF2 V3-4).
    <button type="button" className="editor-announce-pill" data-on={announcementOn} aria-label={announcementText} title={announcementText} data-announcement-pill="" onClick={onOpenAnnouncement}>
      <span className="editor-announce-dot" data-on={announcementOn} aria-hidden="true" />
      <Megaphone aria-hidden="true" />
      <span className="editor-pill-word" aria-hidden="true">
        {announcementText}
      </span>
      <span className="editor-pill-short" aria-hidden="true">
        {announcementOnWords()}
      </span>
    </button>
  );
}

type TaskBarUndoProps = Pick<TaskBarProps, "mac"> & { undoHintId: string; undo: () => unknown; redo: () => unknown; canUndo: boolean; canRedo: boolean };

/** Undo and redo, with how long undo lasts as their shared description. */
function TaskBarUndoGroup({ mac, undoHintId, undo, redo, canUndo, canRedo }: TaskBarUndoProps) {
  return (
    <div className="editor-bar-group">
      {/* Labelled icon buttons at every width (words beside them made the bar overflow): the tooltip, on hover and on focus, names them with their keys; how long undo lasts is read through the description. */}
      <Tooltip label={ui("Αναίρεση")} shortcut={shortcutLabel("undo", mac)}>
        <button type="button" className="button-quiet editor-undo-button" aria-label={ui("Αναίρεση")} aria-describedby={undoHintId} onClick={undo} disabled={!canUndo} aria-keyshortcuts={ariaKeyShortcuts("undo", mac)}>
          <Undo2 aria-hidden="true" />
        </button>
      </Tooltip>
      <Tooltip label={ui("Επανάληψη")} shortcut={shortcutLabel("redo", mac)}>
        <button type="button" className="button-quiet editor-undo-button" aria-label={ui("Επανάληψη")} aria-describedby={undoHintId} onClick={redo} disabled={!canRedo} aria-keyshortcuts={ariaKeyShortcuts("redo", mac)}>
          <Redo2 aria-hidden="true" />
        </button>
      </Tooltip>
      <span id={undoHintId} className="visually-hidden">
        {undoLifetimeHint()}
      </span>
    </div>
  );
}

/** The save status: a live region with the sentence, the icon and the short words of a narrow bar. */
function TaskBarStatus({ statusId, statusText, saveState, previewing }: Pick<TaskBarProps, "statusId" | "statusText" | "saveState" | "previewing">) {
  const SaveIcon = SAVE_STATE_ICONS[saveState];
  return (
    // A live region (UXF-13): a screen reader hears the status change; atomic, so it reads the whole sentence.
    <p id={statusId} className="editor-status" role="status" aria-atomic="true" data-save-state={saveState} title={statusText}>
      <SaveIcon aria-hidden="true" />
      <span className="editor-status-words">{statusText}</span>
      {/* A narrow bar keeps one short word (UX-028); the sentence above stays the status's text for a screen reader. */}
      <span className="editor-status-shorts" aria-hidden="true">
        {SAVE_STATES.map((state) => (
          <span key={state} className="editor-status-short" data-short-state={state} data-current={state === saveState}>
            {saveStatusShortLabel(state, { previewing })}
          </span>
        ))}
      </span>
    </p>
  );
}

/**
 * The task bar (plan 62 Phase 5, option B): ← «Οι ιστότοποί μου», the site's name (the page's `<h1>`), the command
 * field «Τι θέλετε να αλλάξετε;» (Ctrl K), the «Ανακοίνωση» pill (below 1800 px only while it is on), ↶ ↷, the save status, the languages and the theme,
 * «Περισσότερα» and the primary «Δημοσίευση».
 */
export function TaskBar(props: TaskBarProps) {
  const { facts, mac, readOnly, commands, editorApi, locale, setLocale, heading, statusId, statusText, saveState, previewing, undoStack } = props;
  const { announcementOn, onOpenAnnouncement, onOpenPalette, publishBlocked, publishBlockedReason } = props;
  const { undo, redo, canUndo, canRedo } = undoStack;
  // «Τι λείπει πριν τη δημοσίευση» reads the saved file: its count is read again whenever the draft is saved (and once
  // the editor has loaded).
  const refreshMissing = commands?.missing?.refresh;
  useEffect(() => {
    if (saveState === "clean") refreshMissing?.();
  }, [saveState, refreshMissing]);
  const announcementText = announcementChipText(announcementOn);
  const undoHintId = useId();
  return (
    <div className="editor-taskbar">
      {commands ? <TaskBarBack commands={commands} editorApi={editorApi} /> : null}
      <h1 id={ADMIN_TITLE_ID} className="editor-title" tabIndex={-1} aria-describedby={statusId} title={heading}>
        {heading}
      </h1>
      <TaskBarCommandField mac={mac} onOpenPalette={onOpenPalette} />
      <TaskBarAnnouncePill announcementOn={announcementOn} announcementText={announcementText} onOpenAnnouncement={onOpenAnnouncement} />
      <TaskBarUndoGroup mac={mac} undoHintId={undoHintId} undo={undo} redo={redo} canUndo={canUndo} canRedo={canRedo} />
      <TaskBarStatus statusId={statusId} statusText={statusText} saveState={saveState} previewing={previewing} />
      <TextLanguageTabs locale={locale} setLocale={setLocale} place="bar" />
      <UiLanguageSwitch className={BAR_PREFERENCE_CLASS} />
      <ThemeSwitch className={BAR_PREFERENCE_CLASS} />
      <MoreMenu facts={facts} />
      <PrimaryAction readOnly={readOnly} commands={commands} editorApi={editorApi} publishBlocked={publishBlocked} publishBlockedReason={publishBlockedReason} />
    </div>
  );
}
