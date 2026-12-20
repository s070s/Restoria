"use client";

import { NextIntlClientProvider } from "next-intl";
import {
  Component,
  createContext,
  type Dispatch,
  type ErrorInfo,
  type ReactNode,
  type RefObject,
  type SetStateAction,
  lazy,
  memo,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  Suspense,
} from "react";
import { SiteShell } from "@/components/layout/site-shell";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { bandPositions, hasSectionRenderer, lastBandPosition, pageDrawsMap, PopupDialogs, renderSection, sectionPopups, withSectionBand, type SectionEditorMarks } from "@/components/sections";
import { AnimationPlays, AnimationRuntime } from "@/components/shared/animation-runtime-lazy";
import { openPopup, popupForLink } from "@/components/shared/popup-links";
import { needsAnimationPlays, needsAnimationRuntime, sectionWrapperMotion } from "@/lib/animation/resolve";
import { ANIMATION_EVENT } from "@/lib/animation/runtime-rules";
import { EditorSurfaceProvider } from "@/components/shared/editor-surface";
import { sectionLockReason } from "@/lib/section-guards";
import { L, resolveLocale, resolveSectionEntry, visibleSectionIndices, type ResolvedSection } from "@/lib/content-resolve";
import { areaShortcut, editorShortcut, isApplePlatform, shortcutAction, shortcutContext, shortcutWaitsForInlineCommit } from "@/lib/editor-shortcuts";
import { FONT_ROLE_VARIABLES } from "@/lib/fonts-codegen";
import { bundledFontsCss, fontVariables, googleFontsHref, LIVE_BUNDLED_FONTS_ID, LIVE_FONTS_LINK_ID } from "@/lib/fonts-live";
import {
  matchMediaTargets,
  matchTextTargets,
  mediaTargets,
  textTargets,
  type MediaTarget,
  type TextTarget,
} from "@/lib/inline-fields";
import { elementTypeLabel } from "@/lib/freeform-canvas";
import { freeformElementCss } from "@/lib/layout-breakpoints";
import { DEFAULT_MOBILE_MENU } from "@/lib/mobile-layout";
import { MOTION_ATTRIBUTE, resolveMotionLevel } from "@/lib/motion";
import { bandFrameClass, HERO_SECTION_TYPE, isSectionBuiltPage, legalBandFrame, pageFrameClass, type BandFrame } from "@/lib/page-rules";
import { resolveSectionBackground } from "@/lib/section-look";
import { servicePath } from "@/lib/service-pages";
import { FIELD_ITEM_ATTRIBUTE, isCarouselControl, pickedItemIndex, SLIDE_SELECTOR } from "@/lib/preview-items";
import { editorLinkAction, leavesClickToPage } from "@/lib/preview-links";
import { visibleStepTarget } from "@/lib/outline-dnd";
import { readParentMessage } from "@/lib/preview-messages";
import { clickPick, repeatUntilAnswered } from "@/lib/preview-post";
import { sameSiteContext, shareEqual } from "@/lib/preview-reuse";
import { createReaders, type Readers } from "@/lib/readers";
import type { Content } from "@/lib/schema";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import { editableWords } from "@/lib/parts/builder-edits";
import { PART_TARGET_PREFIX, partTargets } from "@/lib/parts/preview-targets";
import type { Part } from "@/lib/parts/schema";
import { childrenOf, findPart, findRow, isFreeGrid, storedRoot } from "@/lib/parts/tree-edit";
import { SECTION_TYPE_SET, sectionTypeLabel } from "@/lib/section-types";
import type { Locale } from "@/lib/types";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";
import { ui } from "@/lib/ui-text";
import type { EditorLocale } from "../locale-context";
import { EditorImage } from "../editor-image";
import { CANVAS_ATTRIBUTE, clickEndsDrag, type CanvasKeyHandler, type FreeformTarget } from "./freeform-canvas";
import { clickEndsPartDrag, partAt, wordsElement, type PartsKeyHandler, type PartsSection, type PartsSelection } from "./parts-layer";
import { PreviewContentCanvas } from "./PreviewApp-parts";
import {
  CanvasContext,
  EDITOR_CHROME,
  EmptyPageCard,
  INLINE_ATTRIBUTE,
  FrameNotice,
  LINK_NOTICE,
  SectionSlot,
  slotElement,
  toParent,
  type CanvasState,
  type SelectedToolbar,
} from "./preview-overlay";
import {
  PREVIEW_ACTION,
  PREVIEW_CONTENT,
  PREVIEW_HEIGHT,
  PREVIEW_KEY,
  PREVIEW_LOCALE,
  PREVIEW_NAVIGATE,
  PREVIEW_PICK,
  PREVIEW_READY,
  PREVIEW_REPLAY,
  type PreviewContentMessage,
  type PreviewEditorState,
  type PreviewSelectMessage,
  type SectionAction,
} from "./protocol";
import { createClickHandler, createDoubleClickHandler, createKeyHandler } from "./canvas-clicks";
import { createInlineEditing } from "./canvas-inline-edit";
import { previewSurface } from "./surface";
import { isRecord } from "@/lib/is-record";

const MESSAGES = { el: elMessages, en: enMessages } as const;

const FALLBACK_NOTICE =
  "Η προεπισκόπηση δεν σχεδιάζει κάποιες ενότητες αυτής της σελίδας· εμφανίζονται τα πεδία τους.";
const DISABLED_RIBBON = "Ανενεργή σελίδα — δεν δημοσιεύεται";
const ERROR_PREFIX = "Η προεπισκόπηση δεν μπόρεσε να αποδώσει αυτή τη σελίδα: ";
/** Drawn in place of one section that fails to render; the rest of the page stays (E-2). */
export const SECTION_ERROR_NOTICE = "Αυτή η ενότητα δεν μπορεί να εμφανιστεί. Ελέγξτε τα πεδία της στις ρυθμίσεις.";

/** How long a link's notice stays. */
const NOTICE_MS = 4000;

type MediaUrl = (path: unknown) => string | null;
type RawPage = Content["pages"][number];
type RawEntry = RawPage["sections"][number];

/**
 * The content message the frame draws, and the version of everything around the active page's sections:
 * `siteVersion` moves on whenever anything but those sections' props changed (`nextFrame`), so a section whose
 * entry is the same object as before can skip its render.
 */
interface PreviewFrame {
  message: PreviewContentMessage;
  siteVersion: number;
}

/**
 * The frame after content message `data`: the new message with every part equal to the previous one's put back
 * as the previous object (`shareEqual`), and the site version moved on only when more than section props of the
 * active page changed (`sameSiteContext`) or the locale or media changed. A message equal to the last is no change.
 */
export function nextFrame(prev: PreviewFrame | null, data: PreviewContentMessage): PreviewFrame {
  if (!prev) return { message: data, siteVersion: 0 };
  const message = shareEqual(prev.message, data);
  if (message === prev.message) return prev;
  const before = prev.message;
  const sameContext =
    message.locale === before.locale &&
    message.stagedMedia === before.stagedMedia &&
    message.mediaSizes === before.mediaSizes &&
    message.mediaBase === before.mediaBase &&
    message.publicBase === before.publicBase &&
    sameSiteContext(before.content, message.content, activeSlug(message));
  return { message, siteVersion: sameContext ? prev.siteVersion : prev.siteVersion + 1 };
}

/** An inline text edit in progress (DESIGN §3.5 "Inline edit"). */
export interface InlineEdit {
  element: HTMLElement;
  index: number;
  field: string;
  /** The section's stable key: its epoch is bumped when the edit ends, remounting it. */
  key: string;
  locale: EditorLocale;
  original: string;
  /** The text node React rendered; when it survives untouched, a cancelled edit needs no remount. */
  node: ChildNode | null;
}

/** An inline edit sent to the editor (see `PreviewApp`'s `settle`). */
interface PendingCommit {
  key: string;
  node: ChildNode | null;
  original: string;
  /** The browser replaced React's text node: the section must remount. */
  remount: boolean;
}

/** The latest message and selection, for the window listeners registered once. */
export interface LiveState {
  message: PreviewContentMessage | null;
  selection: PreviewSelectMessage | null;
}

/** The inline edits sent to the editor, whether a Ctrl+S waits for them, and the timer of their echo. */
export interface PendingInlineCommits {
  commits: PendingCommit[];
  save: boolean;
  timer: ReturnType<typeof setTimeout> | undefined;
}

/** What the field marks look for in one section. */
interface SlotTargets {
  text: TextTarget[];
  media: MediaTarget[];
}

function postAction(index: number, action: SectionAction) {
  toParent({ source: PREVIEW_ACTION, index, action });
}

/** Whether a pop-up of the site is open: a native `<dialog>`, or the phone menu's side panel / tab-bar sheet
 *  (a Radix dialog, which holds the focus while open). Their own Esc closes them, so the editor keeps out. */
function sitePopupOpen(): boolean {
  if (document.querySelector("dialog[open]")) return true;
  const focused = document.activeElement;
  return focused !== null && focused.closest('[role="dialog"]') !== null;
}

let plaintextOnly: boolean | undefined;
/** Whether this browser offers `contentEditable="plaintext-only"`; without it inline editing is off and a
 *  click on a text focuses its field instead (the design's fallback). */
function supportsPlaintextOnly(): boolean {
  if (plaintextOnly === undefined) {
    const probe = document.createElement("div");
    try {
      probe.contentEditable = "plaintext-only";
      plaintextOnly = probe.contentEditable === "plaintext-only";
    } catch {
      plaintextOnly = false;
    }
  }
  return plaintextOnly;
}

/**
 * `/admin/preview` — the target `../live-preview.tsx`'s iframe points at.
 * Since the live-preview fidelity design (2026-09-12) this mounts the REAL
 * site: `createReaders(draft, …)` binds every content getter to the draft
 * the parent posts, `NextIntlClientProvider` supplies the UI-chrome strings
 * (static imports of `src/messages/*.json`), and `SiteShell` + the section
 * registry (`PreviewSections`: `SectionRenderer`'s editor mode, one memoised
 * slot per section) render exactly what `src/app/[locale]/layout.tsx` +
 * `page.tsx` render at build time — same components, same CSS, same fonts.
 * A message redraws only what it changed (`nextFrame`, A-2): the chrome when
 * the site around the sections changed, and each section whose entry did.
 * Carries no content of its own: everything arrives over `postMessage`,
 * origin- and source-checked and shape-validated (`preview-messages.ts`) in
 * both directions.
 *
 * Which pages render for real is not decided here: `isSectionBuiltPage()`
 * (`src/lib/page-rules.ts`) is the rule the site's own routes use, so the
 * preview shows a page's real markup exactly when the site builds it from
 * sections, inside the same `<main>` frame (`pageFrameClass()`). Every other
 * page — a page holding a section type the registry lacks — falls back to the
 * generic per-field renderer at the bottom of this file (`SectionCard`/
 * `PropsFields`, unchanged from plan 15 task 16) under a one-line notice —
 * inside the real navbar/footer chrome all the same.
 *
 * The canvas (plan 34, DESIGN §3.5). The frame is an **editor surface**: it is
 * same-origin with every route that writes a site, so it runs no third-party
 * script (`EditorSurfaceProvider`: Cal.com and Turnstile draw placeholders),
 * posts no form (a capture-phase `submit` listener, plus the flag in
 * `submit.ts`) and follows no link out (`editorLinkAction`: internal links
 * switch the editor's page, anything else is blocked with a notice). On
 * section-built pages every section sits in a `SectionSlot` tagged with its
 * raw index: hovering outlines it, a click selects it (`PREVIEW_PICK`, with
 * the clicked field and list item), the selected one gets an outline and a
 * toolbar (`PREVIEW_ACTION`), and a click on a text of the selected section
 * edits it in place (`PREVIEW_INLINE_COMMIT`). Editor shortcuts pressed in the
 * frame go to the editor (`PREVIEW_KEY`), so Ctrl+S never opens «Save page
 * as…». With `liveFonts` the draft's fonts load from Google Fonts, and a font
 * the engine carries (Unageo) from the editor's own `public/fonts/`.
 */
export function PreviewApp() {
  // The preview page is its own document: it restores the interface language itself and draws again on a change.
  useUiLanguage();
  const [frame, setFrame] = useState<PreviewFrame | null>(null);
  const message = frame?.message ?? null;
  const [selection, setSelection] = useState<PreviewSelectMessage | null>(null);
  const [epochs, setEpochs] = useState<Readonly<Record<string, number>>>({});
  const [notice, setNotice] = useState<string | null>(null);
  const currentSlug = useRef<string | null>(null);
  const pendingHash = useRef<{ slug: string; hash: string } | null>(null);
  // The latest message and selection, for the window listeners registered once below.
  const live = useRef<LiveState>({
    message: null,
    selection: null,
  });
  const editing = useRef<InlineEdit | null>(null);
  // Inline edits sent to the editor and waiting for its answer, the next content message (`settle(true)`), or
  // for `COMMIT_ECHO_MS` (canvas-inline-edit.ts) without one (`settle(false)`: the editor did not take the text). `save` = a Ctrl+S
  // that ended the edit, sent once the editor holds the new text.
  const pending = useRef<PendingInlineCommits>({
    commits: [],
    save: false,
    timer: undefined,
  });
  const scrollRequest = useRef<PreviewSelectMessage | null>(null);
  // The freeform canvas's key handler (plan 42): asked before the editor's shortcuts.
  const canvasKeys = useRef<CanvasKeyHandler | null>(null);
  // The «Σύνθεση» builder's key handler (plan 42 phase 4): asked after the canvas.
  const partsKeys = useRef<PartsKeyHandler | null>(null);

  useEffect(() => {
    live.current = { message, selection };
  }, [message, selection]);

  const settle = useCallback((echo: boolean) => {
    const { commits, save, timer } = pending.current;
    clearTimeout(timer);
    pending.current = { commits: [], save: false, timer: undefined };
    // A section whose text node the browser replaced remounts with the answer (the new text appears at once,
    // nothing old flashes back). Where React's own node survived, its next render simply writes the same text
    // into it; without an answer the typed text is taken back.
    const remount = commits.filter((commit) => commit.remount).map((commit) => commit.key);
    if (!echo) for (const commit of commits) if (!commit.remount && commit.node) commit.node.nodeValue = commit.original;
    if (remount.length > 0) setEpochs((prev) => bumped(prev, remount));
    if (save) toParent({ source: PREVIEW_KEY, action: "save" });
  }, []);

  useEffect(() => {
    // «Ready» now, and again until the editor's first content arrives: an announcement the editor missed (its
    // listener not attached yet, this frame reloaded) is repeated instead of leaving the frame empty (A-4).
    const announcer = repeatUntilAnswered(() => toParent({ source: PREVIEW_READY }));
    function onMessage(e: MessageEvent) {
      if (e.origin !== window.location.origin || e.source !== window.parent) return;
      const data = readParentMessage(e.data);
      if (!data) return;
      if (data.source === PREVIEW_CONTENT) {
        announcer.stop();
        setFrame((prev) => nextFrame(prev, data));
        if (pending.current.commits.length > 0 || pending.current.save) settle(true);
      } else if (data.source === PREVIEW_REPLAY) {
        replayEntrance(data.index, data.part);
      } else {
        scrollRequest.current = data;
        setSelection(data.index === null ? null : data);
      }
    }
    window.addEventListener("message", onMessage);
    return () => {
      announcer.stop();
      window.removeEventListener("message", onMessage);
    };
  }, [settle]);

  useCanvasListeners(live, editing, pending, currentSlug, pendingHash, canvasKeys, partsKeys, setNotice, setEpochs, settle);
  // The draw is announced to the entrance script after the frame's own effects: it registers the elements the draw added.
  useEffect(() => {
    window.dispatchEvent(new CustomEvent(ANIMATION_EVENT));
  });
  useFrameDocument(message, selection, currentSlug, pendingHash, scrollRequest);

  if (!message) return <EmptyPreview />;
  return (
    <>
      <PreviewErrorBoundary resetToken={message}>
        <MemoPreviewContent
          message={message}
          siteVersion={frame?.siteVersion ?? 0}
          selection={selection}
          epochs={epochs}
          editing={editing}
          canvasKeys={canvasKeys}
          partsKeys={partsKeys}
        />
      </PreviewErrorBoundary>
      <FrameNotice text={notice} />
    </>
  );
}

/**
 * The canvas's window-level listeners: clicks (links, picks, inline edits), keys and submits. (Hover is the
 * overlay's own.) `live` holds the latest message and selection, `editing` the inline edit in progress and
 * `pending` the edits sent to the editor; `currentSlug` / `pendingHash` the shown place and a fragment to scroll
 * to once its page is drawn; `canvasKeys` / `partsKeys` the freeform canvas's and the «Σύνθεση» builder's keys.
 */
function useCanvasListeners(
  live: RefObject<LiveState>,
  editing: RefObject<InlineEdit | null>,
  pending: RefObject<PendingInlineCommits>,
  currentSlug: RefObject<string | null>,
  pendingHash: RefObject<{ slug: string; hash: string } | null>,
  canvasKeys: RefObject<CanvasKeyHandler | null>,
  partsKeys: RefObject<PartsKeyHandler | null>,
  setNotice: Dispatch<SetStateAction<string | null>>,
  setEpochs: Dispatch<SetStateAction<Readonly<Record<string, number>>>>,
  settle: (echo: boolean) => void,
) {
  useEffect(() => {
    const mac = isApplePlatform(navigator.platform || navigator.userAgent);
    let noticeTimer: ReturnType<typeof setTimeout> | undefined;

    function flashNotice(text: string = LINK_NOTICE, ms: number = NOTICE_MS) {
      setNotice(text);
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => setNotice(null), ms);
    }

    function navigate({ slug, hash, service }: { slug: string; hash?: string; service?: string }) {
      const place = placeKey(slug, service);
      if (place === currentSlug.current) {
        // Same page: only the fragment changes — let the anchor scroll happen.
        if (hash) window.location.hash = hash;
        return;
      }
      pendingHash.current = hash ? { slug: place, hash } : null;
      toParent({ source: PREVIEW_NAVIGATE, slug, ...(hash ? { hash } : {}), ...(service ? { service } : {}) });
    }

    const inline = createInlineEditing({ live, editing, pending, setEpochs, settle, flashNotice, bumped, placeCaret, activeSlug, builderRoot });
    const { partsRootAt, canEditInline, startInlineEdit, endInlineEdit } = inline;

    const onClick = createClickHandler({ live, editing, flashNotice, navigate, postAction, partsRootAt, canEditInline, startInlineEdit });
    const onDoubleClick = createDoubleClickHandler({ live, editing, partsRootAt, inlineAllowed: inline.inlineAllowed, startInlineEdit });

    function onAuxClick(e: MouseEvent) {
      // A middle click would open the link in a new tab.
      if (e.target instanceof Element && e.target.closest("a[href]")) e.preventDefault();
    }

    const onKeyDown = createKeyHandler({ editing, pending, canvasKeys, partsKeys, mac, sitePopupOpen, endInlineEdit });

    function onSubmit(e: SubmitEvent) {
      // Before React's root listener: no form of the page ever submits from the editor.
      e.preventDefault();
      e.stopImmediatePropagation();
    }

    window.addEventListener("click", onClick, true);
    window.addEventListener("dblclick", onDoubleClick, true);
    window.addEventListener("auxclick", onAuxClick, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("submit", onSubmit, true);
    return () => {
      endInlineEdit(false, false);
      clearTimeout(noticeTimer);
      window.removeEventListener("click", onClick, true);
      window.removeEventListener("dblclick", onDoubleClick, true);
      window.removeEventListener("auxclick", onAuxClick, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("submit", onSubmit, true);
    };
  }, [settle]); // eslint-disable-line react-hooks/exhaustive-deps -- refs and setters: the same objects for the frame's lifetime
}

/**
 * The frame's document follows the editor: the page language and a fragment asked for with a page change, the
 * scroll to a selection, the editor's marks on the root and the draft's fonts.
 */
function useFrameDocument(
  message: PreviewContentMessage | null,
  selection: PreviewSelectMessage | null,
  currentSlugRef: RefObject<string | null>,
  pendingHashRef: RefObject<{ slug: string; hash: string } | null>,
  scrollRequestRef: RefObject<PreviewSelectMessage | null>,
) {
  // The page language follows the message, and a fragment asked for with a page change scrolls once that page is drawn.
  useEffect(() => {
    if (!message) return;
    document.documentElement.lang = message.locale;
    const slug = shownPlace(message);
    currentSlugRef.current = slug;
    const pending = pendingHashRef.current;
    pendingHashRef.current = null;
    if (pending && pending.slug === slug) window.location.hash = pending.hash;
  }, [message]); // eslint-disable-line react-hooks/exhaustive-deps -- refs and setters: the same objects for the frame's lifetime

  // A selection from the editor scrolls its section into view (and a carousel to the selected item) as soon as
  // that section is drawn — an inserted section is drawn by the content message that follows its selection.
  useEffect(() => {
    const request = scrollRequestRef.current;
    if (!request || request.index === null) return;
    const slot = slotElement(request.index);
    if (!slot) return;
    scrollRequestRef.current = null;
    if (request.item !== undefined) {
      itemElement(slot, request.item, request.field)?.scrollIntoView({ block: "nearest", inline: "center", behavior: "instant" });
    }
    if (request.scroll) {
      const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      firstBox(slot)?.scrollIntoView({ block: "start", behavior: reduced ? "instant" : "smooth" });
    }
  }, [selection, message]); // eslint-disable-line react-hooks/exhaustive-deps -- refs and setters: the same objects for the frame's lifetime

  // The editor's state as marks on the frame's root: the canvas scale, the section outlines and in-place editing.
  const editorState = message?.editor;
  useEffect(() => {
    const root = document.documentElement;
    root.style.setProperty("--k", String(editorState?.scale ?? 1));
    root.toggleAttribute("data-editor-outlines", editorState?.showOutlines === true);
    root.toggleAttribute("data-editor-controls-top", editorState?.controlsAtTop === true);
    root.toggleAttribute(INLINE_ATTRIBUTE, editorState?.editable === true && supportsPlaintextOnly());
  }, [editorState?.scale, editorState?.showOutlines, editorState?.editable, editorState?.controlsAtTop]);

  // The draft's motion level as `data-motion` on the frame's root, the attribute the built site carries (`motionAttribute`):
  // the stylesheet and `Reveal` read it, so the preview shows the level, and a site with none shows no attribute. A layout
  // effect: it runs before the blocks' own (passive) `Reveal` effects, which read the attribute to decide whether to wait.
  const motionLevel = resolveMotionLevel(message?.content.theme ?? {});
  useLayoutEffect(() => {
    const root = document.documentElement;
    if (motionLevel === null) root.removeAttribute(MOTION_ATTRIBUTE);
    else root.setAttribute(MOTION_ATTRIBUTE, motionLevel);
  }, [motionLevel]);

  // With `liveFonts` the draft's fonts load in the frame (`applyLiveFonts`).
  const fonts = message?.liveFonts ? message.content.theme?.fonts : undefined;
  useEffect(() => {
    applyLiveFonts(fonts ?? null);
  }, [fonts]);
}

/** The editor's «replay» (`PREVIEW_REPLAY`): the entrance script plays the section's, or one part's, entrance again from its hidden start. */
function replayEntrance(index: number, part: string | undefined) {
  const slot = slotElement(index);
  const target = slot && part ? slot.querySelector(`[data-part="${CSS.escape(part)}"]`) : slot;
  if (target) window.dispatchEvent(new CustomEvent(ANIMATION_EVENT, { detail: { replay: target } }));
}

function bumped(prev: Readonly<Record<string, number>>, keys: Iterable<string>): Record<string, number> {
  const next = { ...prev };
  for (const key of keys) next[key] = (next[key] ?? 0) + 1;
  return next;
}

/** Put the caret where the operator clicked (never select the whole text); at the end when the point misses. */
function placeCaret(element: HTMLElement, x: number, y: number) {
  const selection = window.getSelection();
  if (!selection) return;
  // `caretPositionFromPoint` is the standard (Firefox, Chrome 128+, Safari 18.2+); older WebKit/Blink have
  // only `caretRangeFromPoint`.
  const caret = document as unknown as {
    caretPositionFromPoint?(x: number, y: number): { offsetNode: Node; offset: number } | null;
    caretRangeFromPoint?(x: number, y: number): Range | null;
  };
  let range: Range | null = null;
  if (caret.caretPositionFromPoint) {
    const position = caret.caretPositionFromPoint(x, y);
    if (position && element.contains(position.offsetNode)) {
      range = document.createRange();
      range.setStart(position.offsetNode, position.offset);
    }
  } else if (caret.caretRangeFromPoint) {
    const hit = caret.caretRangeFromPoint(x, y);
    if (hit && element.contains(hit.startContainer)) range = hit;
  }
  if (!range) {
    range = document.createRange();
    range.selectNodeContents(element);
    range.collapse(false);
  }
  range.collapse(true);
  selection.removeAllRanges();
  selection.addRange(range);
}

/** The first child of a slot that has a box (the slot itself is `display: contents`). */
function firstBox(slot: Element): Element | null {
  for (const child of slot.children) {
    const rect = child.getBoundingClientRect();
    if (rect.width > 0 || rect.height > 0) return child;
  }
  return null;
}

/**
 * The element a selection's `item` names, to bring it into view: the numbered image of `field`, else the n-th
 * carousel slide or list item (DESIGN §3.5). The item of a pick is found by `pickedItemIndex`
 * (`preview-items.ts`, whose mark and slide rule these are), which also names a card of a grid or a chip:
 * those were just clicked, so they are in view already and need no counterpart here.
 */
function itemElement(slot: Element, item: number, field: string | undefined): Element | null {
  if (field) {
    const exact = slot.querySelector(`[data-field="${CSS.escape(field)}"][${FIELD_ITEM_ATTRIBUTE}="${item}"]`);
    if (exact) return exact;
  }
  const slides = slot.querySelectorAll(SLIDE_SELECTOR);
  if (slides.length > 0) return slides[item] ?? null;
  return slot.querySelectorAll("li")[item] ?? null;
}

/**
 * Point the two font-role variables at the draft's fonts and load its Google fonts and the fonts the engine carries,
 * or undo all of it (null).
 */
function applyLiveFonts(fonts: Content["theme"]["fonts"] | null) {
  const root = document.documentElement;
  const variables = fonts ? fontVariables(fonts) : {};
  for (const name of Object.values(FONT_ROLE_VARIABLES)) {
    if (variables[name]) root.style.setProperty(name, variables[name]);
    else root.style.removeProperty(name);
  }
  applyBundledFonts(fonts ? bundledFontsCss(fonts) : null);
  applyGoogleFonts(fonts ? googleFontsHref(fonts) : null);
}

/** The `@font-face` rules of the fonts the engine carries (`bundledFontsCss`) in one `<style>`, or none (null). */
function applyBundledFonts(css: string | null) {
  const existing = document.getElementById(LIVE_BUNDLED_FONTS_ID);
  if (!css) {
    existing?.remove();
    return;
  }
  const style = existing instanceof HTMLStyleElement ? existing : document.createElement("style");
  if (style !== existing) {
    style.id = LIVE_BUNDLED_FONTS_ID;
    document.head.append(style);
  }
  if (style.textContent !== css) style.textContent = css;
}

/** The draft's Google fonts as one stylesheet `<link>`, or none (null). */
function applyGoogleFonts(href: string | null) {
  const existing = document.getElementById(LIVE_FONTS_LINK_ID);
  if (!href) {
    existing?.remove();
    return;
  }
  const link = existing instanceof HTMLLinkElement ? existing : document.createElement("link");
  if (link !== existing) {
    link.id = LIVE_FONTS_LINK_ID;
    link.rel = "stylesheet";
    document.head.append(link);
  }
  if (link.getAttribute("href") !== href) link.setAttribute("href", href);
}

/**
 * The static-export baseline for this route — no `postMessage` has ever
 * reached a server-rendered page, so this exact markup (one `<h1>`, nothing
 * lower) is what `npm run audit-headings` actually checks against `out/`.
 * The live, hydrated version above only ever exists in a viewer's own
 * browser, fed by whatever draft is open in the `/admin` tab that spawned
 * it — never written back to disk, never re-audited.
 */
function EmptyPreview() {
  return (
    <main className="min-h-screen px-6 py-8">
      <h1 className="text-lg">{ui("Προεπισκόπηση")}</h1>
      <p className="text-sm text-muted-foreground">{ui("Αναμονή για περιεχόμενο από τον επεξεργαστή…")}</p>
    </main>
  );
}

function activeSlug(message: PreviewContentMessage): string | null {
  const page =
    message.content.pages.find((p) => p.slug === message.activePageSlug) ?? message.content.pages[0] ?? null;
  return page?.slug ?? null;
}

/** A service's own page (D2): loaded when one is first shown, so the frame's first load does not carry it. */
const ServicePreview = lazy(() => import("./service-preview").then((loaded) => ({ default: loaded.ServicePreview })));

/** The first part of a service's own address (`/services/<slug>`). */
const SERVICES_PLACE = "services";

/** What `currentSlug` holds while a service's own page shows (D2): `services/<slug>`, never a page's slug. */
function placeKey(slug: string, service: string | undefined): string {
  return service ? `${SERVICES_PLACE}/${service}` : slug;
}

/** The place the frame shows: the service's own page it was sent (D2), else the active page. */
function shownPlace(message: PreviewContentMessage): string | null {
  return message.servicePage ? placeKey(SERVICES_PLACE, message.servicePage) : activeSlug(message);
}

/** The service a content message asks the frame to show (D2), when the draft still has its page; else null. */
function shownService(message: PreviewContentMessage, readers: Readers): string | null {
  const slug = message.servicePage;
  if (!slug) return null;
  return readers.getServicePages(message.locale).some((service) => service.slug === slug) ? slug : null;
}

function postLocale(locale: Locale) {
  toParent({ source: PREVIEW_LOCALE, locale: locale as EditorLocale });
}

/**
 * The text and image targets of one section. Kept per entry object (`TargetCache`) while the site version, locale
 * and field lists stay: an unchanged section keeps the very same targets object, so its field marks are left as
 * they are (`markFields`).
 */
function sectionTargets(content: Content, entry: RawEntry, locale: Locale, editor: PreviewEditorState, mediaUrl: MediaUrl): SlotTargets | null {
  const section = resolveSectionEntry(content, entry);
  if (!section) return null;
  const props = resolveLocale(section.props, locale) as Record<string, unknown>;
  const inline = editor.inlineFields[section.type] ?? [];
  const media = editor.mediaFields[section.type] ?? [];
  // A synced block placement is edited in the Blocks tab, not in place.
  const synced = "$ref" in entry && entry.mode !== "copy";
  // A «Σύνθεση» marks its parts' own texts and pictures: a click chooses that part in the tree editor.
  if (section.type === PARTS_SECTION_TYPE) return partTargets(props, mediaUrl);
  const text = textTargets(props, inline, media).map((target) => (synced ? { ...target, inline: false } : target));
  return { text, media: mediaTargets(props, media, mediaUrl) };
}

/** What a cached `SlotTargets` was computed under; any change computes it again. */
interface CachedTargets {
  siteVersion: number;
  locale: Locale;
  editor: PreviewEditorState;
  targets: SlotTargets | null;
}
type TargetCache = WeakMap<RawEntry, CachedTargets>;

/** The text and image targets of every drawn section of the page, by raw index. */
function slotTargets(
  content: Content,
  page: RawPage | undefined,
  indices: readonly number[],
  locale: Locale,
  editor: PreviewEditorState,
  mediaUrl: MediaUrl,
  cache: TargetCache,
  siteVersion: number,
): Map<number, SlotTargets> {
  const targets = new Map<number, SlotTargets>();
  if (!page) return targets;
  for (const index of indices) {
    const entry = page.sections[index];
    if (!entry) continue;
    let cached = cache.get(entry);
    if (!cached || cached.siteVersion !== siteVersion || cached.locale !== locale || cached.editor.inlineFields !== editor.inlineFields || cached.editor.mediaFields !== editor.mediaFields) {
      cached = { siteVersion, locale, editor, targets: sectionTargets(content, entry, locale, editor, mediaUrl) };
      cache.set(entry, cached);
    }
    if (cached.targets) targets.set(index, cached.targets);
  }
  return targets;
}

/** The selected section's toolbar, or null when nothing on this page is selected. */
function selectedToolbar(
  selection: PreviewSelectMessage | null,
  page: RawPage | undefined,
  content: Content,
  editor: PreviewEditorState,
): SelectedToolbar | null {
  const index = selection?.index;
  if (index === null || index === undefined || !page) return null;
  const entry = page.sections[index];
  const type = entry ? resolveSectionEntry(content, entry)?.type : undefined;
  if (!type) return null;
  // First and last among the sections the frame draws: a move past a hidden one would show nothing.
  const drawn = visibleSectionIndices(content, page.sections);
  return {
    index,
    label: editor.labels?.[index] ?? sectionTypeLabel(type),
    first: visibleStepTarget(index, drawn, "up") === null,
    last: visibleStepTarget(index, drawn, "down") === null,
    lockReason: sectionLockReason(page, index),
    hasData: Boolean(editor.emptyHints[type]),
    editable: editor.editable,
  };
}

/**
 * The selected section when it is a «Ελεύθερη σύνθεση» its elements can be arranged in on the canvas (plan 42): on an
 * editable site, and not a synced block placement (that is edited in «Κοινές ενότητες»). `null` otherwise.
 */
function freeformTarget(
  selection: PreviewSelectMessage | null,
  page: RawPage | undefined,
  content: Content,
  editor: PreviewEditorState,
): FreeformTarget | null {
  const index = selection?.index;
  if (index === null || index === undefined || !page || !editor.editable) return null;
  const entry = page.sections[index];
  if (!entry || ("$ref" in entry && entry.mode !== "copy")) return null;
  const section = resolveSectionEntry(content, entry);
  if (section?.type !== "freeform") return null;
  return { index, elements: Array.isArray(section.props.elements) ? section.props.elements : [] };
}

/** The tree of a «Σύνθεση» the builder may change: an inline section or a detached copy, never a synced block. */
function builderRoot(content: Content, entry: RawEntry | undefined): Part | null {
  if (!entry || ("$ref" in entry && entry.mode !== "copy")) return null;
  const section = resolveSectionEntry(content, entry);
  return section?.type === PARTS_SECTION_TYPE ? storedRoot(section.props) : null;
}

/** The page's «Σύνθεση» sections the builder may change, with their trees (a tile may land in any of them). */
function partsSections(content: Content, page: RawPage | undefined, indices: readonly number[]): PartsSection[] {
  const found: PartsSection[] = [];
  for (const index of indices) {
    const root = builderRoot(content, page?.sections[index]);
    if (root) found.push({ index, root });
  }
  return found;
}

/** The selected «Σύνθεση» and its chosen part (the selection's `part:<id>`; the root box when none or gone). */
function partsSelection(selection: PreviewSelectMessage | null, sections: readonly PartsSection[]): PartsSelection | null {
  const section = sections.find((candidate) => candidate.index === selection?.index);
  if (!section) return null;
  const field = selection?.field;
  const id = field?.startsWith(PART_TARGET_PREFIX) ? field.slice(PART_TARGET_PREFIX.length) : null;
  return { ...section, part: id && findPart(section.root, id) ? id : section.root.id };
}

/**
 * The «Ελεύθερο πλέγμα» box of the selected «Σύνθεση» its parts are arranged in on the canvas (plan 42 phase 4): the
 * chosen box, or the box of the chosen part. The builder only (not the Doctor's `/admin`).
 */
function partsGridTarget(selected: PartsSelection | null, editor: PreviewEditorState): FreeformTarget | null {
  if (!selected || editor.builder !== true) return null;
  const { root, part } = selected;
  const chosen = findPart(root, part);
  const parentId = findRow(root, part)?.parentId ?? null;
  const box = chosen && isFreeGrid(chosen) ? chosen : parentId !== null ? findPart(root, parentId) : null;
  if (!box || !isFreeGrid(box)) return null;
  const children = childrenOf(box);
  const names = editor.partNames ?? {};
  return {
    index: selected.index,
    // The parts' places in the canvas's own shape: one cell per screen size (the phone is its «mobile»).
    elements: children.map((child) => ({ type: child.kind, layout: { desktop: child.place?.desktop, tablet: child.place?.tablet, mobile: child.place?.phone } })),
    box: {
      id: box.id,
      isRoot: box.id === root.id,
      children: children.map((child) => child.id),
      names: children.map((child, position) => `${position + 1}. ${ui(names[child.kind] ?? child.kind)}`),
      selected: chosen === box ? null : children.findIndex((child) => child.id === part),
    },
  };
}

/**
 * What the frame draws for one content message: the editor surface, the site (sections in their slots) and
 * the canvas chrome. Exported for the render tests (`preview-canvas.test.ts`, `editor-surface.test.ts`).
 */
export function PreviewContent({
  message,
  siteVersion = 0,
  selection,
  epochs,
  editing,
  canvasKeys,
  partsKeys,
}: {
  message: PreviewContentMessage;
  /** `PreviewFrame.siteVersion`: unchanged, a section whose entry is the same object skips its render. */
  siteVersion?: number;
  selection: PreviewSelectMessage | null;
  epochs: Readonly<Record<string, number>>;
  editing: RefObject<InlineEdit | null>;
  /** Set by the freeform canvas: its key handler, asked first by the frame's key listener. */
  canvasKeys: RefObject<CanvasKeyHandler | null>;
  /** Set by the «Σύνθεση» builder: its key handler, asked after the canvas's. */
  partsKeys?: RefObject<PartsKeyHandler | null>;
}) {
  const { content, locale, stagedMedia, mediaSizes, mediaBase, publicBase, editor } = message;
  useUiLanguage(); // draws again on a language change; the placeholders below are read in that language
  const surface = previewSurface();
  const readers = useMemo(
    () =>
      createReaders(content, {
        assertSample: false,
        mediaOverrides: new Map(Object.entries(stagedMedia)),
        // The site's own photo sizes (the editor has no build to measure them), so a free photo draws as it will be published.
        ...(mediaSizes !== undefined ? { generatedMediaDimensions: mediaSizes } : {}),
        mediaBase,
        publicBase,
        // Every «Σύνθεση» part is marked for the builder (plan 42 phase 4).
        partMarks: true,
      }),
    [content, stagedMedia, mediaSizes, mediaBase, publicBase],
  );
  // A service's own page (D2) takes the place of the active page: no section of it is drawn or marked.
  const service = shownService(message, readers);
  const slug = service ? null : activeSlug(message);
  const page = useMemo(() => (slug ? readers.getPage(slug, locale) : null), [readers, slug, locale]);
  const rawPage = slug ? content.pages.find((p) => p.slug === slug) : undefined;
  const currentPath = service ? servicePath(service) : !page || page.slug === "home" ? "/" : `/${page.slug}`;

  // `page.sections` are the drawn sections; `indices` their raw positions (same predicate).
  const indices = useMemo(() => (rawPage ? visibleSectionIndices(content, rawPage.sections) : []), [content, rawPage]);
  const marks = useMemo<SectionEditorMarks>(() => {
    const keys = indices.map((index) => editor.keys[index] ?? `r${index}`);
    return { indices, keys, epochs: keys.map((key) => epochs[key] ?? 0), Slot: SectionSlot };
  }, [indices, editor.keys, epochs]);
  const [targetCache] = useState<TargetCache>(() => new WeakMap());
  const targets = useMemo(
    () => slotTargets(content, rawPage, indices, locale, editor, readers.mediaUrl, targetCache, siteVersion),
    [content, rawPage, indices, locale, editor, readers, targetCache, siteVersion],
  );
  // A legal page of a site with a section background: its reading column sits inside each band, not on `<main>`, as on the site.
  const legalFrame = page ? legalBandFrame(page.slug, resolveSectionBackground(readers.getContent().theme) !== null) : undefined;
  // The drawn sections with their raw entries, for the memoised section slots (`PreviewSections`).
  const drawn = useMemo<PreviewSectionsValue>(
    () => ({
      sections: page?.sections ?? [],
      entries: rawPage ? indices.map((index) => rawPage.sections[index]) : [],
      marks,
      locale,
      readers,
      siteVersion,
      bandFrame: legalFrame,
      allHidden: indices.length === 0 && (rawPage?.sections.length ?? 0) > 0,
    }),
    [page, rawPage, indices, marks, locale, readers, siteVersion, legalFrame],
  );
  // The readers the site's chrome (navbar, footer, theme) is drawn with: replaced only when the site version moves
  // on — a change to a section's props never reaches the chrome, so the chrome is not drawn again for it.
  const shellReaders = useMemo(() => readers, [siteVersion, locale]); // eslint-disable-line react-hooks/exhaustive-deps -- readers: new per message, the same site until siteVersion moves on
  const builtFromSections = page ? isSectionBuiltPage(page.slug, page.sections, SECTION_TYPE_SET) : false;
  const pageEnabled = page?.enabled ?? true;
  // A page drawn by the generic fallback has no memoised sections: it is drawn anew with each message. A page with no
  // section to draw is the site's own frame with the empty-page card (`PreviewSections`, UXF3-I), not the fallback.
  const fallbackPage = page && !builtFromSections && page.sections.length > 0 ? page : null;
  const fallbackReaders = fallbackPage ? readers : null;
  const canvas = useMemo<CanvasState>(
    () => ({ selected: selection?.index ?? null, emptyHints: editor.emptyHints, editable: editor.editable }),
    [selection?.index, editor.emptyHints, editor.editable],
  );

  // The site itself, as one element: neither a selection nor a change to a section's props redraws it — the slots
  // learn the selection from the canvas context, the overlay draws the toolbar, and the sections are read from
  // `SectionsContext` by `PreviewSections`, which draws only the sections that changed.
  const pageSlug = page?.slug ?? null;
  // The same `<main>` frame the site's own routes give a page built from sections.
  const frameClass = page && !legalFrame ? pageFrameClass(page.slug, page.sections) : "";
  const bare = editor.bare === true;
  const site = useMemo(
    () => (
      <PreviewContentSite
        locale={locale}
        bare={bare}
        shellReaders={shellReaders}
        currentPath={currentPath}
        service={service}
        pageSlug={pageSlug}
        frameClass={frameClass}
        pageEnabled={pageEnabled}
        fallbackPage={fallbackPage}
        fallbackReaders={fallbackReaders}
      />
    ),
    [locale, shellReaders, currentPath, pageSlug, frameClass, pageEnabled, fallbackPage, fallbackReaders, bare, service],
  );

  const builderSections = useMemo(() => partsSections(content, rawPage, indices), [content, rawPage, indices]);
  const chosenPart = partsSelection(selection, builderSections);
  const fallbackKeys = useRef<PartsKeyHandler | null>(null);

  return (
    <EditorSurfaceProvider value={surface}>
      <CanvasContext.Provider value={canvas}>
        <SectionsContext.Provider value={drawn}>{site}</SectionsContext.Provider>
        <FieldMarks targets={targets} site={site} sections={drawn} editing={editing} />
        <PreviewContentCanvas
          selected={selectedToolbar(selection, rawPage, content, editor)}
          // A «Σύνθεση»'s chosen part has the builder's own outline and path, not the field's dotted one.
          field={chosenPart ? undefined : selection?.field}
          onAction={postAction}
          freeformTarget={freeformTarget(selection, rawPage, content, editor) ?? partsGridTarget(chosenPart, editor)}
          canvasKeys={canvasKeys}
          partsSections={editor.builder === true ? builderSections : []}
          partsSelected={chosenPart}
          partsBuilder={editor.builder === true}
          partsNames={editor.partNames ?? NO_NAMES}
          partsKeys={partsKeys ?? fallbackKeys}
        />
      </CanvasContext.Provider>
    </EditorSurfaceProvider>
  );
}

type Flag = boolean;

/** What `PreviewContentSite` draws from: the page's place, the readers of the site's chrome and the page the fallback draws. */
interface PreviewContentSiteProps {
  locale: Locale;
  bare: Flag;
  shellReaders: Readers;
  currentPath: string;
  service: string | null;
  pageSlug: string | null;
  frameClass: string;
  pageEnabled: Flag;
  fallbackPage: Page | null;
  fallbackReaders: Readers | null;
}

/**
 * The site itself: the shell around the page's sections (or the service page, or the fallback), and the ribbon of a
 * disabled page. Drawn from one element (`site` in `PreviewContent`), so a selection alone never redraws it.
 */
function PreviewContentSite({ locale, bare, shellReaders, currentPath, service, pageSlug, frameClass, pageEnabled, fallbackPage, fallbackReaders }: PreviewContentSiteProps) {
  return (
    <NextIntlClientProvider locale={locale} messages={MESSAGES[locale]}>
      {bare ? (
        <BareSections themeCss={shellReaders.getThemeStyleSheet()} />
      ) : (
        <SiteShell
          // A new phone-menu style draws the site anew, so a side panel or sheet left open closes with the change.
          key={shellReaders.getSite().header.mobileMenu ?? DEFAULT_MOBILE_MENU}
          readers={shellReaders}
          locale={locale}
          currentPath={currentPath}
          analytics={false}
          forceAnnouncementVisible
          liveTheme
          onLocaleSwitch={postLocale}
        >
          {service ? (
            <Suspense fallback={null}>
              <ServicePreview readers={shellReaders} locale={locale} slug={service} />
            </Suspense>
          ) : pageSlug === null ? (
            <main className="px-6 pt-32 pb-16 text-sm text-muted-foreground">{ui("Καμία σελίδα επιλεγμένη.")}</main>
          ) : fallbackPage && fallbackReaders ? (
            <FallbackBody readers={fallbackReaders} page={fallbackPage} locale={locale} />
          ) : (
            <main className={frameClass || undefined}>
              <PreviewSections />
            </main>
          )}
        </SiteShell>
      )}
      {pageEnabled || bare ? null : <DisabledRibbon />}
    </NextIntlClientProvider>
  );
}

/**
 * `editor.bare` («Ενημέρωση»'s side-by-side view): only the page's sections, in the site's theme, without the
 * site's header and footer around them.
 */
function BareSections({ themeCss }: { themeCss: string }) {
  const mainRef = useRef<HTMLElement>(null);
  // The frame around this one is as tall as the component: say how tall `<main>` is now and whenever it changes.
  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    const observer = new ResizeObserver(() => toParent({ source: PREVIEW_HEIGHT, height: main.getBoundingClientRect().height }));
    observer.observe(main);
    return () => observer.disconnect();
  }, []);
  return (
    <>
      {themeCss ? <style dangerouslySetInnerHTML={{ __html: themeCss }} /> : null}
      <main ref={mainRef} className="flow-root">
        <PreviewSections />
      </main>
    </>
  );
}

/** The link notice coming and going must not re-render the page. */
const MemoPreviewContent = memo(PreviewContent);

/** No part names were sent (an older editor): the chip names parts by their kind. */
const NO_NAMES: Readonly<Record<string, string>> = {};

/** What `PreviewSections` draws: the page's drawn sections, their raw entries and slot marks, aligned. */
interface PreviewSectionsValue {
  sections: readonly ResolvedSection[];
  entries: readonly RawEntry[];
  marks: SectionEditorMarks;
  locale: Locale;
  readers: Readers;
  siteVersion: number;
  /** A legal page's frame inside each band (`legalBandFrame`), when the site has a section background. */
  bandFrame?: BandFrame;
  /** The page has sections but every one is hidden, so none is drawn: the empty-page card says so (UXF3-E2 review F4). */
  allHidden: boolean;
}

const SectionsContext = createContext<PreviewSectionsValue | null>(null);

/**
 * The page's sections in editor mode — what `SectionRenderer` draws with its `editor` marks (a public route never
 * comes here), each in its slot, keyed by its stable key and epoch. Every section is a memoised `PreviewSection`:
 * one whose entry is the same object as before, under the same site version, is not drawn again (A-2).
 */
function PreviewSections() {
  const value = useContext(SectionsContext);
  const canvas = useContext(CanvasContext);
  if (!value) return null;
  const { sections, entries, marks, locale, readers, siteVersion, bandFrame, allHidden } = value;
  // Nothing to draw (no section, or none the site can draw): the frame says so and offers the first section.
  if (!sections.some((section) => hasSectionRenderer(section.type))) return <EmptyPageCard editable={canvas.editable} allHidden={allHidden} onAction={postAction} />;
  const popups = sectionPopups(sections, locale, readers);
  const bands = bandPositions(sections, locale, readers);
  const lastBand = lastBandPosition(bands);
  // As on the site: a page whose map loads on demand leaves the «Google Maps» chip out of its profile links.
  const pageHasMap = pageDrawsMap(sections, locale, readers);
  return (
    <>
      {sections.map((section, position) => {
        if (!hasSectionRenderer(section.type)) return null;
        return (
          <MemoPreviewSection
            key={`${marks.keys[position]}-${marks.epochs?.[position] ?? 0}`}
            entry={entries[position]}
            section={section}
            index={marks.indices[position]}
            position={position}
            pageHasMap={pageHasMap}
            bandPosition={bands[position]}
            bandLast={bands[position] === lastBand}
            frameClass={bandFrame && bandFrameClass(bandFrame, bands[position] === 0, bands[position] === lastBand)}
            locale={locale}
            readers={readers}
            siteVersion={siteVersion}
          />
        );
      })}
      {/* The page's pop-ups, outside every section slot, as on the site (audit 38 FREE-1). */}
      {popups.length > 0 ? <PopupDialogs popups={popups} locale={locale} readers={readers} /> : null}
      {/* The entrance script runs in the frame as on the site (design 6.3), whenever the page holds a scroll entrance, and the play script whenever it holds a scroll or click play. */}
      {needsAnimationRuntime([...sections, ...popups.map((popup) => popup.section)], readers.getContent().blocks) ? <AnimationRuntime /> : null}
      {needsAnimationPlays([...sections, ...popups.map((popup) => popup.section)], readers.getContent().blocks, readers.getContent().theme) ? <AnimationPlays /> : null}
    </>
  );
}

interface PreviewSectionProps {
  /** The raw entry: the same object while the section is unchanged (`shareEqual`). */
  entry: RawEntry;
  section: ResolvedSection;
  index: number;
  /** The section's place among the drawn ones: the first opens the page with its `<h1>` (`renderSection`). */
  position: number;
  /** Whether another section of the page draws a map that loads on demand (`pageDrawsMap`, as on the site). */
  pageHasMap: boolean;
  /** The section's place among the sections that draw something: the colour of its band (`bandPositions`, as on the site); null = no band. */
  bandPosition: number | null;
  /** Whether its band is the page's last (the footer follows it). */
  bandLast: boolean;
  /** The classes of the frame inside its band (a legal page's column), or undefined. */
  frameClass?: string;
  locale: Locale;
  readers: Readers;
  siteVersion: number;
}

/** One section in its slot, behind its own error boundary: a section that fails to draw leaves the rest (E-2). */
function PreviewSection({ section, index, position, pageHasMap, bandPosition, bandLast, frameClass, locale, readers }: PreviewSectionProps) {
  // A section with its own entrance carries its `data-ra-*` marks on its slot, as the site's wrapper does (`sectionWrapperMotion`).
  const entrance = sectionWrapperMotion(section);
  return (
    <SectionSlot index={index} type={section.type} motion={section.motion} {...(entrance ? { animation: entrance } : {})}>
      {/* The band of `theme.sections.background` sits inside the slot, as on the site; the focus never does (a section being edited is never dimmed). */}
      {withSectionBand(
        <SectionErrorBoundary resetToken={section}>
          <SectionBody section={section} position={position} locale={locale} readers={readers} pageHasMap={pageHasMap} />
        </SectionErrorBoundary>,
        readers.getContent().theme,
        bandPosition,
        false,
        bandLast,
        frameClass,
        bandPosition === 0 && section.type === HERO_SECTION_TYPE,
      )}
    </SectionSlot>
  );
}

/**
 * Whether a section draws exactly what it drew before: its entry is the same object, under the same site
 * version, at the same place. `section` and `readers` are new with every message but follow from those.
 */
export function samePreviewSection(prev: PreviewSectionProps, next: PreviewSectionProps): boolean {
  return (
    prev.entry === next.entry &&
    prev.siteVersion === next.siteVersion &&
    prev.index === next.index &&
    prev.position === next.position &&
    prev.pageHasMap === next.pageHasMap &&
    prev.bandPosition === next.bandPosition &&
    prev.bandLast === next.bandLast &&
    prev.frameClass === next.frameClass &&
    prev.locale === next.locale &&
    prev.section.type === next.section.type
  );
}

const MemoPreviewSection = memo(PreviewSection, samePreviewSection);

/** The registry entry's markup, rendered inside the section's boundary so a throw in it is caught there. */
function SectionBody({ section, position, locale, readers, pageHasMap }: { section: ResolvedSection; position: number; locale: Locale; readers: Readers; pageHasMap: boolean }) {
  return renderSection(section, position, locale, readers, false, pageHasMap);
}

/**
 * One section's error boundary in the preview (E-2): a section that cannot be drawn (a malformed value from a
 * hand-edited or imported document) shows a small box in its place, and the rest of the page stays. Tried again
 * when the section changes (`resetToken`).
 */
export class SectionErrorBoundary extends Component<{ resetToken: unknown; children: ReactNode }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[admin/preview] section render failed", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetToken: unknown }) {
    if (this.state.error && prev.resetToken !== this.props.resetToken) this.setState({ error: null });
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="editor-empty-card" role="note" {...{ [EDITOR_CHROME]: "" }}>
        <p>{ui(SECTION_ERROR_NOTICE)}</p>
      </div>
    );
  }
}

/** Elements whose text is never a field: not drawn, or a form control's own. */
const NOT_A_FIELD = new Set(["SCRIPT", "STYLE", "TEMPLATE", "NOSCRIPT", "TITLE", "TEXTAREA", "SELECT", "OPTION"]);
/** Elements a field may be found on but never edited in place (Space or Enter would press them). */
const NOT_INLINE = new Set(["BUTTON", "SUMMARY"]);

/**
 * Marks which element shows which prop (`data-field`, DESIGN §3.5 "Field marks") whenever the site or the
 * targets are drawn anew (`site` is the memoized site element: a selection alone walks nothing), and again
 * when a section redraws on its own. After a render only the slots whose targets changed are walked (a keystroke
 * marks its own section, not the page: `markFields`). Renders nothing; runs before `CanvasOverlay` measures, so the selected
 * field's outline finds its mark. The section being edited in place is left alone.
 *
 * The observer ignores the editor's own chrome (the overlay's toolbar and outlines, the notices, the empty
 * cards' buttons), and the DOM changes of a commit this effect has just marked are dropped (`takeRecords`), so
 * the page is walked again only when something outside a render changed it (a carousel, a lazy section).
 */
function FieldMarks({
  targets,
  site,
  sections,
  editing,
}: {
  targets: ReadonlyMap<number, SlotTargets>;
  site: ReactNode;
  /** The drawn sections (`PreviewSections`): a section remounted after an inline edit is marked in the same commit. */
  sections: PreviewSectionsValue;
  editing: RefObject<InlineEdit | null>;
}) {
  const markRef = useRef<() => void>(() => {});
  const observerRef = useRef<MutationObserver | null>(null);
  // Which targets each slot element was last marked with: a slot drawn by the same section and the same targets is
  // left alone after a render (A-2); a change outside a render (the observer) marks every slot again.
  const [marked] = useState(() => new WeakMap<Element, SlotTargets>());
  useLayoutEffect(() => {
    markRef.current = () => markFields(targets, editing.current?.element ?? null, new WeakMap());
    markFields(targets, editing.current?.element ?? null, marked);
    // This commit's own DOM changes are marked now: no second walk for them.
    observerRef.current?.takeRecords();
  }, [targets, site, sections, editing, marked]);
  useEffect(() => {
    let frame = 0;
    const observer = new MutationObserver((records) => {
      if (frame || !records.some(outsideChrome)) return;
      frame = requestAnimationFrame(() => {
        frame = 0;
        markRef.current();
      });
    });
    observer.observe(document.body, { childList: true, subtree: true });
    observerRef.current = observer;
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      observerRef.current = null;
    };
  }, []);
  return null;
}

/** A DOM change in the site itself, not in the editor's chrome. */
function outsideChrome(record: MutationRecord): boolean {
  const node = record.target;
  const element = node instanceof Element ? node : node.parentElement;
  return element !== null && element.closest(`[${EDITOR_CHROME}]`) === null;
}

function soleText(element: Element): string | null {
  if (NOT_A_FIELD.has(element.tagName)) return null;
  const only = element.childNodes.length === 1 ? element.firstChild : null;
  return only && only.nodeType === Node.TEXT_NODE ? only.nodeValue : null;
}

/**
 * Marks the fields of every slot whose targets differ from the ones it was last marked with (`marked`, updated
 * here); pass an empty map to mark every slot.
 */
function markFields(targets: ReadonlyMap<number, SlotTargets>, editingElement: Element | null, marked: WeakMap<Element, SlotTargets>) {
  for (const slot of document.querySelectorAll("[data-section-index]")) {
    if (editingElement && slot.contains(editingElement)) continue;
    const found = targets.get(Number(slot.getAttribute("data-section-index")));
    if (found && marked.get(slot) === found) continue;
    for (const old of slot.querySelectorAll("[data-field]")) {
      old.removeAttribute("data-field");
      old.removeAttribute("data-field-inline");
      old.removeAttribute(FIELD_ITEM_ATTRIBUTE);
    }
    marked.delete(slot);
    if (!found) continue;
    marked.set(slot, found);
    const elements = [...slot.querySelectorAll("*")].filter((el) => !el.closest(`[${EDITOR_CHROME}], [data-editor-empty]`));
    matchTextTargets(found.text, elements.map(soleText)).forEach((target, i) => {
      if (!target) return;
      elements[i].setAttribute("data-field", target.name);
      if (!target.inline || NOT_INLINE.has(elements[i].tagName)) elements[i].setAttribute("data-field-inline", "false");
    });
    const images = elements.filter((el) => el.tagName === "IMG");
    matchMediaTargets(found.media, images.map((img) => img.getAttribute("src"))).forEach((target, i) => {
      if (!target) return;
      images[i].setAttribute("data-field", target.name);
      images[i].setAttribute("data-field-inline", "false");
      if (target.item !== null) images[i].setAttribute(FIELD_ITEM_ATTRIBUTE, String(target.item));
    });
  }
}

function DisabledRibbon() {
  return (
    <div
      role="status"
      className="fixed inset-x-0 bottom-0 z-50 bg-destructive px-4 py-1.5 text-center text-xs font-medium tracking-wide text-white"
    >
      {ui(DISABLED_RIBBON)}
    </div>
  );
}

/**
 * A draft whose `vertical` mismatches a reader (`narrowToDoctor` on a
 * document of another vertical), or any render error, lands here instead of a blank
 * iframe (design A4). Logged to the console; the editor keeps working. The
 * boundary retries on the next message (`resetToken` changes per message),
 * so fixing the offending field clears the notice by itself.
 */
class PreviewErrorBoundary extends Component<
  { resetToken: unknown; children: ReactNode },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("[admin/preview] render failed", error, info.componentStack);
  }

  componentDidUpdate(prev: { resetToken: unknown }) {
    if (this.state.error && prev.resetToken !== this.props.resetToken) this.setState({ error: null });
  }

  render() {
    if (this.state.error) {
      return (
        <main className="min-h-screen px-6 py-8 text-sm">
          <p>
            {ui(ERROR_PREFIX)}
            {this.state.error.message}
          </p>
        </main>
      );
    }
    return this.props.children;
  }
}

/* ------------------------------------------------------------------------
 * Step-1 fallback: the generic, type-agnostic field renderer from plan 15
 * task 16 for pages whose bodies are not registry sections yet. It walks
 * whatever `props` a section actually has and shows every field, so every
 * editor edit is visible here immediately, even though the layout isn't
 * the production one. Removed in step 2 (the page registry).
 * ---------------------------------------------------------------------- */

type Page = NonNullable<ReturnType<Readers["getPage"]>>;

/** Blocks flagged `hidden: true` (plan 15 task 12) — never placed inline on
 * any page; rendered once each, off-screen by default, and revealed purely
 * by CSS `:target` when a `FreeformElement.modalBlockId` link (built inside
 * `ElementCard` below) points its `href` at `#modal-<blockId>`. */
function hiddenBlocks(content: Content): [string, Content["blocks"][string]][] {
  return Object.entries(content.blocks).filter(([, b]) => b.hidden);
}

function FallbackBody({ readers, page, locale }: { readers: Readers; page: Page; locale: Locale }) {
  const siteName = L(readers.content.identity.name, locale) || "—";
  return (
    <main className="preview-root">
      <style>{FALLBACK_STYLES}</style>
      <header className="preview-chrome">
        <h1 className="preview-chrome-title">{siteName}</h1>
        <p className="preview-chrome-sub">/{page.slug}</p>
        <p className="preview-notice">{ui(FALLBACK_NOTICE)}</p>
      </header>
      {page.sections.map((section, index) => (
        <SectionCard key={index} type={section.type} props={section.props} mediaUrl={readers.mediaUrl} />
      ))}
      {hiddenBlocks(readers.content).map(([id, block]) => (
        <div id={`modal-${id}`} className="preview-modal" key={id}>
          <div className="preview-modal-body">
            <a href="#" className="preview-modal-close" aria-label="Κλείσιμο">
              ×
            </a>
            <SectionCard type={block.type} props={resolveLocale(block.props, locale)} mediaUrl={readers.mediaUrl} />
          </div>
        </div>
      ))}
    </main>
  );
}

function SectionCard({ type, props, mediaUrl }: { type: string; props: Record<string, unknown>; mediaUrl: MediaUrl }) {
  const label = sectionTypeLabel(type);
  return (
    <section className="preview-section">
      <p className="preview-section-badge">{label}</p>
      <PropsFields props={props} mediaUrl={mediaUrl} />
    </section>
  );
}

const IMAGE_KEYS = new Set(["photo", "portrait", "defaultIcon"]);
const EMPHASIS_KEYS = new Set(["kicker", "title", "doctorName", "heading"]);
/** Rendered specially by `ElementCard` below, not the generic `PropField`
 * fallback (plan 15 task 12) — see that component's own docblock. */
const ELEMENTS_KEY = "elements";

function PropsFields({ props, mediaUrl }: { props: Record<string, unknown>; mediaUrl: MediaUrl }) {
  const entries = Object.entries(props).filter(
    ([k, v]) => k !== ELEMENTS_KEY && v !== null && v !== undefined && v !== "",
  );
  const elements = Array.isArray(props[ELEMENTS_KEY]) ? (props[ELEMENTS_KEY] as unknown[]) : [];
  if (entries.length === 0 && elements.length === 0) {
    return <p className="preview-section-empty">{ui("Χωρίς περιεχόμενο.")}</p>;
  }
  const images = entries.filter(([k, v]) => IMAGE_KEYS.has(k) && typeof v === "string");
  return (
    <div className="preview-section-fields">
      {images.map(([k, v]) => {
        const src = mediaUrl(v);
        return src ? <EditorImage key={k} src={src} alt="" className="preview-section-image" width={0} height={0} loading="eager" style={{ width: "auto", height: "auto" }} /> : null;
      })}
      {entries
        .filter(([k]) => !IMAGE_KEYS.has(k))
        .map(([key, value]) => (
          <PropField key={key} label={key} value={value} emphasize={EMPHASIS_KEYS.has(key)} mediaUrl={mediaUrl} />
        ))}
      {elements.length > 0 ? (
        <div className="preview-elements">
          <style>
            {elements
              .map((el, i) => freeformElementCss(elementId(el, i), elementLayoutOverrides(el)))
              .join("\n")}
          </style>
          {elements.map((el, i) => (
            <ElementCard key={elementId(el, i)} el={el} index={i} mediaUrl={mediaUrl} />
          ))}
        </div>
      ) : null}
    </div>
  );
}

function elementId(el: unknown, index: number): string {
  return isRecord(el) && typeof el.id === "string" && el.id ? el.id : `el-${index}`;
}

function normalizeOverride(raw: unknown): {
  x: number | null;
  y: number | null;
  w: number | null;
  h: number | null;
  order: number | null;
  hidden: boolean;
} {
  const o = isRecord(raw) ? raw : {};
  return {
    x: typeof o.x === "number" ? o.x : null,
    y: typeof o.y === "number" ? o.y : null,
    w: typeof o.w === "number" ? o.w : null,
    h: typeof o.h === "number" ? o.h : null,
    order: typeof o.order === "number" ? o.order : null,
    hidden: o.hidden === true,
  };
}

/** Same per-breakpoint `LayoutOverride` shape `src/components/sections/
 * freeform.tsx` (the real renderer) consumes, read defensively from this
 * generic preview's own `unknown` element record. */
function elementLayoutOverrides(el: unknown) {
  const record = isRecord(el) ? el : {};
  const layout = isRecord(record.layout) ? record.layout : {};
  return {
    desktop: normalizeOverride(layout.desktop),
    tablet: normalizeOverride(layout.tablet),
    mobile: normalizeOverride(layout.mobile),
  };
}

/**
 * One `FreeformElement` from a block's/section's `props.elements` (plan 15
 * tasks 9/12 / SPEC.md §3.1/§3.4.2-3): hover/entrance/scroll animation
 * presets, a modal-open target for a button/link, and — via the sibling
 * `<style>` block `PropsFields` injects using the exact same
 * `freeformElementCss` the real renderer uses — the same per-breakpoint
 * grid position a published site would show. A simplified stand-in the
 * same way every other card here is: real, working effects and
 * positioning, just not the production visual design.
 */
function ElementCard({ el, index, mediaUrl }: { el: unknown; index: number; mediaUrl: MediaUrl }) {
  const ref = useRef<HTMLDivElement>(null);
  const [scrolledIntoView, setScrolledIntoView] = useState(false);

  const record = isRecord(el) ? el : {};
  const type = typeof record.type === "string" ? record.type : "text";
  const props = isRecord(record.props) ? record.props : {};
  const layout = isRecord(record.layout) ? record.layout : {};
  const animations = isRecord(layout.animations) ? layout.animations : {};
  const hover = typeof animations.hover === "string" ? animations.hover : "none";
  const entrance = typeof animations.entrance === "string" ? animations.entrance : "none";
  const scroll = typeof animations.scroll === "string" ? animations.scroll : "none";
  const modalBlockId = typeof record.modalBlockId === "string" ? record.modalBlockId : null;
  const hasScrollEffect = scroll !== "none";

  useEffect(() => {
    if (!hasScrollEffect) return;
    const node = ref.current;
    if (!node || typeof IntersectionObserver === "undefined") {
      setScrolledIntoView(true);
      return;
    }
    const observer = new IntersectionObserver(
      (observedEntries) => {
        if (observedEntries.some((e) => e.isIntersecting)) {
          setScrolledIntoView(true);
          observer.disconnect();
        }
      },
      { threshold: 0.2 },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasScrollEffect]);

  const classes = ["preview-element"];
  if (hover === "lift") classes.push("anim-hover-lift");
  if (hover === "glow") classes.push("anim-hover-glow");
  if (entrance === "fade") classes.push("anim-entrance-fade");
  if (entrance === "slide-up") classes.push("anim-entrance-slide-up");
  if (hasScrollEffect) classes.push("anim-scroll-fade-in", scrolledIntoView ? "is-visible" : "is-hidden");

  const label = typeof props.label === "string" ? props.label : typeof props.text === "string" ? props.text : "";

  return (
    <div ref={ref} data-el={elementId(el, index)} className={classes.join(" ")}>
      <p className="preview-element-type">{ui(elementTypeLabel(type))}</p>
      {type === "button" || type === "link" ? (
        <a className="preview-element-trigger" href={modalBlockId ? `#modal-${modalBlockId}` : "#"}>
          {label || "…"}
        </a>
      ) : type === "image" ? (
        (() => {
          const src = mediaUrl(props.src);
          return src ? <EditorImage src={src} alt="" className="preview-section-image" width={0} height={0} loading="eager" style={{ width: "auto", height: "auto" }} /> : null;
        })()
      ) : type === "text" ? (
        <p className="preview-field-text">{label || "…"}</p>
      ) : (
        <PropsFields props={props} mediaUrl={mediaUrl} />
      )}
    </div>
  );
}



function PropField({
  label,
  value,
  emphasize,
  mediaUrl,
}: {
  label: string;
  value: unknown;
  emphasize: boolean;
  mediaUrl: MediaUrl;
}) {
  if (Array.isArray(value)) {
    if (value.length === 0) return null;
    return (
      <div className="preview-field">
        <p className="preview-field-label">{label}</p>
        <ul className="preview-field-list">
          {value.map((item, i) => (
            <li key={i}>
              {item !== null && typeof item === "object" ? (
                <PropsFields props={item as Record<string, unknown>} mediaUrl={mediaUrl} />
              ) : (
                String(item)
              )}
            </li>
          ))}
        </ul>
      </div>
    );
  }
  if (value !== null && typeof value === "object") {
    return (
      <div className="preview-field">
        <p className="preview-field-label">{label}</p>
        <PropsFields props={value as Record<string, unknown>} mediaUrl={mediaUrl} />
      </div>
    );
  }
  return (
    <p className={emphasize ? "preview-field-text preview-field-text-emphasis" : "preview-field-text"}>
      {String(value)}
    </p>
  );
}

/** Scoped to `.preview-*` classes only — the document's base styles now come
 * from `globals.css` (fonts, palette, dark scheme), exactly as on the site.
 * Top padding clears the site's fixed navbar. */
const FALLBACK_STYLES = `
.preview-root { min-height: 100vh; padding: 7rem 1.5rem 4rem; }
.preview-section-empty { color: var(--muted-foreground, #a89f91); font-size: 0.85rem; }
.preview-chrome { border-bottom: 1px solid var(--border, #2a251f); padding-bottom: 1rem; margin-bottom: 1.5rem; }
.preview-chrome-title { margin: 0; font-size: 1.5rem; color: var(--gold, #c9a25f); }
.preview-chrome-sub { margin: 0.25rem 0 0; font-size: 0.8rem; color: var(--muted-foreground, #a89f91); }
.preview-notice { margin: 0.75rem 0 0; font-size: 0.8rem; color: var(--gold, #c9a25f); }
.preview-section { border: 1px solid var(--border, #2a251f); border-radius: 8px; padding: 1rem 1.25rem; margin-bottom: 1rem; background: var(--surface, #161411); }
.preview-section-badge { margin: 0 0 0.75rem; font-size: var(--rs-text-xs, 0.75rem); letter-spacing: 0.08em; text-transform: uppercase; color: var(--gold, #c9a25f); }
.preview-section-fields { display: flex; flex-direction: column; gap: 0.5rem; }
.preview-section-image { max-width: 220px; max-height: 140px; object-fit: cover; border-radius: 6px; }
.preview-field-label { margin: 0; font-size: var(--rs-text-xs, 0.75rem); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted-foreground, #a89f91); }
.preview-field-text { margin: 0.15rem 0 0.5rem; font-size: 0.9rem; line-height: 1.4; }
.preview-field-text-emphasis { font-size: 1.1rem; font-weight: 600; }
.preview-field-list { margin: 0.15rem 0 0.5rem; padding-left: 1.1rem; font-size: 0.85rem; }
.preview-elements { display: grid; grid-template-columns: repeat(12, 1fr); gap: 0.75rem; margin-top: 0.5rem; }
.preview-element { padding: 0.6rem 0; }
.preview-element-type { margin: 0 0 0.2rem; font-size: var(--rs-text-xs, 0.75rem); text-transform: uppercase; letter-spacing: 0.06em; color: var(--muted-foreground, #a89f91); }
.preview-element-trigger { display: inline-block; padding: 0.4rem 0.9rem; border-radius: 999px; background: var(--gold, #c9a25f); color: #16130e; text-decoration: none; font-size: 0.85rem; font-weight: 600; transition: transform 0.15s ease, box-shadow 0.15s ease; }
.anim-hover-lift:hover { transform: translateY(-4px); }
.anim-hover-glow:hover { box-shadow: 0 0 14px var(--gold, #c9a25f); }
@keyframes previewFadeIn { from { opacity: 0; } to { opacity: 1; } }
@keyframes previewSlideUp { from { opacity: 0; transform: translateY(18px); } to { opacity: 1; transform: translateY(0); } }
.anim-entrance-fade { animation: previewFadeIn 0.5s ease both; }
.anim-entrance-slide-up { animation: previewSlideUp 0.5s ease both; }
.anim-scroll-fade-in { transition: opacity 0.5s ease, transform 0.5s ease; }
.anim-scroll-fade-in.is-hidden { opacity: 0; transform: translateY(14px); }
.anim-scroll-fade-in.is-visible { opacity: 1; transform: translateY(0); }
.preview-modal { display: none; position: fixed; inset: 0; align-items: center; justify-content: center; padding: 2rem; background: rgba(0, 0, 0, 0.6); z-index: 50; }
.preview-modal:target { display: flex; }
.preview-modal-body { position: relative; max-width: 420px; width: 100%; padding: 1.5rem; border: 1px solid var(--border, #2a251f); border-radius: 8px; background: var(--surface, #161411); }
.preview-modal-close { position: absolute; top: 0.4rem; right: 0.7rem; font-size: 1.25rem; line-height: 1; color: var(--muted-foreground, #a89f91); text-decoration: none; }
`;
