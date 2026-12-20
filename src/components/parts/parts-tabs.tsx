"use client";

import { useState, type KeyboardEvent, type ReactNode } from "react";
import { TAB_CLASS, TAB_LIST_CLASS, TAB_PANEL_CLASS, tabForKey } from "@/lib/tabs";

/** One tab: the id its button and panel are named from (unique on the page) and its visible name. */
interface PartsTab {
  id: string;
  title: string;
}

interface PartsTabsProps {
  /** The row's name for a screen reader; none = the tabs speak for themselves. */
  label?: string;
  tabs: readonly PartsTab[];
  /** The list's display classes (where it hides). */
  className?: string;
  /** One server-rendered panel per tab, in the same order. */
  children: readonly ReactNode[];
}

/**
 * «Καρτέλες» (plan 42 phase 2, D4 b): the WAI-ARIA tabs pattern with automatic activation. One tab stop for the
 * row (the chosen tab); ArrowLeft / ArrowRight move and wrap, Home / End jump, and the moved-to tab shows its panel at
 * once. Every panel is in the server HTML; the others are `hidden` until chosen. The first tab starts chosen on the
 * server and in the browser alike, so hydration matches.
 */
export function PartsTabs({ label, tabs, className, children }: PartsTabsProps) {
  const [chosen, setChosen] = useState(0);
  const tabId = (index: number) => `${tabs[index].id}-tab`;
  const panelId = (index: number) => `${tabs[index].id}-panel`;

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const next = tabForKey(event.key, chosen, tabs.length, event);
    if (next === null) return;
    event.preventDefault();
    setChosen(next);
    document.getElementById(tabId(next))?.focus();
  };

  return (
    <div className={className}>
      <div role="tablist" aria-label={label} className={TAB_LIST_CLASS} onKeyDown={onKeyDown}>
        {tabs.map((tab, index) => (
          <button
            key={tab.id}
            id={tabId(index)}
            type="button"
            role="tab"
            aria-selected={index === chosen}
            aria-controls={panelId(index)}
            tabIndex={index === chosen ? 0 : -1}
            onClick={() => setChosen(index)}
            className={TAB_CLASS}
          >
            {tab.title}
          </button>
        ))}
      </div>
      {tabs.map((tab, index) => (
        <div key={tab.id} id={panelId(index)} role="tabpanel" aria-labelledby={tabId(index)} tabIndex={0} hidden={index !== chosen} className={TAB_PANEL_CLASS}>
          {children[index]}
        </div>
      ))}
    </div>
  );
}
