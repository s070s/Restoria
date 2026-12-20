"use client";

import type { RefObject } from "react";
import { ui } from "@/lib/ui-text";
import { ListRowActions } from "./field-kit";

/** The header of one list row: its title («Ερώτηση 2») and the ↑ / ↓ / Αφαίρεση buttons. */
export function ObjectListFieldRowHeader({
  labelId,
  keys,
  title,
  index,
  count,
  onMove,
  onRemove,
}: {
  labelId: string;
  keys: string[];
  title: string;
  index: number;
  count: number;
  onMove: (to: number) => void;
  onRemove: () => void;
}) {
  return (
    <div className="element-row-header">
      <span id={`${labelId}-${keys[index]}`} className="field-label list-row-title" tabIndex={-1}>
        {title}
      </span>
      <ListRowActions index={index} count={count} label={title} onMove={onMove} onRemove={onRemove} />
    </div>
  );
}

/** What is wrong with one row: a photo without a description, and the reason the site will not use the row. */
export function ObjectListFieldRowWarnings({ altWarning, problem }: { altWarning: string | null; problem: string | null | undefined }) {
  return (
    <>
      {altWarning !== null ? <p className="list-row-warning">{altWarning}</p> : null}
      {problem ? <p className="list-row-warning">{ui(problem)}</p> : null}
    </>
  );
}

/** The count of photos without a description, in a live region that is always there for a photo list. */
export function ObjectListFieldAltStatus({ summary }: { summary: string | null }) {
  return (
    // Always there for a photo list, so the count is read out when it appears: a live region that arrives
    // together with its text is often not announced.
    <div className="list-alt-status" role="status">
      {summary ? <p className="list-row-warning">{summary}</p> : null}
    </div>
  );
}

/** The buttons after the count: to the first photo without a description, and «Κλείσιμο». */
export function ObjectListFieldAltNotice({
  summary,
  firstTitle,
  onFirst,
  onClose,
}: {
  summary: string;
  firstTitle: string;
  onFirst: () => void;
  onClose: () => void;
}) {
  return (
    <div className="list-alt-notice">
      <button type="button" className="button-ghost" title={firstTitle} onClick={onFirst}>
        {ui("Πρώτη φωτογραφία")}
      </button>
      <button type="button" className="button-ghost" aria-label={ui("Κλείσιμο: {name}", { name: summary })} onClick={onClose}>
        {ui("Κλείσιμο")}
      </button>
    </div>
  );
}

/** The add buttons under a list: «Προσθήκη: …» and, for a photo list, «Πολλές εικόνες…». */
export function ObjectListFieldAddBar({
  addRef,
  bulkRef,
  itemLabel,
  full,
  bulk,
  picking,
  pickerId,
  onAdd,
  onTogglePicking,
}: {
  addRef: RefObject<HTMLButtonElement | null>;
  bulkRef: RefObject<HTMLButtonElement | null>;
  itemLabel: string;
  full: boolean;
  bulk: boolean;
  picking: boolean;
  pickerId: string;
  onAdd: () => void;
  onTogglePicking: () => void;
}) {
  return (
    <div className="section-add">
      <button ref={addRef} type="button" className="button-ghost" disabled={full} onClick={onAdd}>
        {ui("Προσθήκη: {name}", { name: ui(itemLabel) })}
      </button>
      {bulk ? (
        <button
          ref={bulkRef}
          type="button"
          className="button-ghost"
          disabled={full}
          aria-expanded={picking}
          aria-controls={picking ? pickerId : undefined}
          onClick={onTogglePicking}
        >
          {ui("Πολλές εικόνες…")}
        </button>
      ) : null}
    </div>
  );
}
