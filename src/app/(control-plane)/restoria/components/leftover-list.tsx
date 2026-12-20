"use client";

import Link from "next/link";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { ui } from "@/lib/ui-text";
import { editorFieldUrl } from "../lib/editor-field-url";
import type { MissingEditor } from "../lib/missing-copy";
import type { PresetReport } from "../lib/sites";
import type { PathPart } from "../publish/field-places";

/**
 * What a new site from a client file still holds of the example (plan 39 task 2a): the parts the file left out and the
 * example's prose found in the site (`leftovers`, `client-leftovers.ts` `siteLeftovers`), each with «Μετάβαση», which
 * opens the editor at that field (`editorFieldUrl`). Shown by «Νέος πελάτης…» and «Νέος ιστότοπος από αρχείο
 * πελάτη…» right after creation; the editor's «Τι λείπει πριν τη δημοσίευση» (`missing-dialog.tsx`) is the same list,
 * kept up to date.
 */

/**
 * «Μετάβαση» to one field of a site's editor. A client-side navigation (`next/link`), not a full page load: the
 * dashboard and the editor share the control plane's layout and scripts, so only the editor's own part loads. No
 * prefetch: a list of these would ask the server for the same editor page once per link.
 */
function EditorFieldLink({ slug, path, where, className }: { slug: string; path: readonly PathPart[]; where: string; className: string }) {
  return (
    <Link className={className} href={editorFieldUrl(slug, path)} prefetch={false} aria-label={ui("Μετάβαση: {where}", { where: ui(where) })}>
      {ui("Μετάβαση")}
    </Link>
  );
}

/**
 * «Μετάβαση» wherever a list of fields is shown (the missing list, the handover guide, a refused publish). Inside an
 * editor (`editor`) it is a button that opens the field in place, with no page load, so nothing is lost and nothing
 * is a dead link; outside it (the dashboard) it is the link to the editor's address. One control for every list.
 */
export function FieldGo({ slug, path, where, className, editor }: { slug: string; path: readonly PathPart[]; where: string; className: string; editor?: MissingEditor }) {
  if (!editor) return <EditorFieldLink slug={slug} path={path} where={where} className={className} />;
  return (
    <button type="button" className={className} aria-label={ui("Μετάβαση: {where}", { where: ui(where) })} onClick={() => editor.goTo(path)}>
      {ui("Μετάβαση")}
    </button>
  );
}

function GoLink({ slug, path, where }: { slug: string; path: readonly string[]; where: string }) {
  return <EditorFieldLink className="cp-leftover-go" slug={slug} path={path} where={where} />;
}

/** UXF2-B12-B (B1-06): the answer shows this many rows; «Όλα ({n})» opens the rest in place. */
const LEFTOVER_PREVIEW_ROWS = 5;

type Leftover = PresetReport["leftovers"][number];

/** The count to lead with, the first `limit` rows to show, and the rows «Όλα ({n})» holds. */
export function leftoverPreview(report: PresetReport, limit: number = LEFTOVER_PREVIEW_ROWS): { count: number; shown: readonly Leftover[]; rest: readonly Leftover[] } {
  return { count: report.leftovers.length, shown: report.leftovers.slice(0, limit), rest: report.leftovers.slice(limit) };
}

function LeftoverRows({ slug, rows }: { slug: string; rows: readonly Leftover[] }) {
  return (
    <ul className="cp-leftovers">
      {rows.map((leftover) => (
        <li key={leftover.path}>
          <span>{ui(leftover.where)}</span>
          <GoLink slug={slug} path={leftover.path.split(".")} where={leftover.where} />
        </li>
      ))}
    </ul>
  );
}

/** Every row has its «Μετάβαση»: the parts the file left out are rows of `leftovers` too (`siteLeftovers`). */
export function LeftoverList({ slug, report }: { slug: string; report: PresetReport }) {
  const { count, shown, rest } = leftoverPreview(report);
  if (count === 0) return <p className="admin-dialog-text">{ui("Όλα τα στοιχεία ήρθαν από τα στοιχεία του πελάτη.")}</p>;
  const lead = count === 1 ? ui("Μένει 1 στοιχείο του παραδείγματος να αντικατασταθεί.") : ui("Μένουν {count} στοιχεία του παραδείγματος να αντικατασταθούν.", { count });
  return (
    <>
      <style href="cp-leftover-list" precedence="default">
        {LEFTOVER_STYLES}
      </style>
      <p className="admin-dialog-text">{lead}</p>
      <LeftoverRows slug={slug} rows={shown} />
      {rest.length > 0 ? (
        <details className="cp-leftovers-more">
          <summary>{ui("Όλα ({count})", { count })}</summary>
          <LeftoverRows slug={slug} rows={rest} />
        </details>
      ) : null}
    </>
  );
}

const LEFTOVER_STYLES = `
.cp-leftovers { margin: 0 0 0.75rem; padding: 0; list-style: none; display: grid; gap: 0.35rem; }
.cp-leftovers-more { margin: 0 0 0.75rem; }
.cp-leftovers-more summary { min-height: 44px; padding-block: 0.6rem; cursor: pointer; font-weight: 600; }
.cp-leftovers li { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 0.25rem 0.75rem; padding: 0.35rem 0.5rem; border: 1px solid ${P.hairline}; border-radius: 6px; }
.cp-leftover-go { color: ${P.accentInk}; font-weight: 600; white-space: nowrap; }
@media (pointer: coarse) {
  .cp-leftover-go { min-height: 44px; display: inline-flex; align-items: center; }
}
`;
