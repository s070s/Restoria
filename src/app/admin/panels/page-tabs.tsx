"use client";

import { ChevronDown } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { DEFAULT_ROOT_FONT_PX, measureTabWidths, morePagesRows, pageStripLayout } from "@/lib/page-tab-split";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "../field-size";
import { PHONE_QUERY, useEditor } from "../editor-context";
import { MenuButton } from "../menubar";
import { PageDialog } from "../page-settings";
import { useMediaQuery } from "../shell/frame-hooks";
import { pageMenuItems, usePageCommands, type PageActions } from "../tab-pages";
import { focusInspectorHeading } from "./inspector-focus";
import { findPageTab, revealPageTab } from "./page-tab-lookup";
import { openPageSettings } from "./page-settings-state";
import { Tooltip } from "../ui-kit/tooltip";
import type { PanelProps } from "./panel-props";

type Page = Content["pages"][number];

/** What the tabs focus after one of their own commands: the page a command made or left standing, or the inspector. */
type OwnFocus = { target: "page"; slug: string; nonce: number } | { target: "page-settings"; nonce: number };

/** What the command search (Ctrl K) runs of the tabs' commands: the page menu's actions and «+ Νέα σελίδα». */
export interface PageCommandsHandle {
  actions: PageActions;
  openNewPage: () => void;
}

/**
 * The page tabs of the toolbar (plan 62 Phase 5, PHASE5 §1.1): one button per page (`data-page-slug`,
 * `aria-current` on the page being edited), the active page's ▾ menu («Ενέργειες σελίδας: …» — Ρυθμίσεις
 * σελίδας, Μετονομασία…, Διπλότυπο σελίδας…, Μετακίνηση… (UXF2-B4-B), Διαγραφή…) and «+ Νέα σελίδα». The commands are the old Σελίδες
 * tab's (`usePageCommands`); «Ρυθμίσεις σελίδας» opens the page's settings in the inspector.
 */
export function PageTabs({ content, pages, handleRef }: PanelProps & { handleRef?: RefObject<PageCommandsHandle | null> }) {
  const { readOnly } = useEditor();
  const { activePage, choosePage } = pages;
  const rootRef = useRef<HTMLElement>(null);
  const [ownFocus, setOwnFocus] = useState<OwnFocus | null>(null);
  const { names, actions, pageDialog, setPageDialog, submitPageDialog } = usePageCommands({
    content,
    activePage,
    onPage: choosePage,
    showSettings: (slug) => {
      openPageSettings(slug);
      setOwnFocus((last) => ({ target: "page-settings", nonce: (last?.nonce ?? 0) + 1 }));
    },
    focusPage: (slug) => setOwnFocus((last) => ({ target: "page", slug, nonce: (last?.nonce ?? 0) + 1 })),
  });

  // The command search runs the same commands (AUD-09-e-002): it reads them from here when it opens.
  useEffect(() => {
    if (!handleRef) return;
    handleRef.current = { actions, openNewPage: () => setPageDialog({ kind: "add" }) };
  });

  useEffect(() => {
    if (!ownFocus) return;
    if (ownFocus.target === "page") {
      // A phone (or a strip too narrow for tabs) has no tab buttons: the select stands for the page.
      const control = findPageTab(rootRef.current, ownFocus.slug) ?? rootRef.current?.querySelector<HTMLElement>(".page-select");
      control?.focus();
      return;
    }
    // The inspector's heading takes the keyboard once it is drawn (the menu that was used is closed by then).
    const frame = window.requestAnimationFrame(focusInspectorHeading);
    return () => window.cancelAnimationFrame(frame);
  }, [ownFocus]);

  // The active tab shows, whichever way the page changed (Ctrl K, a preview link, an undo): the strip scrolls by itself.
  const activeSlug = activePage?.slug;
  useEffect(() => {
    revealPageTab(rootRef.current, activeSlug);
  }, [activeSlug]);

  // The strip's width, so the tabs that do not fit can go into «Περισσότερες σελίδες (n)» (`null` until measured: all tabs).
  const phone = useMediaQuery(PHONE_QUERY);
  const [stripWidth, setStripWidth] = useState<number | null>(null);
  // The browser's text size: the tabs are sized in rem, so an Owner who chose bigger text gets wider tabs (R-054).
  const [rootFontPx, setRootFontPx] = useState(DEFAULT_ROOT_FONT_PX);
  useEffect(() => {
    const strip = rootRef.current;
    if (!strip || typeof ResizeObserver === "undefined") return;
    const watcher = new ResizeObserver(() => {
      setStripWidth(strip.clientWidth);
      setRootFontPx(parseFloat(getComputedStyle(document.documentElement).fontSize) || DEFAULT_ROOT_FONT_PX);
    });
    watcher.observe(strip);
    return () => watcher.disconnect();
  }, [phone]);

  const labels = content.pages.map((page, index) => names[index] + (page.enabled ? "" : ui(" (ανενεργή)")));
  const activeIndex = content.pages.findIndex((page) => page.slug === activeSlug);
  const addLabel = ui("+ Νέα σελίδα");
  const moreLabel = (count: number) => ui("Περισσότερες σελίδες ({n})", { n: count });

  // The real width of each tab, measured once per set of labels and text size; the estimate stays the fallback.
  // «+ Νέα σελίδα» and «Περισσότερες σελίδες (n)» are measured with them: the estimate of the two buttons leans wide (AUD-09-a-002).
  const [measuredWidths, setMeasuredWidths] = useState<number[] | undefined>(undefined);
  const labelsKey = [...labels, addLabel, moreLabel(labels.length)].join("\u0000");
  useEffect(() => {
    const widths = measureLabelsInBrowser(rootRef.current, labelsKey.split("\u0000"), rootFontPx);
    if (widths) setMeasuredWidths(widths);
  }, [labelsKey, rootFontPx]);
  const measuredFor = measuredWidths?.length === labels.length + 2 ? measuredWidths : undefined;

  const split = pageStripLayout({
    labels,
    activeIndex,
    stripWidth,
    readOnly,
    phone,
    rootFontPx,
    addLabel,
    moreLabel,
    measuredWidths: measuredFor?.slice(0, labels.length),
    measuredAddWidth: measuredFor?.[labels.length],
    measuredMoreWidth: measuredFor?.[labels.length + 1],
  });

  const activeMenu = activePage && !readOnly ? <PageTabsActiveMenu content={content} activePage={activePage} name={names[activeIndex]} actions={actions} /> : null;

  return (
    <nav ref={rootRef} className="page-tabs" aria-label={ui("Σελίδες")}>
      <style href="admin-page-tabs" precedence="default">
        {PAGE_TABS_STYLES}
      </style>
      <PageTabsStrip
        split={split}
        content={content}
        names={names}
        labels={labels}
        activeSlug={activeSlug}
        activeIndex={activeIndex}
        activeMenu={activeMenu}
        onChoose={choosePage}
      />
      <PageTabsMore
        split={split}
        content={content}
        labels={labels}
        activeIndex={activeIndex}
        moreLabel={moreLabel}
        onChoose={(slug) => {
          choosePage(slug);
          // The menu hands focus back to its own button; the chosen page's tab takes it, so it is announced.
          setOwnFocus((last) => ({ target: "page", slug, nonce: (last?.nonce ?? 0) + 1 }));
        }}
      />
      {readOnly ? null : <PageTabsAdd label={addLabel} phone={phone} onAdd={() => setPageDialog({ kind: "add" })} />}
      {pageDialog ? <PageDialog content={content} request={pageDialog} onSubmit={submitPageDialog} onClose={() => setPageDialog(null)} /> : null}
    </nav>
  );
}

/** What the strip draws (`pageStripLayout`'s answer): the tabs and the menu of the rest, or the select. */
type StripLayout = ReturnType<typeof pageStripLayout>;

/** The active page's ▾ menu, built when it opens, not for every keystroke in a field (audit 37, A-8). */
function PageTabsActiveMenu({ content, activePage, name, actions }: { content: Content; activePage: Page; name: string; actions: PageActions }) {
  return (
    <MenuButton
      label={ui("Ενέργειες σελίδας: {name}", { name })}
      className="page-tab-menu"
      items={() => pageMenuItems(content, activePage, actions)}
    >
      <ChevronDown aria-hidden="true" size={16} />
    </MenuButton>
  );
}

/** The strip itself: the select (a phone, a narrow strip) or the scrolling list of the tabs that fit. */
function PageTabsStrip({
  split,
  content,
  names,
  labels,
  activeSlug,
  activeIndex,
  activeMenu,
  onChoose,
}: {
  split: StripLayout;
  content: Content;
  names: readonly string[];
  labels: readonly string[];
  activeSlug: string | undefined;
  activeIndex: number;
  activeMenu: ReactNode;
  onChoose: (slug: string) => void;
}) {
  if (split.select) {
    return (
      <>
        <PageSelect pages={content.pages} names={names} activeSlug={activeSlug} onChoose={onChoose} />
        {activeMenu}
      </>
    );
  }
  return (
    <div className="page-tabs-scroll">
      <ul className="page-tabs-list">
        {split.shown.map((index) => {
          const page = content.pages[index];
          const active = index === activeIndex;
          return (
            <li key={page.slug} className="page-tab-item">
              <button
                type="button"
                className="page-tab"
                data-page-slug={page.slug}
                aria-current={active ? "page" : undefined}
                onClick={() => onChoose(page.slug)}
              >
                {labels[index]}
              </button>
              {active ? activeMenu : null}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

/** «Περισσότερες σελίδες (n)»: the menu of the tabs that did not fit, nothing when all fit. */
function PageTabsMore({
  split,
  content,
  labels,
  activeIndex,
  moreLabel,
  onChoose,
}: {
  split: StripLayout;
  content: Content;
  labels: readonly string[];
  activeIndex: number;
  moreLabel: (count: number) => string;
  onChoose: (slug: string) => void;
}) {
  if (split.hidden.length === 0) return null;
  return (
    <MenuButton
      label={moreLabel(split.hidden.length)}
      className="page-tab page-tab-more"
      items={() =>
        // Radios in page order: the open page is a checked row when the strip draws it out of its place (V3-2).
        morePagesRows(split, activeIndex).map(({ index, checked }) => ({
          label: labels[index],
          kind: "radio" as const,
          checked,
          onSelect: () => onChoose(content.pages[index].slug),
        }))
      }
    >
      {moreLabel(split.hidden.length)}
    </MenuButton>
  );
}

/** «+ Νέα σελίδα»: a «+» on a phone. */
function PageTabsAdd({ label, phone, onAdd }: { label: string; phone: boolean; onAdd: () => void }) {
  return (
    <Tooltip label={label}>
      <button type="button" className="page-tab page-tab-add" aria-label={label} onClick={onAdd}>
        {phone ? "+" : label}
      </button>
    </Tooltip>
  );
}

/** The tabs' real widths from a canvas with the `.page-tab` font (semi-bold, the widest case); `null` when nothing can be measured. */
function measureLabelsInBrowser(strip: HTMLElement | null, labels: string[], rootFontPx: number): number[] | null {
  const sample = strip?.querySelector<HTMLElement>(".page-tab");
  const context = document.createElement("canvas").getContext("2d");
  if (!sample || !context) return null;
  const style = getComputedStyle(sample);
  context.font = `600 ${style.fontSize} ${style.fontFamily}`;
  return measureTabWidths(labels, (text) => context.measureText(text).width, rootFontPx);
}

/** A phone's page strip (and a strip too narrow for the active tab): one select instead of tabs, named «Σελίδα»; it shows the page's name. */
export function PageSelect({
  pages,
  names,
  activeSlug,
  onChoose,
}: {
  pages: readonly Page[];
  names: readonly string[];
  activeSlug: string | undefined;
  onChoose: (slug: string) => void;
}) {
  return (
    <select
      className={`page-select ${fieldSizeClass("", "select")}`}
      aria-label={ui("Σελίδα")}
      value={activeSlug ?? ""}
      onChange={(event) => onChoose(event.target.value)}
    >
      {pages.map((page, index) => (
        <option key={page.slug} value={page.slug}>
          {names[index]}
          {page.enabled ? "" : ui(" (ανενεργή)")}
        </option>
      ))}
    </select>
  );
}

export const PAGE_TABS_STYLES = `
.page-tabs { display: flex; align-items: center; gap: 4px; min-width: 0; overflow: hidden; }
.page-tabs-scroll { flex: 0 1 auto; min-width: 0; overflow-x: auto; scrollbar-width: thin; }
.page-tab-more, .page-tab-add { flex: none; }
.page-tab-more { border-color: ${P.control}; }
.page-select { flex: 1 1 0; min-width: 0; min-height: 34px; padding: 0 0.5rem; font: inherit; font-size: 0.9rem; border: 1px solid ${P.control}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; }
.page-tabs-list { display: flex; gap: 2px; list-style: none; margin: 0; padding: 0; }
.page-tab-item { display: flex; align-items: center; flex: none; }
.page-tab { font: inherit; font-size: 0.9rem; white-space: nowrap; min-height: 34px; padding: 0 0.7rem; border: 1px solid transparent; border-radius: 999px; background: transparent; color: ${P.muted}; cursor: pointer; }
.page-tab:hover { background: ${P.surfaceAlt}; color: ${P.ink}; }
.page-tab[aria-current="page"] { background: ${P.accentBg}; color: ${P.ink}; font-weight: 600; }
.page-tab-add { color: ${P.ink}; }
.page-tab-menu { font: inherit; display: inline-grid; place-items: center; min-width: 30px; min-height: 30px; padding: 0 0.35rem; border: 1px solid ${P.control}; border-radius: 999px; background: ${P.surface}; color: ${P.ink}; cursor: pointer; }
.page-tab-menu:hover, .page-tab-menu[aria-expanded="true"] { background: ${P.surfaceAlt}; }
@media (pointer: coarse) {
  .page-tab, .page-tab-menu, .page-select { min-height: 44px; }
  .page-tab-menu, .page-tab-add { min-width: 44px; }
}
`;
