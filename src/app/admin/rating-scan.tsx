"use client";

import { useState } from "react";
import {
  applyFoundFigures,
  combineSources,
  foundFigures,
  localIsoDate,
  RATING_SOURCE_KEYS,
  RATING_SOURCE_NAMES,
  type RatingScanResult,
  type RatingSourceScan,
} from "@/lib/rating-sources";
import type { Content, RatingSourceFigures } from "@/lib/schema";
import { formatDecimal } from "@/lib/number-format";
import { ui, uiLanguage } from "@/lib/ui-text";
import { AUTOFOCUS, Dialog } from "./dialogs";
import { useEditor } from "./editor-context";
import { readJsonBody } from "./host";
import { TechnicianFold } from "./ui-kit/technician-fold";

/**
 * «Ανάγνωση αριθμών» (plan 36): the local editor's button in Ιστότοπος → Βαθμολογία.
 * It asks the control plane (`POST <base>/api/rating-scan`) to read both public pages, shows what it found next
 * to what the site has, and writes nothing until «Εφαρμογή» — then the per-platform figures, the combined count
 * and average and `asOf` (today) change as one undo step (`commit`).
 */

export const RATING_SCAN_LABEL = "Ανάγνωση αριθμών";
export const RATING_SCAN_APPLY = "Εφαρμογή";
/** Nothing answered (the request itself failed): the editor may have been closed. */
export const RATING_SCAN_NO_ANSWER =
  "Η ανάγνωση δεν ολοκληρώθηκε. Ο επεξεργαστής δεν απαντά· αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria» και δοκιμάστε ξανά.";
/** The editor answered, but not with a reading: it says nothing about the editor being closed. */
export const RATING_SCAN_FAILED = "Η ανάγνωση δεν ολοκληρώθηκε. Δοκιμάστε ξανά σε λίγο.";
const RATING_SCAN_BAD_URL =
  "Ένας σύνδεσμος δεν είναι σελίδα του DoctorAnytime ή του Google Maps. Διορθώστε τον στην ομάδα «Διαδίκτυο».";

/** «87 κριτικές · 4,9», or «—» when there are no figures. */
export function formatFigures(figures: RatingSourceFigures | null | undefined): string {
  if (!figures) return "—";
  const average = formatDecimal(figures.average, uiLanguage(), 2);
  if (figures.count === 1) return ui("{count} κριτική · {average}", { count: figures.count, average });
  return ui("{count} κριτικές · {average}", { count: figures.count, average });
}

function isSourceScan(value: unknown): value is RatingSourceScan {
  if (typeof value !== "object" || value === null) return false;
  const scan = value as Record<string, unknown>;
  if (scan.ok === false) return typeof scan.message === "string" && (scan.technician === undefined || typeof scan.technician === "string");
  if (scan.ok !== true || typeof scan.figures !== "object" || scan.figures === null) return false;
  const figures = scan.figures as Record<string, unknown>;
  return typeof figures.count === "number" && typeof figures.average === "number";
}

/** Whether a parsed answer of the route is a usable `RatingScanResult`. */
export function isRatingScanResult(json: unknown): json is RatingScanResult {
  if (typeof json !== "object" || json === null) return false;
  const body = json as Record<string, unknown>;
  return RATING_SOURCE_KEYS.every((key) => isSourceScan(body[key]));
}

/**
 * The document after «Εφαρμογή» and the sentence said with it, or `null` when the site has no rating or the
 * read-out found nothing. Only `rating` changes.
 */
export function ratingScanCommit(content: Content, result: RatingScanResult, today: string): { doc: Content; text: string } | null {
  if (!content.rating) return null;
  const found = foundFigures(result);
  const rating = applyFoundFigures(content.rating, found, today);
  if (!rating) return null;
  const names = RATING_SOURCE_KEYS.filter((key) => found[key]).map((key) => RATING_SOURCE_NAMES[key]);
  return { doc: { ...content, rating }, text: ui("Οι αριθμοί κριτικών ενημερώθηκαν από {names}.", { names: names.join(ui(" και ")) }) };
}

/**
 * The dialog: each platform's figures now and as found (or why it was not read), the site's combined figure now
 * and after, then «Άκυρο» · «Εφαρμογή». Hook-free, so a test reads its tree by calling it.
 */
export function RatingScanDialog({
  rating,
  result,
  onApply,
  onCancel,
}: {
  rating: NonNullable<Content["rating"]>;
  result: RatingScanResult;
  onApply: () => void;
  onCancel: () => void;
}) {
  const next = applyFoundFigures(rating, foundFigures(result), rating.asOf);
  return (
    <Dialog open lightDismiss title={RATING_SCAN_LABEL} description="Δείτε τι βρέθηκε. Τίποτα δεν αλλάζει πριν πατήσετε «Εφαρμογή»." onClose={onCancel}>
      <ul className="plain-list" data-rating-scan="">
        {RATING_SOURCE_KEYS.map((key) => {
          const scan = result[key];
          const now = formatFigures(rating.sources?.[key]);
          return (
            <li key={key} data-rating-source={key}>
              <strong>{RATING_SOURCE_NAMES[key]}:</strong>{" "}
              {ui("τώρα {now} → {result}", {
                now,
                result: scan.ok ? ui("βρέθηκαν {figures}", { figures: formatFigures(scan.figures) }) : ui(scan.message),
              })}
              {/* A message that asks for the technician carries the command, closed (UXF-18, UXF2-B8-B). */}
              {scan.ok ? null : <TechnicianFold command={scan.technician ?? null} />}
            </li>
          );
        })}
        <li data-rating-source="total">
          <strong>{ui("Στον ιστότοπο:")}</strong>{" "}
          {ui("τώρα {now} → {result}", {
            now: formatFigures(rating),
            result: next ? formatFigures(combineSources(next.sources)) : ui("χωρίς αλλαγή"),
          })}
        </li>
      </ul>
      <div className="admin-dialog-actions">
        <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={onCancel}>
          {ui("Άκυρο")}
        </button>
        <button type="button" className="admin-dialog-button admin-dialog-primary" disabled={!next} onClick={onApply} {...{ [AUTOFOCUS]: "" }}>
          {ui(RATING_SCAN_APPLY)}
        </button>
      </div>
    </Dialog>
  );
}

/** The button, its progress line and the dialog. Rendered by the Ιστότοπος tab on the local host only. */
export function RatingScan({ content, url }: { content: Content; url: string }) {
  const { commit, announce } = useEditor();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<RatingScanResult | null>(null);

  async function scan() {
    setBusy(true);
    setError(null);
    announce(ui("Ανάγνωση αριθμών κριτικών…"));
    try {
      const response = await fetch(url, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ doctorAnytimeUrl: content.presence.doctoranytime, googleMapsUrl: content.presence.googleMaps }),
      });
      const body = await readJsonBody(response);
      if (response.ok && isRatingScanResult(body)) {
        setResult(body);
        return;
      }
      const badUrl = response.status === 400 && typeof body === "object" && body !== null && (body as { error?: unknown }).error === "invalid_request";
      setError(ui(badUrl ? RATING_SCAN_BAD_URL : RATING_SCAN_FAILED));
    } catch {
      setError(ui(RATING_SCAN_NO_ANSWER));
    } finally {
      setBusy(false);
    }
  }

  function apply() {
    if (!result) return;
    const step = ratingScanCommit(content, result, localIsoDate());
    setResult(null);
    if (step) commit(step.doc, step.text);
  }

  if (!content.rating) return null;
  return (
    <div className="field-group" data-rating-scan-panel="">
      <button type="button" className="button-ghost" disabled={busy} aria-busy={busy} onClick={() => void scan()}>
        {ui(RATING_SCAN_LABEL)}
      </button>
      <p className="field-desc">
        {ui(
          "Διαβάζει τον αριθμό και τη μέση βαθμολογία των κριτικών από τους συνδέσμους DoctorAnytime και Google Maps της ομάδας «Διαδίκτυο». Το Google διαβάζεται με τον Chrome αυτού του υπολογιστή και παίρνει έως 20 δευτερόλεπτα.",
        )}
      </p>
      {busy ? <p role="status" className="field-desc">{ui("Γίνεται ανάγνωση…")}</p> : null}
      {error ? (
        <p role="status" className="save-status save-status-warn">
          {error}
        </p>
      ) : null}
      {result ? <RatingScanDialog rating={content.rating} result={result} onApply={apply} onCancel={() => setResult(null)} /> : null}
    </div>
  );
}
