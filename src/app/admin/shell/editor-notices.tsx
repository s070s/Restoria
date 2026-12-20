"use client";

import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { mediaCountSentence, READ_ONLY_SENTENCE } from "@/lib/publish-status";
import { isRetriedFailure, retryCountdownSeconds, showsRetryLine, type SaveState } from "@/lib/save-policy";
import { withoutBlankPracticeRows } from "@/lib/editor-values";
import type { Content } from "@/lib/schema";
import type { Locale } from "@/lib/types";
import { TOAST_TITLES, toastPlace } from "@/lib/toast-rules";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "../ui-kit/kit-styles";
import { ToastIcon } from "../ui-kit/toast";
import { firstOpenLineShown, firstOpenLineWords, firstOpenStorageKey } from "@/lib/task-bar-copy";
import { type EditorApi, type SiteCommands } from "../host";
import { invalidFieldPlace } from "../invalid-field";
import type { PersistenceSnapshot } from "../use-persistence";
import { EDITOR_CONTENT_ID, type Notice } from "./shell-types";
import {
  BOTTOM_LAYERS_SELECTOR,
  boxContainsPoint,
  floatingNoticeFits,
  frameBoxToScreen,
  frameScale,
  noticeFloats,
  noticeFocusHoldHandlers,
  PREVIEW_BOTTOM_LAYERS_SELECTOR,
  type NoticeHoldSource,
  type ScreenBox,
} from "./use-notice";
import type { useNavigation } from "./use-navigation";
import type { usePublishGates } from "./use-publish-gates";
import { recoverySentence, type useSaveProblems } from "./use-save-problems";

interface EditorNoticesProps {
  readOnly: boolean;
  commands: SiteCommands | undefined;
  editorApi: EditorApi;
  content: Content;
  locale: Locale;
  save: PersistenceSnapshot<Content>;
  saveState: SaveState;
  /** The failed save's sentence, or null: said once: here, or in the footer of the full modal settings sheet (its bar is inert); computed once by the shell. */
  alertText: string | null;
  saveProblems: ReturnType<typeof useSaveProblems>;
  /** The paths the document names that the site has no file for. */
  missingMedia: readonly string[];
  gates: ReturnType<typeof usePublishGates>;
  navigation: ReturnType<typeof useNavigation>;
  shownNotice: Notice | null;
  /** Absent while the full modal settings sheet is open: its own copy of the notice has the button the keyboard reaches. */
  noticeActionRef?: RefObject<HTMLButtonElement | null>;
  /** «Δοκιμή τώρα»: the failed save is tried at once (`PersistenceController.retryNow`). */
  onRetryNow: () => void;
  /** `false` while the full modal settings sheet is open: its footer draws the retry line (the bar is inert behind it). */
  showRetryLine?: boolean;
  /** «×» of a floating notice: it goes at once. */
  onDismissNotice: () => void;
  /** The pointer or the keyboard is on (`true`) or has left (`false`) the floating notice: its 6 s wait while it is. */
  onHoldNotice: (source: NoticeHoldSource, held: boolean) => void;
}

/** Whether this browser has the site's first-open line dismissed (a browser that refuses storage shows it again next time). */
function readFirstOpenDismissed(siteKey: string | undefined): boolean {
  if (siteKey === undefined || typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(firstOpenStorageKey(siteKey)) === "1";
  } catch {
    return false;
  }
}

/** The site's first-open line (V3-7): whether it shows, and how it is dismissed (kept per site in this browser). */
function useFirstOpenLine(missing: SiteCommands["missing"]) {
  const siteKey = missing?.siteKey;
  // Read per site, so a shell that is handed another site asks again; the server reads "dismissed" (no storage), and the
  // count is not known on the first render either, so both sides draw no line at first.
  const storedDismissed = useMemo(() => readFirstOpenDismissed(siteKey), [siteKey]);
  const [dismissedKey, setDismissedKey] = useState<string | null>(null);
  const dismiss = () => {
    // The keyboard goes to the preview region instead of falling to the page when the line goes (as the float notice's ×).
    document.getElementById(EDITOR_CONTENT_ID)?.focus();
    if (siteKey === undefined) return;
    setDismissedKey(siteKey);
    try {
      window.localStorage.setItem(firstOpenStorageKey(siteKey), "1");
    } catch {
      // Storage disabled: the line stays away until the page is reloaded.
    }
  };
  const dismissed = storedDismissed || dismissedKey === siteKey;
  return { shown: firstOpenLineShown({ missingCount: missing?.count ?? null, sampleLeft: missing?.sampleLeft === true, dismissed }), dismiss };
}

/** One second: how often the countdown to the next automatic try redraws. */
const COUNTDOWN_TICK_MS = 1000;

/** «Νέα προσπάθεια σε N δευτ.»; keyed by `retryAt` so a new time is measured against a fresh clock, not one up to a second old. */
function RetryCountdown({ retryAt }: { retryAt: number }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), COUNTDOWN_TICK_MS);
    return () => window.clearInterval(timer);
  }, []);
  return <>{ui("Νέα προσπάθεια σε {seconds} δευτ.", { seconds: retryCountdownSeconds(retryAt, now) })} </>;
}

/** What changes a bottom layer: one added or removed, or shown, hidden or opened (a dock, a sheet, a tray, a dialog). */
const LAYER_CHANGES: MutationObserverInit = { childList: true, subtree: true, attributes: true, attributeFilter: ["hidden", "class", "open"] };
/** The live preview's frame inside the editor content. */
const PREVIEW_FRAME_SELECTOR = "iframe.live-preview-iframe";

/** The screen boxes of the drawn elements `selector` names in `root`. */
function drawnBoxes(root: ParentNode, selector: string): ScreenBox[] {
  return [...root.querySelectorAll(selector)].map((layer) => layer.getBoundingClientRect()).filter((box) => box.width > 0 && box.height > 0);
}

/** The preview frame's document, or null while it cannot be read (not loaded yet). */
function frameDocument(frame: HTMLIFrameElement): Document | null {
  try {
    return frame.contentDocument;
  } catch {
    return null;
  }
}

/** A box or point in the frame's px, on the screen. */
function frameToScreen(frame: HTMLIFrameElement, inner: ScreenBox): ScreenBox {
  const frameBox = frame.getBoundingClientRect();
  return frameBoxToScreen(frameBox, frameScale(frameBox.width, frame.offsetWidth), inner);
}

/** The preview page's own bottom controls on the screen; none while they sit at its top (`data-editor-controls-top`). */
function previewFrameLayers(preview: HTMLElement): ScreenBox[] {
  const frame = preview.querySelector<HTMLIFrameElement>(PREVIEW_FRAME_SELECTOR);
  const frameDoc = frame === null ? null : frameDocument(frame);
  if (frame === null || frameDoc === null) return [];
  if (frameDoc.documentElement.hasAttribute("data-editor-controls-top")) return [];
  return drawnBoxes(frameDoc, PREVIEW_BOTTOM_LAYERS_SELECTOR).map((box) => frameToScreen(frame, box));
}

/**
 * Puts the floating notice, a toast, at the preview's lower right, above the bottom layers over it (`toastPlace`), the
 * preview page's own bottom controls among them. Where it no longer fits, it is hidden and gives the keyboard back.
 */
function placeFloatingNotice(float: HTMLElement): void {
  const preview = document.getElementById(EDITOR_CONTENT_ID);
  if (preview === null) return;
  const previewBox = preview.getBoundingClientRect();
  const layers = [...drawnBoxes(document, BOTTOM_LAYERS_SELECTOR), ...previewFrameLayers(preview)];
  const corner = toastPlace(previewBox, layers, window.innerWidth, window.innerHeight);
  float.style.left = "";
  float.style.right = `${corner.right}px`;
  float.style.bottom = `${corner.bottom}px`;
  float.style.maxWidth = `${corner.maxWidth}px`;
  // The room is checked where the toast stands: its corner's column, not the whole width of the preview.
  const fits = floatingNoticeFits(corner, previewBox, float.offsetHeight, window.innerHeight);
  // `visibility` (a style, not a watched attribute): a hidden notice's buttons leave the Tab order.
  float.style.visibility = fits ? "" : "hidden";
  if (!fits && float.contains(document.activeElement)) preview.focus();
}

/** Follows whether the pointer is over the floating notice and says so on each change (`onChange`). */
function pointerOverFloat(float: HTMLElement, onChange: (inside: boolean) => void) {
  let inside = false;
  const at = (x: number, y: number) => {
    const shown = float.style.visibility !== "hidden";
    const now = shown && boxContainsPoint(float.getBoundingClientRect(), x, y);
    if (now === inside) return;
    inside = now;
    onChange(now);
  };
  return {
    at,
    onMove: (event: PointerEvent) => at(event.clientX, event.clientY),
    /** The pointer left the window (or the notice went): it is on the notice no more. */
    release: () => at(Number.NaN, Number.NaN),
  };
}

/** Watches the preview frame's page while it is loaded (again after each load): its layers' changes and its pointer. */
function watchPreviewFrame(frame: HTMLIFrameElement, schedule: () => void, pointer: ReturnType<typeof pointerOverFloat>): () => void {
  let detach = () => {};
  const attach = () => {
    detach();
    const frameDoc = frameDocument(frame);
    const view = frameDoc?.defaultView;
    if (!frameDoc || !view) {
      detach = () => {};
      return;
    }
    // The sentence lets the pointer through to the frame, so a pointer on it moves in the frame's page.
    const onFrameMove = (event: PointerEvent) => {
      const point = frameToScreen(frame, { left: event.clientX, right: event.clientX, top: event.clientY, bottom: event.clientY });
      pointer.at(point.left, point.top);
    };
    view.addEventListener("pointermove", onFrameMove, { passive: true });
    frameDoc.documentElement.addEventListener("mouseleave", pointer.release);
    const mutations = new MutationObserver(schedule);
    mutations.observe(frameDoc.documentElement, { ...LAYER_CHANGES, attributeFilter: ["hidden", "class", "open", "data-editor-controls-top"] });
    schedule();
    detach = () => {
      view.removeEventListener("pointermove", onFrameMove);
      frameDoc.documentElement.removeEventListener("mouseleave", pointer.release);
      mutations.disconnect();
    };
  };
  attach();
  frame.addEventListener("load", attach);
  return () => {
    frame.removeEventListener("load", attach);
    detach();
  };
}

/**
 * The floating notice's element, placed before it is painted and again (once per frame) when the window is resized or
 * scrolled (a phone's bars scroll away with the page), when the preview changes size (the inspector opening beside it)
 * and when a bottom layer comes, goes or opens, in the editor or in the preview's page. Its 6 s wait holds while the
 * pointer is over it, the sentence too, which lets clicks through (`onHoldNotice`).
 */
function useFloatingNoticePlace(floatingNotice: Notice | null, onHoldNotice: (source: NoticeHoldSource, held: boolean) => void) {
  const floatRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const float = floatRef.current;
    const preview = document.getElementById(EDITOR_CONTENT_ID);
    if (floatingNotice === null || float === null || preview === null) return;
    let frameRequest = 0;
    const place = () => placeFloatingNotice(float);
    const schedule = () => {
      if (frameRequest !== 0) return;
      frameRequest = window.requestAnimationFrame(() => {
        frameRequest = 0;
        place();
      });
    };
    place();
    const pointer = pointerOverFloat(float, (inside) => onHoldNotice("pointer", inside));
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("pointermove", pointer.onMove, { passive: true });
    document.documentElement.addEventListener("mouseleave", pointer.release);
    const resizes = new ResizeObserver(schedule);
    resizes.observe(preview);
    const mutations = new MutationObserver(schedule);
    mutations.observe(document.body, LAYER_CHANGES);
    const frame = preview.querySelector<HTMLIFrameElement>(PREVIEW_FRAME_SELECTOR);
    const unwatchFrame = frame === null ? () => {} : watchPreviewFrame(frame, schedule, pointer);
    return () => {
      window.cancelAnimationFrame(frameRequest);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("pointermove", pointer.onMove);
      document.documentElement.removeEventListener("mouseleave", pointer.release);
      resizes.disconnect();
      mutations.disconnect();
      unwatchFrame();
    };
  }, [floatingNotice, onHoldNotice]);
  return floatRef;
}

/** When `button` holds the keyboard as its line goes, hands it to the element `targetId` names (a no-op when there is none). */
export function handOverFocus(button: HTMLElement | null, targetId: string, doc: Pick<Document, "activeElement" | "getElementById">): void {
  if (button === null || doc.activeElement !== button) return;
  doc.getElementById(targetId)?.focus();
}

/**
 * The automatic retry of a failed save said out loud (UXF-18): when the next try runs, and «Δοκιμή τώρα». Outside the
 * alert on purpose, so the ticking number is not announced every second. While the try runs the line stays, the button
 * inert (`aria-disabled`, so the keyboard stays on it); when the line goes, a button that had the keyboard hands it to
 * the element `focusTargetId` names instead of dropping it on the page (the preview region; inside the full modal
 * settings sheet, where that region is inert, an element of the sheet).
 */
export function RetryLine({ retryAt, saving, onRetryNow, focusTargetId = EDITOR_CONTENT_ID }: { retryAt: number | null; saving: boolean; onRetryNow: () => void; focusTargetId?: string }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useLayoutEffect(
    () => () => handOverFocus(buttonRef.current, focusTargetId, document),
    [focusTargetId],
  );
  return (
    <p className="editor-notice">
      {saving ? <>{ui("Αποθήκευση…")} </> : retryAt === null ? null : <RetryCountdown key={retryAt} retryAt={retryAt} />}
      <button ref={buttonRef} type="button" className="button-ghost" aria-disabled={saving ? "true" : undefined} onClick={saving ? undefined : onRetryNow}>
        {ui("Δοκιμή τώρα")}
      </button>
    </p>
  );
}

type SaveProblems = ReturnType<typeof useSaveProblems>;
type RecoveryCopyValue = NonNullable<SaveProblems["recovery"]>;
type MissingCommand = NonNullable<SiteCommands["missing"]>;
type InvalidPlace = ReturnType<typeof invalidFieldPlace>;

/** The read-only line: why the site cannot be changed, and «attach» when the host offers it. */
function EditorNoticesReadOnly({ commands, editorApi }: { commands: SiteCommands | undefined; editorApi: EditorApi }) {
  return (
    <p className="editor-notice editor-notice-warn">
      {ui(READ_ONLY_SENTENCE)}
      {commands?.attach ? (
        // A linked folder can become an editable site that publishes to its own repository (plan 36).
        <button type="button" className="button-ghost" onClick={() => commands.attach?.run(editorApi)}>
          {commands.attach.label}
        </button>
      ) : null}
    </p>
  );
}

/** The recovery copy a failed save left in this browser: restore it or throw it away. */
function EditorNoticesRecovery({ recovery, recoverySavedAgain, restoreRecovery, discardRecovery }: { recovery: RecoveryCopyValue; recoverySavedAgain: boolean; restoreRecovery: (copy: RecoveryCopyValue) => unknown; discardRecovery: () => unknown }) {
  return (
    <p className="editor-notice editor-notice-warn">
      {recoverySentence(recovery, recoverySavedAgain)}
      <button type="button" className="button-ghost" onClick={() => restoreRecovery(recovery)}>
        {ui("Επαναφορά αλλαγών")}
      </button>
      <button type="button" className="button-ghost" onClick={discardRecovery}>
        {ui("Απόρριψη αλλαγών")}
      </button>
    </p>
  );
}

/** The rating's publish gate, with its way to the site settings. */
function EditorNoticesRating({ ratingIssue, sayPublishRefused, openSiteGroup }: { ratingIssue: string; sayPublishRefused: boolean; openSiteGroup: (group: "rating") => unknown }) {
  return (
    <p className="editor-notice editor-notice-warn">
      {sayPublishRefused ? ui("Η δημοσίευση δεν επιτρέπεται: {reason}", { reason: ui(ratingIssue) }) : ui(ratingIssue)}
      <button type="button" className="button-ghost" title={ui("Άνοιγμα στις Ρυθμίσεις ιστότοπου")} onClick={() => openSiteGroup("rating")}>
        {ui("Άνοιγμα ρυθμίσεων")}
      </button>
    </p>
  );
}

/** The redirects' publish gate, with its way to the advanced site settings. */
function EditorNoticesRedirects({ redirectIssue, sayPublishRefused, openSiteGroup }: { redirectIssue: string; sayPublishRefused: boolean; openSiteGroup: (group: "advanced") => unknown }) {
  return (
    <p className="editor-notice editor-notice-warn">
      {sayPublishRefused ? ui("Η δημοσίευση δεν επιτρέπεται: {reason}", { reason: ui(redirectIssue) }) : ui(redirectIssue)}
      <button type="button" className="button-ghost" title={ui("Άνοιγμα στις Ρυθμίσεις ιστότοπου")} onClick={() => openSiteGroup("advanced")}>
        {ui("Άνοιγμα ρυθμίσεων")}
      </button>
    </p>
  );
}

/** The first-open line of a site that still has its sample content. */
function EditorNoticesFirstOpen({ dismiss, missing, editorApi }: { dismiss: () => unknown; missing: MissingCommand; editorApi: EditorApi }) {
  return (
    <p className="editor-notice editor-notice-info">
      {firstOpenLineWords()}
      <button
        type="button"
        className="button-ghost"
        onClick={() => {
          dismiss();
          missing.open(editorApi);
        }}
      >
        {ui("Τι λείπει πριν τη δημοσίευση…")}
      </button>
      <button type="button" className="button-ghost" onClick={dismiss}>
        {ui("Κλείσιμο")}
      </button>
    </p>
  );
}

/** The last action's notice: a toast when it floats, a line in the bar's flow otherwise. */
function EditorNoticesLastNotice({ shownNotice, floatsNotice, noticeActionRef, onDismissNotice }: { shownNotice: Notice; floatsNotice: boolean; noticeActionRef: RefObject<HTMLButtonElement | null> | undefined; onDismissNotice: () => unknown }) {
  return (
    <p className={floatsNotice ? "editor-notice kit-toast" : `editor-notice editor-notice-${shownNotice.kind}`} data-tone={floatsNotice ? "ok" : undefined}>
      {/* The floating line is a toast (RS-UI-E01): «info» and «ok» are both a done action. A line in the bar's flow keeps its look. */}
      {floatsNotice ? (
        <>
          <ToastIcon tone="ok" />
          <span className="kit-toast-body">
            <strong className="kit-toast-title">{ui(TOAST_TITLES.ok)}</strong>
            <span className="kit-toast-text">{shownNotice.text}</span>
          </span>
        </>
      ) : (
        shownNotice.text
      )}
      {shownNotice.action ? (
        <button ref={noticeActionRef} type="button" className="button-ghost" onClick={shownNotice.action.run}>
          {ui(shownNotice.action.label)}
        </button>
      ) : null}
      {shownNotice.secondAction ? (
        <button type="button" className="button-ghost" onClick={shownNotice.secondAction.run}>
          {ui(shownNotice.secondAction.label)}
        </button>
      ) : null}
      {floatsNotice ? (
        <button
          type="button"
          className="button-ghost editor-notice-close"
          aria-label={ui("Κλείσιμο ειδοποίησης")}
          title={ui("Κλείσιμο ειδοποίησης")}
          onClick={() => {
            // The keyboard goes to the preview region instead of falling to the page when the line goes.
            document.getElementById(EDITOR_CONTENT_ID)?.focus();
            onDismissNotice();
          }}
        >
          ×
        </button>
      ) : null}
    </p>
  );
}

/** After a stale save: reload, or keep this tab's work as a new site. */
function EditorNoticesStaleActions({ reloadStale, commands, content, editorApi }: { reloadStale: () => unknown; commands: SiteCommands | undefined; content: Content; editorApi: EditorApi }) {
  return (
    <>
      {" "}
      <button type="button" className="button-ghost" onClick={reloadStale}>
        {ui("Φόρτωση ξανά")}
      </button>
      {commands?.saveAsCopy ? (
        <button type="button" className="button-ghost" onClick={() => commands.saveAsCopy?.(withoutBlankPracticeRows(content), editorApi)}>
          {ui("Αποθήκευση ως νέος ιστότοπος…")}
        </button>
      ) : null}
    </>
  );
}

/** The save alert: always in the page, so a new failure sentence is announced. */
function EditorNoticesAlert({ alertText, save, invalidPlace, stale, goToInvalidField, staleActions }: { alertText: string | null; save: PersistenceSnapshot<Content>; invalidPlace: InvalidPlace; stale: boolean; goToInvalidField: (target: NonNullable<InvalidPlace>["target"]) => unknown; staleActions: ReactNode }) {
  return (
    <p className={alertText ? "editor-notice editor-notice-error" : "visually-hidden"} role="alert">
      {alertText ?? ""}
      {/* Said once with the failure; the ticking number is below, outside the alert. */}
      {alertText && isRetriedFailure(save.failure) ? ` ${ui("Θα ξαναδοκιμάσει μόνος του.")}` : null}
      {invalidPlace ? (
        <>
          {ui(" Βρίσκεται {where}.", { where: invalidPlace.where })}
          <button type="button" className="button-ghost" onClick={() => goToInvalidField(invalidPlace.target)}>
            {ui("Μετάβαση στο πεδίο")}
          </button>
        </>
      ) : null}
      {stale ? staleActions : null}
    </p>
  );
}

/** The missing media: a live region with the count alone, and the list of paths. */
function EditorNoticesMissingMedia({ missingSentence, missingMedia }: { missingSentence: ReturnType<typeof mediaCountSentence>; missingMedia: readonly string[] }) {
  return (
    <>
      {/* The live region carries the count alone, so it speaks only when the count changes (p33-38 #2). */}
      <div className={missingSentence ? "editor-notice editor-notice-warn" : "visually-hidden"}>
        <p role="status">{missingSentence ?? ""}</p>
        {missingSentence ? (
          <details>
            <summary>{ui("Ποια αρχεία λείπουν")}</summary>
            <p>{ui("Στη θέση τους ο ιστότοπος δείχνει εικόνα «Η εικόνα λείπει», όχι σπασμένη εικόνα.")}</p>
            <ul className="plain-list">
              {missingMedia.map((path) => (
                <li key={path}>
                  <code>{path}</code>
                </li>
              ))}
            </ul>
          </details>
        ) : null}
      </div>
    </>
  );
}

/**
 * The notices under the bar (DESIGN §4.1/§4.6): the sticky lines, the save alert and the missing media, on every
 * layout and whether or not the sidebar shows.
 */
export function EditorNotices({
  readOnly,
  commands,
  editorApi,
  content,
  locale,
  save,
  saveState,
  alertText,
  saveProblems,
  missingMedia,
  gates,
  navigation,
  shownNotice,
  noticeActionRef,
  onRetryNow,
  showRetryLine = true,
  onDismissNotice,
  onHoldNotice,
}: EditorNoticesProps) {
  const { reloadStale, recovery, recoverySavedAgain, restoreRecovery, discardRecovery } = saveProblems;
  const { ratingIssue, translationIssue, redirectIssue, calBookingIssue, contrastWarning, sayPublishRefused } = gates;
  const { openSiteGroup, goToInvalidField, showStyleTab } = navigation;
  const firstOpen = useFirstOpenLine(commands?.missing);
  // One sticky line under the bar (DESIGN §4.1/§4.6), on every layout and whether or not the sidebar shows (a
  // phone showing the preview, «Πλαϊνή στήλη» off): the derived notices — read-only, the publish gates, missing
  // media — say why «Δημοσίευση» is off or what else is wrong wherever the operator is; then the last action's notice.
  const stickyNotices: ReactNode[] = [];
  if (readOnly) {
    stickyNotices.push(<EditorNoticesReadOnly key="readonly" commands={commands} editorApi={editorApi} />);
  }
  if (recovery) {
    stickyNotices.push(<EditorNoticesRecovery key="recovery" recovery={recovery} recoverySavedAgain={recoverySavedAgain} restoreRecovery={restoreRecovery} discardRecovery={discardRecovery} />);
  }
  if (ratingIssue) {
    stickyNotices.push(<EditorNoticesRating key="rating" ratingIssue={ratingIssue} sayPublishRefused={sayPublishRefused} openSiteGroup={openSiteGroup} />);
  }
  if (translationIssue) {
    // Derived like the rating's: the marks sit under the fields themselves, in whichever tab holds them.
    stickyNotices.push(
      <p key="translation-review" className="editor-notice editor-notice-warn">
        {sayPublishRefused ? ui("Η δημοσίευση δεν επιτρέπεται: {reason}", { reason: translationIssue }) : translationIssue}
        {commands?.missing ? (
          // The only list that names the fields; «Μετάβαση» there opens each one (UXF3-A, C2-01).
          <button type="button" className="button-ghost" onClick={() => commands.missing?.open(editorApi)}>
            {ui("Τι λείπει πριν τη δημοσίευση…")}
          </button>
        ) : null}
      </p>,
    );
  }
  if (redirectIssue) {
    // Derived, like the rating's: it shows wherever the operator is — the collision is as often made from the
    // Σελίδες tab (a page switched on, a new page at an address a redirect starts from) as in the list itself.
    stickyNotices.push(<EditorNoticesRedirects key="redirects" redirectIssue={redirectIssue} sayPublishRefused={sayPublishRefused} openSiteGroup={openSiteGroup} />);
  }
  if (calBookingIssue) {
    stickyNotices.push(
      <p key="cal-booking" className="editor-notice editor-notice-warn">
        {ui(calBookingIssue)}
      </p>,
    );
  }
  // THEME-14: a warning only (the publish list files it as one too), shown on any tab so the operator knows it
  // before choosing «Δημοσίευση»; the publish goes ahead.
  if (contrastWarning) {
    stickyNotices.push(
      <p key="contrast" className="editor-notice editor-notice-warn">
        {contrastWarning}
        <button
          type="button"
          className="button-ghost"
          onClick={showStyleTab}
          title={ui("Άνοιγμα της κάρτας Στυλ")}
        >
          {ui("Άνοιγμα ρυθμίσεων")}
        </button>
      </p>,
    );
  }
  // A site that still has its sample content points at «Τι λείπει» once, until it is closed (V3-7).
  if (!readOnly && firstOpen.shown && commands?.missing) {
    stickyNotices.push(<EditorNoticesFirstOpen key="first-open" dismiss={firstOpen.dismiss} missing={commands.missing} editorApi={editorApi} />);
  }
  // Failures speak once, as an alert (always in the page, so a new sentence is announced).
  // A refused value: where its field is, and the way there (B-3).
  const invalidPlace = alertText && save.invalidPath ? invalidFieldPlace(content, save.invalidPath, locale) : null;
  // Another tab saved first: reload, or keep this tab's work as a new site (A-6).
  const stale = saveState === "error" && save.failure === "stale";
  const floatsNotice = shownNotice !== null && noticeFloats(shownNotice);
  const floatRef = useFloatingNoticePlace(floatsNotice ? shownNotice : null, onHoldNotice);
  const noticeLine =
    shownNotice === null ? null : (
      <EditorNoticesLastNotice key="notice" shownNotice={shownNotice} floatsNotice={floatsNotice} noticeActionRef={noticeActionRef} onDismissNotice={onDismissNotice} />
    );
  // A notice that floats stands at the bottom of the preview, so the bar keeps its height (B3-14); the others stay in the flow.
  if (noticeLine && !floatsNotice) stickyNotices.push(noticeLine);
  const missingSentence = mediaCountSentence(missingMedia.length);

  return (
    <>
    <div className="editor-notices">
      {stickyNotices}
      <EditorNoticesAlert
        alertText={alertText}
        save={save}
        invalidPlace={invalidPlace}
        stale={stale}
        goToInvalidField={goToInvalidField}
        staleActions={<EditorNoticesStaleActions reloadStale={reloadStale} commands={commands} content={content} editorApi={editorApi} />}
      />
      {showRetryLine && showsRetryLine(save.failure, saveState) ? <RetryLine retryAt={save.retryAt} saving={saveState === "saving"} onRetryNow={onRetryNow} /> : null}
      <EditorNoticesMissingMedia missingSentence={missingSentence} missingMedia={missingMedia} />
    </div>
    {floatsNotice ? (
      <div ref={floatRef} className="editor-notices editor-notices-float" {...noticeFocusHoldHandlers(onHoldNotice)}>
        <KitStyles />
        {noticeLine}
      </div>
    ) : null}
    </>
  );
}
