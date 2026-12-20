"use client";

import { ChevronDown } from "lucide-react";
import { useCallback, useDeferredValue, useEffect, useId, useLayoutEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from "react";
import { SETTINGS_PANEL_FROM, SETTINGS_PANEL_QUERY, SETTINGS_PANEL_WIDTH_NARROW, SETTINGS_PANEL_WIDTH_VAR } from "@/lib/admin-layout";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { saveStatusShortLabel, showsRetryLine, type SaveFailure, type SaveState } from "@/lib/save-policy";
import { openFoldsAround, siteFieldTarget } from "@/lib/settings-focus";
import { activeCardAtTop } from "@/lib/settings-sheet-index";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "../field-size";
import { AUTOFOCUS, Dialog } from "../dialogs";
import { useEditor, type EditorTab, type SiteGroup, type SiteGroupFocus } from "../editor-context";
import { useMediaQuery } from "../shell/frame-hooks";
import { RetryLine } from "../shell/editor-notices";
import type { Notice } from "../shell/shell-types";
import { noticeHoldHandlers, type NoticeHoldSource } from "../shell/use-notice";
import TabBlocks from "../tab-blocks";
import TabForms from "../tab-forms";
import TabMedia from "../tab-media";
import { SITE_GROUP_HINTS, useSiteGroupForms } from "../tab-site";
import TabStyle from "../tab-style";
import { SubgroupLevelProvider } from "../ui-kit/subgroup-title";
import type { PanelProps } from "./panel-props";
import { cardOfTab, isCardOpen, isSiteGroupCard, preferredMatch, SETTINGS_CARDS, settingsCardElementId, sheetCoversBar, textMatchesQuery, toggledInSearch, type SettingsCardId } from "./settings-cards";

/** What the former tabs hold, said under their card's name (the site groups use `SITE_GROUP_HINTS`). */
const TAB_CARD_HINTS: Readonly<Record<"media" | "forms" | "blocks", string>> = {
  media: "Εδώ ανεβάζετε και οργανώνετε τις φωτογραφίες και τα αρχεία του ιστότοπου.",
  forms: "Εδώ ορίζετε τις φόρμες του ιστότοπου και πού στέλνονται τα μηνύματά τους.",
  blocks: "Οι κοινές ενότητες μοιράζονται σε πολλές σελίδες: μια αλλαγή τους ισχύει παντού.",
};

/** The card the sheet opens at when nothing names one. */
/** The sheet's save chip: where the keyboard goes when the retry line goes (the page behind the modal sheet is inert). */
export const SETTINGS_SHEET_FOCUS_ID = "settings-sheet-save-chip";
const FIRST_CARD: SettingsCardId = SETTINGS_CARDS[0].id;

/** The hint of card `id`, or null (Στυλ says what it holds in its own first line). */
function cardHint(id: SettingsCardId): string | null {
  if (isSiteGroupCard(id)) return SITE_GROUP_HINTS[id];
  if (id === "style") return null;
  return TAB_CARD_HINTS[id];
}

/** The cards whose text holds every word of `query`, by reading what each card shows; null for a blank query. */
function matchingCards(root: HTMLElement, query: string): Set<SettingsCardId> | null {
  if (query.trim() === "") return null;
  const found = new Set<SettingsCardId>();
  for (const card of root.querySelectorAll<HTMLElement>("[data-settings-card]")) {
    if (textMatchesQuery(card.textContent ?? "", query)) found.add(card.dataset.settingsCard as SettingsCardId);
  }
  return found;
}

/** The texts of a card that name a field (not its help text). */
const FIELD_LABEL_SELECTOR = "label, legend, summary, h4";

/** The matching cards of `root` in document order, each with whether its heading or a field label matches `query`. */
function cardHits(root: HTMLElement, query: string): { id: SettingsCardId; headingHit: boolean; labelHit: boolean }[] {
  const hits: { id: SettingsCardId; headingHit: boolean; labelHit: boolean }[] = [];
  for (const card of root.querySelectorAll<HTMLElement>("[data-settings-card]")) {
    if (!textMatchesQuery(card.textContent ?? "", query)) continue;
    const headingHit = textMatchesQuery(card.querySelector("h3")?.textContent ?? "", query);
    const labelHit = Array.from(card.querySelectorAll(FIELD_LABEL_SELECTOR)).some((label) => textMatchesQuery(label.textContent ?? "", query));
    hits.push({ id: card.dataset.settingsCard as SettingsCardId, headingHit, labelHit });
  }
  return hits;
}

/** One entry of `SETTINGS_CARDS`. */
type SettingsCardEntry = (typeof SETTINGS_CARDS)[number];

/** A site group with plain forms (not «Για προχωρημένους»). */
type PlainSiteGroup = Exclude<SiteGroup, "advanced">;

/** The site groups' forms as `useSiteGroupForms` hands them over. */
interface SiteGroupFormsProps {
  forms: (id: PlainSiteGroup) => ReactNode;
  advancedForms: ReactNode;
  jsonSwitch: ReactNode;
  translation: ReactNode;
}

/** A jump to a card: the card, whether its heading takes the keyboard, and a field of it that does instead. */
interface CardJump {
  id: SettingsCardId;
  focus: boolean;
  field?: string;
}

/**
 * The jump the shell's request asks for: the group a focus request names (and its field, which takes the keyboard), else the
 * card of the tab the shell stands on. «Ιστότοπος» asks for none: it opens at the top, with the keyboard in the search box
 * (the dialog's autofocus). A block asked for focus takes it on its own button (`TabBlocks`), so its card is only brought into view.
 */
function requestedJump(siteFocus: SiteGroupFocus | null, tab: EditorTab, blockAsked: boolean): CardJump | null {
  if (siteFocus) return { id: siteFocus.group, focus: true, field: siteFocus.field };
  const id = cardOfTab(tab);
  if (!id || tab === "site") return null;
  return { id, focus: !blockAsked };
}

interface SheetProps {
  onClose: () => void;
  /** The last action's notice (`useNotice`), drawn in the footer of the full modal sheet: the one under the bar is inert behind it (not beside the panel, where the bar stays live). */
  notice: Notice | null;
  /** The notice's «Αναίρεση» button when the footer draws it (the full modal sheet), which the keyboard can reach. */
  noticeActionRef: RefObject<HTMLButtonElement | null>;
  /** `useNotice`'s `holdNotice`: the footer's copy of a commit line waits out its 8 s while the pointer or the keyboard is on it, as the bar's does. */
  onHoldNotice?: (source: NoticeHoldSource, held: boolean) => void;
  /** The failed save's sentence, or null: said in the footer of the full modal sheet, whose bar is inert (EDITOR2-02); beside the panel the bar's alert says it. */
  saveFailure: string | null;
  /** The save state, shown as a chip in the sheet's head at all times (the bar's own status is behind a full sheet). */
  saveState: SaveState;
  /** A history version is only being looked at: the chip says «Προβολή έκδοσης», as the bar does (UXF3-B). */
  previewing?: boolean;
  /** The failed save's automatic retry, drawn under the alert in the footer of the full modal sheet (UXF-18; the bar's own line is inert behind it). */
  retry?: { failure: SaveFailure | null; retryAt: number | null; onRetryNow: () => void };
  /** Every card open at once (the tests that read the whole sheet at once); the shell never sets it. */
  allCardsOpen?: boolean;
}

/**
 * «Ρυθμίσεις ιστότοπου» (plan 62 Phase 5, PHASE5 §1.3; UXF-14): one side sheet with every setting of the site — the
 * former tabs Ιστότοπος, Στυλ, Πολυμέσα, Φόρμες and «Κοινές ενότητες» — as cards in `SETTINGS_CARDS` order and «Αναζήτηση ρυθμίσεων…»
 * above, which hides the cards that do not hold the typed words.
 *
 * - From 1100 px wide it is a panel (400 px, 480 px from 1280 px) beside the live preview (not modal: `Dialog`'s `modal={false}`); narrower it is
 *   the full modal sheet, with an index of the cards on the left, and under 900 px a «Μετάβαση σε…» list instead of it.
 * - The cards are an accordion: one open at a time, the others only a heading (their body is not drawn until opened).
 *   A search draws every card to read it, shows the cards that match and opens the first of them.
 * - The index marks the card at the top of the view (`activeCardAtTop`).
 *
 * The shell mounts it while `panes.tab` is not «pages». It opens at the card of that tab, or at the group a
 * focus request names (`panes.siteFocus`: «Άνοιγμα στις ρυθμίσεις», a refused field's «Μετάβαση»), whose field
 * then takes the keyboard. A jump to a block («Άνοιγμα κοινής ενότητας») opens «Κοινές ενότητες», where the block takes it.
 */
export function SiteSettingsSheet(props: PanelProps & SheetProps) {
  const { panes, siteMedia, content, advanced, setAdvanced, activeBlockId, setActiveBlockId, onClose, notice, noticeActionRef, onHoldNotice, saveFailure, saveState, previewing, retry, allCardsOpen = false } = props;
  const { tab, siteFocus, onSiteFocusHandled, blockFocus, onBlockFocusHandled, effectiveDevice } = panes;
  const { readOnly } = useEditor();
  const bodyRef = useRef<HTMLDivElement>(null);
  const searchId = useId();
  const jumpId = useId();
  const titleBase = useId();
  const sidePanel = useMediaQuery(SETTINGS_PANEL_QUERY);
  // Only the full modal sheet makes the bar inert, so only it draws its own copies of the notice and the alert.
  const drawsNotices = sheetCoversBar(true, sidePanel);
  const [query, setQuery] = useState("");
  // The search reads the cards as drawn, which takes every card's body: the keystroke is never held up by that.
  const settledQuery = useDeferredValue(query);
  const searching = settledQuery.trim() !== "";
  const [matches, setMatches] = useState<Set<SettingsCardId> | null>(null);
  const [current, setCurrent] = useState<SettingsCardId | null>(null);
  const [openCard, setOpenCard] = useState<SettingsCardId | null>(() => siteFocus?.group ?? cardOfTab(tab) ?? FIRST_CARD);
  const { forms, advancedForms, jsonSwitch, translation } = useSiteGroupForms(content, advanced, setAdvanced);
  // The same array until the forms change, so the memo'd blocks library is not drawn again by a keystroke elsewhere.
  const formIds = useMemo(() => content.forms.map((form) => form.id), [content.forms]);

  // While a search is typed every card is drawn (to be read) and open; a heading clicked then closes its card, remembered here.
  const [closedInSearch, setClosedInSearch] = useState<ReadonlySet<SettingsCardId>>(new Set());
  if (!searching && closedInSearch.size > 0) setClosedInSearch(new Set());
  const isOpen = (id: SettingsCardId) => isCardOpen(id, { allCardsOpen, searching, openCard, closedInSearch });

  // The search reads the cards as drawn: run again when the words, the document or the sheet's frame change.
  useLayoutEffect(() => {
    const root = bodyRef.current;
    if (!root) return;
    const found = matchingCards(root, settledQuery);
    setMatches(found);
    // The card whose heading (else field label, else help text) matches is the open one, so clearing the search leaves the operator on it.
    const preferred = found ? preferredMatch(cardHits(root, settledQuery)) : null;
    if (preferred) setOpenCard(preferred);
  }, [settledQuery, content, sidePanel]);

  // A new search brings the first matching field of that card into view (once per search, not at each edit of the document);
  // the keyboard stays in the search box. A passive effect: it runs after the cards that do not match are hidden.
  const scrolledForQuery = useRef("");
  useEffect(() => {
    if (!matches || scrolledForQuery.current === settledQuery) return;
    scrolledForQuery.current = settledQuery;
    const root = bodyRef.current;
    if (!root) return;
    const id = preferredMatch(cardHits(root, settledQuery));
    const card = id ? document.getElementById(settingsCardElementId(id)) : null;
    const target = Array.from(card?.querySelectorAll<HTMLElement>(FIELD_LABEL_SELECTOR) ?? []).find((label) => textMatchesQuery(label.textContent ?? "", settledQuery));
    if (!target) return;
    openFoldsAround(target);
    target.scrollIntoView({ block: "center" });
  }, [settledQuery, matches]);

  /** The index marks the card at the top of the sheet's scrolling body (see `activeCardAtTop`). */
  const markCardAtTop = useCallback(() => {
    const root = bodyRef.current;
    const scroller = root?.closest<HTMLElement>(".admin-dialog-body");
    if (!root || !scroller) return;
    const shown = Array.from(root.querySelectorAll<HTMLElement>("[data-settings-card]")).filter((card) => !card.hidden);
    if (shown.length === 0) return;
    // A jump puts a card at its `scroll-margin-top` under the sticky search: that line is the top of the view.
    const margin = Number.parseFloat(getComputedStyle(shown[0]).scrollMarginTop) || 0;
    const sheetTop = scroller.getBoundingClientRect().top + margin;
    const tops = shown.map((card) => ({ id: card.dataset.settingsCard as SettingsCardId, top: card.getBoundingClientRect().top }));
    setCurrent(activeCardAtTop(tops, sheetTop));
  }, []);
  useEffect(() => {
    const scroller = bodyRef.current?.closest<HTMLElement>(".admin-dialog-body");
    if (!scroller) return;
    scroller.addEventListener("scroll", markCardAtTop, { passive: true });
    return () => scroller.removeEventListener("scroll", markCardAtTop);
  }, [markCardAtTop, sidePanel]);
  // An opened or hidden card moves the others without a scroll: mark again. A passive effect: the dialog (our child) opens in
  // its own passive effect, and a closed dialog has no boxes to read.
  useEffect(markCardAtTop, [markCardAtTop, openCard, matches, searching, sidePanel]);

  /** Card `id`, scrolled to the top of the sheet; its heading takes the keyboard if `focus`. */
  const showCard = useCallback((id: SettingsCardId, focus: boolean) => {
    const card = document.getElementById(settingsCardElementId(id));
    if (!card) return;
    card.scrollIntoView({ block: "start" });
    if (focus) card.querySelector<HTMLElement>("h3 button")?.focus();
  }, []);
  /** Field `field` (a document path) of card `id` takes the keyboard; the card's heading when it is not found. */
  const showField = useCallback(
    (id: SettingsCardId, field: string | undefined) => {
      const card = document.getElementById(settingsCardElementId(id));
      const target = card && field ? siteFieldTarget(card, field) : null;
      if (!target) {
        showCard(id, true);
        return;
      }
      openFoldsAround(target);
      target.focus();
      target.scrollIntoView({ block: "center" });
    },
    [showCard],
  );

  // A jump (an index click, a heading, a request from the shell) opens its card, and once the card's body is drawn the effect
  // below scrolls to it (or to its field). Each jump is a new object, so jumping to the open card scrolls again. A passive
  // effect, not a layout one: on the sheet's first open the dialog (our child) is still closed (display: none) until its own
  // passive effect has opened it and put the keyboard in the search box; only then can the jump scroll and take the focus.
  const [jump, setJump] = useState<CardJump | null>(() => requestedJump(siteFocus, tab, blockFocus !== null));
  const jumpToCard = useCallback((next: CardJump) => {
    setOpenCard(next.id);
    // A card closed by hand during a search opens again for the jump.
    setClosedInSearch((closed) => (closed.has(next.id) ? toggledInSearch(closed, next.id) : closed));
    setJump(next);
  }, []);
  useEffect(() => {
    if (!jump) return;
    if (jump.field) showField(jump.id, jump.field);
    else showCard(jump.id, jump.focus);
    // The scroll marks the card at the top by itself; a jump that did not scroll (already there) is marked here.
    markCardAtTop();
  }, [jump, showCard, showField, markCardAtTop]);

  // The shell's request changed (the group a focus request names, or the tab the shell stands on): jump there. Adjusted while
  // rendering, not in an effect, so the sheet never draws the old card first.
  const requestKey = siteFocus ? `focus-${siteFocus.nonce}` : `tab-${tab}`;
  const [seenRequestKey, setSeenRequestKey] = useState(requestKey);
  if (seenRequestKey !== requestKey) {
    setSeenRequestKey(requestKey);
    const requested = requestedJump(siteFocus, tab, blockFocus !== null);
    if (requested) {
      setOpenCard(requested.id);
      setJump(requested);
    }
  }
  // The request is answered once the sheet has it.
  useEffect(() => {
    if (siteFocus) onSiteFocusHandled(siteFocus.nonce);
  }, [siteFocus, onSiteFocusHandled]);

  /** A click on a card's heading: opens it (and closes the one that was open), or closes it again. */
  const toggleCard = (id: SettingsCardId) => {
    if (searching) {
      setClosedInSearch((closed) => toggledInSearch(closed, id));
      return;
    }
    if (openCard === id) setOpenCard(null);
    else jumpToCard({ id, focus: false });
  };

  const visible = (id: SettingsCardId) => matches === null || matches.has(id);
  const visibleCards = SETTINGS_CARDS.filter((card) => visible(card.id));
  const shownCount = visibleCards.length;

  return (
    <Dialog
      // The mode (modal or not) is fixed per mounted dialog: crossing 1100 px draws it again (the sheet's own state stays).
      key={sidePanel ? "panel" : "full"}
      open
      lightDismiss={false}
      title="Ρυθμίσεις ιστότοπου"
      onClose={onClose}
      wide={!sidePanel}
      modal={!sidePanel}
      placement="side"
      className="settings-sheet"
      undoSheet
      headerExtra={
        // AUD-09-c-008: beside the preview the bar shows the state once, so the chip stays for the modal sheet (it covers the bar, and the retry line hands the keyboard to the chip) or a failure.
        // No live region: autosave would read every «Αποθήκευση…» and «Αποθηκεύτηκε» aloud; a failure has its alert.
        drawsNotices || saveState === "error" ? <SiteSettingsSheetSaveChip saveState={saveState} previewing={previewing} /> : null
      }
      footer={
        <SiteSettingsSheetFooter
          drawsNotices={drawsNotices}
          saveFailure={saveFailure}
          retry={retry}
          saveState={saveState}
          notice={notice}
          noticeActionRef={noticeActionRef}
          onHoldNotice={onHoldNotice}
          onClose={onClose}
        />
      }
    >
      <style href="admin-settings-sheet" precedence="default">
        {SHEET_STYLES}
      </style>
      <div className="settings-top">
        <SiteSettingsSheetJump jumpId={jumpId} current={current} cards={visibleCards} onJump={jumpToCard} />
        <SiteSettingsSheetSearch searchId={searchId} query={query} onQueryChange={setQuery} />
      </div>
      <SiteSettingsSheetStatus noMatch={matches !== null && shownCount === 0} />
      <div className="settings-hub">
        <SiteSettingsSheetIndex current={current} cards={visibleCards} onJump={jumpToCard} />
        <div ref={bodyRef} className="settings-cards">
          {SETTINGS_CARDS.map((card) => (
            <SiteSettingsSheetCard key={card.id} card={card} titleBase={titleBase} expanded={isOpen(card.id)} searching={searching} shown={visible(card.id)} onToggle={toggleCard}>
              <SiteSettingsSheetCardBody
                id={card.id}
                panes={panes}
                siteMedia={siteMedia}
                content={content}
                activeBlockId={activeBlockId}
                setActiveBlockId={setActiveBlockId}
                formIds={formIds}
                readOnly={readOnly}
                forms={forms}
                advancedForms={advancedForms}
                jsonSwitch={jsonSwitch}
                translation={translation}
              />
            </SiteSettingsSheetCard>
          ))}
        </div>
      </div>
    </Dialog>
  );
}

/** The sheet's save chip in the dialog head. */
function SiteSettingsSheetSaveChip({ saveState, previewing }: { saveState: SaveState; previewing?: boolean }) {
  return (
    <p id={SETTINGS_SHEET_FOCUS_ID} tabIndex={-1} className="settings-save-chip" data-save-state={saveState}>
      {saveStatusShortLabel(saveState, { previewing })}
    </p>
  );
}

/** The footer of the dialog: the failed save's alert and retry line, the last notice (full modal sheet only), and «Κλείσιμο». */
function SiteSettingsSheetFooter(props: Pick<SheetProps, "saveFailure" | "saveState" | "retry" | "notice" | "noticeActionRef" | "onHoldNotice" | "onClose"> & { drawsNotices: boolean }) {
  const { drawsNotices, saveFailure, retry, saveState, notice, noticeActionRef, onHoldNotice, onClose } = props;
  return (
    <>
      {/* Always in the page, so a new sentence is announced (as `EditorNotices`'s alert). Beside the panel the bar's own alert speaks. */}
      {drawsNotices ? (
        <p className={saveFailure ? "settings-notice editor-notice-error" : "visually-hidden"} role="alert">
          {saveFailure ?? ""}
        </p>
      ) : null}
      {drawsNotices && retry && showsRetryLine(retry.failure, saveState) ? <RetryLine retryAt={retry.retryAt} saving={saveState === "saving"} onRetryNow={retry.onRetryNow} focusTargetId={SETTINGS_SHEET_FOCUS_ID} /> : null}
      {notice && drawsNotices ? (
        <p className={`settings-notice editor-notice-${notice.kind}`} {...(onHoldNotice ? noticeHoldHandlers(onHoldNotice) : {})}>
          {notice.text}
          {notice.action ? (
            <button ref={noticeActionRef} type="button" className="button-ghost" onClick={notice.action.run}>
              {ui(notice.action.label)}
            </button>
          ) : null}
          {notice.secondAction ? (
            <button type="button" className="button-ghost" onClick={notice.secondAction.run}>
              {ui(notice.secondAction.label)}
            </button>
          ) : null}
        </p>
      ) : null}
      <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onClose}>
        {ui("Κλείσιμο")}
      </button>
    </>
  );
}

/** The «Μετάβαση σε…» list (shown under 900 px) of the cards that match the search. */
function SiteSettingsSheetJump({ jumpId, current, cards, onJump }: { jumpId: string; current: SettingsCardId | null; cards: readonly SettingsCardEntry[]; onJump: (jump: CardJump) => unknown }) {
  return (
    <div className="admin-dialog-field settings-jump">
      <label htmlFor={jumpId} className="visually-hidden">
        {ui("Μετάβαση σε…")}
      </label>
      <select
        id={jumpId}
        className={`admin-dialog-input ${fieldSizeClass("", "select")}`}
        value={current ?? ""}
        onChange={(event) => onJump({ id: event.target.value as SettingsCardId, focus: false })}
      >
        <option value="" disabled>
          {ui("Μετάβαση σε…")}
        </option>
        {cards.map((card) => (
          <option key={card.id} value={card.id}>
            {ui(card.label)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The «Αναζήτηση ρυθμίσεων…» box, which takes the keyboard when the dialog opens. */
function SiteSettingsSheetSearch({ searchId, query, onQueryChange }: { searchId: string; query: string; onQueryChange: (query: string) => unknown }) {
  return (
    <div className="admin-dialog-field settings-search">
      <label htmlFor={searchId} className="visually-hidden">
        {ui("Αναζήτηση ρυθμίσεων")}
      </label>
      <input
        id={searchId}
        className={`admin-dialog-input ${fieldSizeClass("q", "text")}`}
        type="search"
        placeholder={ui("Αναζήτηση ρυθμίσεων…")}
        value={query}
        autoComplete="off"
        onChange={(event) => onQueryChange(event.target.value)}
        {...{ [AUTOFOCUS]: "" }}
      />
    </div>
  );
}

/** The search's «no match» sentence, always in the page so it is announced. */
function SiteSettingsSheetStatus({ noMatch }: { noMatch: boolean }) {
  return (
    <p role="status" className={noMatch ? "field-desc" : "visually-hidden"}>
      {noMatch ? ui("Καμία ρύθμιση δεν ταιριάζει με την αναζήτηση.") : ""}
    </p>
  );
}

/** The index of the cards on the left of the full modal sheet. */
function SiteSettingsSheetIndex({ current, cards, onJump }: { current: SettingsCardId | null; cards: readonly SettingsCardEntry[]; onJump: (jump: CardJump) => unknown }) {
  return (
    <nav className="settings-index" aria-label={ui("Ομάδες ρυθμίσεων")}>
      {cards.map((card) => (
        <button key={card.id} type="button" aria-current={current === card.id ? "true" : undefined} onClick={() => onJump({ id: card.id, focus: true })}>
          {ui(card.label)}
        </button>
      ))}
    </nav>
  );
}

/** One card: its heading button, its hint, and its body (children) while open or while a search reads it. */
function SiteSettingsSheetCard({ card, titleBase, expanded, searching, shown, onToggle, children }: { card: SettingsCardEntry; titleBase: string; expanded: boolean; searching: boolean; shown: boolean; onToggle: (id: SettingsCardId) => unknown; children: ReactNode }) {
  const hint = cardHint(card.id);
  const titleId = `${titleBase}-${card.id}`;
  const panelId = `${titleBase}-${card.id}-body`;
  return (
    <section
      id={settingsCardElementId(card.id)}
      className="settings-card"
      data-settings-card={card.id}
      data-site-group={isSiteGroupCard(card.id) ? card.id : undefined}
      aria-labelledby={titleId}
      hidden={!shown}
    >
      <h3 id={titleId} className="settings-card-title">
        <button type="button" className="settings-card-toggle" aria-expanded={expanded} aria-controls={expanded ? panelId : undefined} onClick={() => onToggle(card.id)}>
          {ui(card.label)}
          <ChevronDown aria-hidden="true" size={18} className="settings-card-chevron" />
        </button>
      </h3>
      {hint ? <p className="field-desc">{ui(hint)}</p> : null}
      {/* While searching, a card closed by hand keeps its body (hidden): the search still reads its text. */}
      {expanded || searching ? (
        <div id={panelId} className="settings-card-body" hidden={!expanded}>
          {/* The card's title is the h3, so the forms' group titles are h4 (UXF2-B4-L). */}
          <SubgroupLevelProvider level="h4">{children}</SubgroupLevelProvider>
        </div>
      ) : null}
    </section>
  );
}

/** What card `id` holds: the former tabs, or the forms of a site group. */
function SiteSettingsSheetCardBody(props: Pick<PanelProps, "panes" | "siteMedia" | "content" | "activeBlockId" | "setActiveBlockId"> & { id: SettingsCardId; formIds: string[]; readOnly: boolean } & SiteGroupFormsProps) {
  const { id, panes, siteMedia, content, activeBlockId, setActiveBlockId, formIds, readOnly, forms, advancedForms, jsonSwitch, translation } = props;
  switch (id) {
    case "style":
      return <TabStyle content={content} />;
    case "media":
      return <TabMedia
          committed={siteMedia.committedMedia}
          takenPaths={siteMedia.knownMediaPaths}
          onUpload={siteMedia.uploadLocal}
          content={content}
          onRename={siteMedia.renameLocal}
          onDelete={siteMedia.deleteLocal}
          onRestore={siteMedia.restoreLocal}
        />;
    case "forms":
      return <TabForms content={content} />;
    case "blocks":
      return (
        <TabBlocks
          content={content}
          activeBlockId={activeBlockId}
          onSelect={setActiveBlockId}
          formIds={formIds}
          focusNonce={panes.blockFocus?.nonce ?? null}
          onFocusHandled={panes.onBlockFocusHandled}
          device={panes.effectiveDevice}
        />
      );
    case "advanced":
      return (
        <>
          <fieldset className="editor-lock" disabled={readOnly}>
            {advancedForms}
          </fieldset>
          {jsonSwitch}
        </>
      );
    default:
      return (
        <fieldset className="editor-lock" disabled={readOnly}>
          {forms(id)}
          {id === "identity" ? translation : null}
        </fieldset>
      );
  }
}

const SHEET_STYLES = `
/* Visually hidden labels are placed absolutely: kept inside the scrolling body, else the sheet itself scrolls and hides its head. */
.settings-sheet .admin-dialog-body { position: relative; }
/* The «Μετάβαση σε…» list (under 900 px) and the search stay at the top of the scrolling body, the cards under them. */
.settings-sheet .settings-top { position: sticky; top: calc(-1 * var(--rs-space-3)); z-index: 2; margin: calc(-1 * var(--rs-space-3)) 0 var(--rs-space-2); padding: var(--rs-space-3) 0 var(--rs-space-2); background: ${P.surface}; }
.settings-top .admin-dialog-field { margin: 0; }
.settings-jump { display: none !important; margin-bottom: var(--rs-space-2) !important; }
.settings-hub { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: var(--rs-space-4); align-items: start; }
.settings-index { display: grid; gap: 2px; position: sticky; top: 64px; }
.settings-index button { font: inherit; font-size: 0.9rem; text-align: left; border: 0; background: transparent; color: ${P.ink}; padding: var(--rs-space-1) var(--rs-space-2); border-radius: 10px; cursor: pointer; }
.settings-index button:hover { background: ${P.surfaceAlt}; }
.settings-index button[aria-current="true"] { background: ${P.accentBg}; font-weight: 600; }
.settings-card { border: 1px solid ${P.border}; border-radius: var(--rs-radius-lg); padding: var(--rs-space-3) var(--rs-space-4); margin: 0 0 var(--rs-space-3); scroll-margin-top: 72px; min-width: 0; }
.settings-card[hidden] { display: none; }
.settings-notice { display: flex; align-items: center; flex-wrap: wrap; gap: var(--rs-space-1) var(--rs-space-3); flex: 1 1 14rem; margin: 0; padding: var(--rs-space-1) var(--rs-space-3); border-radius: var(--rs-radius-sm); font-size: var(--rs-text-md); }
/* The lock fieldset only disables the card on a read-only site: no box of its own (as in the old tab panel). */
.settings-card fieldset.editor-lock { border: none; margin: 0; padding: 0; min-width: 0; display: flex; flex-direction: column; gap: var(--rs-space-3); }
.settings-card-title { font-size: 1.05rem; margin: 0 0 var(--rs-space-1); }
.settings-card-toggle { display: flex; align-items: center; justify-content: space-between; gap: var(--rs-space-2); width: 100%; min-height: 36px; padding: 0; border: 0; background: transparent; color: inherit; font: inherit; font-weight: 600; text-align: left; cursor: pointer; }
.settings-card-toggle:focus-visible { outline: 3px solid ${P.focus}; outline-offset: 2px; border-radius: 4px; }
.settings-card-chevron { flex: none; transition: transform 120ms ease; }
.settings-card-toggle[aria-expanded="true"] .settings-card-chevron { transform: rotate(180deg); }
.settings-card-body { margin-top: var(--rs-space-2); }
@media (prefers-reduced-motion: reduce) { .settings-card-chevron { transition: none; } }
@media (pointer: coarse) { .settings-card-toggle { min-height: 44px; } }
/* The panel beside the preview has no room for the index: its card headings are the index. */
.settings-sheet.admin-dialog-nonmodal .settings-hub { grid-template-columns: minmax(0, 1fr); }
.settings-sheet.admin-dialog-nonmodal .settings-index { display: none; }
/* The panel takes the inspector's place: the preview ends where it begins and the inspector under it is out of reach. */
@media (min-width: ${SETTINGS_PANEL_FROM}px) {
  html:has(.settings-sheet.admin-dialog-nonmodal[open]) .editor-work { margin-right: var(${SETTINGS_PANEL_WIDTH_VAR}, ${SETTINGS_PANEL_WIDTH_NARROW}px); }
  html:has(.settings-sheet.admin-dialog-nonmodal[open]) .editor-work:has(> .editor-inspector) { margin-right: calc(var(${SETTINGS_PANEL_WIDTH_VAR}, ${SETTINGS_PANEL_WIDTH_NARROW}px) - var(--editor-inspector-w, 380px)); }
  html:has(.settings-sheet.admin-dialog-nonmodal[open]) .editor-work > .editor-inspector { visibility: hidden; }
}
@media (max-width: 899px) {
  .settings-hub { grid-template-columns: 1fr; }
  /* The card index would sit behind the sticky search: a list above the search takes its place. */
  .settings-index { display: none; }
  .settings-jump { display: flex !important; }
  .settings-card { scroll-margin-top: 120px; }
}
/* A phone: the cards take the whole width, so the forms inside keep room for their fields. */
@media (max-width: 767px) {
  .settings-card { padding: var(--rs-space-3) var(--rs-space-2); border-radius: var(--rs-radius-md); }
}
`;
