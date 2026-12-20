"use client";

import { ui } from "@/lib/ui-text";
import { ATTENTION_HEADING_ID, ATTENTION_TITLE, attentionSentence, buildKeyQueue, noBackupActionId, OPEN_BACKUP_LABEL, PRINT_SHEET_LABEL, REPAIR_IN_TURN_LABEL, REPAIR_KEY_LABEL, SEE_LIST_LABEL, SEE_PICTURES_LABEL, SEE_THEM_LABEL, type AttentionRow } from "../lib/attention-copy";
import { PUBLISH_MENU_LABELS, RETRY_BUILD_LABEL } from "../lib/publish-copy";

/** What the rows of a refused build key do (RS-SCALE-08): the repair dialog, the queue through them, and the printable sheet. */
interface BuildKeyActions {
  onRepair: (slug: string) => void;
  onRepairInTurn: () => void;
  onPrintSheet: () => void;
}

/**
 * «Χρειάζονται προσοχή» (plan 62 Phase 5, option B): one line per thing to act on, each with its one button —
 * the key's rows open «Ρυθμίσεις δημοσίευσης…», a site's failed build offers «Νέα κατασκευή», a site whose build key Cloudflare
 * refused offers «Νέο κλειδί…» (the repair dialog), and, under the list, «Επισκευή με τη σειρά» and the printable
 * sheet for the Doctor (RS-SCALE-08). Nothing is drawn while nothing needs the Owner.
 */
export function AttentionSection({
  rows,
  onOpenSettings,
  onRetryBuild,
  buildKey,
  onBackUpSite,
  onFilterSites,
  onSeeLiveDifferences,
}: {
  /** «Εικόνες…»: the differences screen of the site's live compare, to look at only. */
  onSeeLiveDifferences?: (slug: string) => void;
  rows: readonly AttentionRow[];
  onOpenSettings: () => void;
  onRetryBuild: (slug: string) => void;
  buildKey?: BuildKeyActions;
  /** «Αντίγραφο ασφαλείας τώρα…»: the one site's backup status, with its «Αντίγραφο ασφαλείας τώρα». */
  onBackUpSite?: (slug: string) => void;
  /** «Δείτε τα»: the list shows only these sites (the folders of the sites without a backup). */
  onFilterSites?: (slugs: readonly string[]) => void;
}) {
  if (rows.length === 0) return null;
  const refusedCount = buildKeyQueue(rows).length;
  return (
    <section className="cp-attention" aria-labelledby={ATTENTION_HEADING_ID}>
      {/* A fixed id and a focus stop: the header's «Δείτε» link moves the focus here (UXF2-B12-E). */}
      <h2 id={ATTENTION_HEADING_ID} tabIndex={-1}>{ui(ATTENTION_TITLE)}</h2>
      <ul>
        {rows.map((row) => (
          <AttentionSectionRow
            key={row.kind === "build" || row.kind === "liveDiffers" ? `${row.kind}-${row.slug}` : row.kind}
            row={row}
            onOpenSettings={onOpenSettings}
            onRetryBuild={onRetryBuild}
            buildKey={buildKey}
            onBackUpSite={onBackUpSite}
            onFilterSites={onFilterSites}
            onSeeLiveDifferences={onSeeLiveDifferences}
          />
        ))}
      </ul>
      {buildKey && refusedCount > 0 ? <AttentionSectionActions buildKey={buildKey} refusedCount={refusedCount} /> : null}
    </section>
  );
}

/** One line of the list: its sentence and the one button that fits its kind. */
function AttentionSectionRow({
  row,
  onOpenSettings,
  onRetryBuild,
  buildKey,
  onBackUpSite,
  onFilterSites,
  onSeeLiveDifferences,
}: {
  row: AttentionRow;
  onOpenSettings: () => void;
  onRetryBuild: (slug: string) => void;
  buildKey?: BuildKeyActions;
  onBackUpSite?: (slug: string) => void;
  onFilterSites?: (slugs: readonly string[]) => void;
  onSeeLiveDifferences?: (slug: string) => void;
}) {
  return (
    <li>
      <span className="cp-attention-text">
        {row.kind === "build" ? <strong>{row.displayName}: </strong> : null}
        {attentionSentence(row)}
      </span>
      {row.kind === "build" && row.problem === "key_refused" ? (
        buildKey ? (
          <button
            type="button"
            className="cp-button cp-button-small"
            aria-label={ui("{action} του «{name}»", { action: ui(PUBLISH_MENU_LABELS.provision), name: row.displayName })}
            onClick={() => buildKey.onRepair(row.slug)}
          >
            {ui(REPAIR_KEY_LABEL)}
          </button>
        ) : null
      ) : row.kind === "build" ? (
        <button
          type="button"
          className="cp-button cp-button-small"
          aria-label={ui("{action} για «{name}»", { action: ui(RETRY_BUILD_LABEL), name: row.displayName })}
          onClick={() => onRetryBuild(row.slug)}
        >
          {ui(RETRY_BUILD_LABEL)}
        </button>
      ) : row.kind === "liveDiffers" ? (
        onSeeLiveDifferences ? (
          <button
            type="button"
            className="cp-button cp-button-small"
            aria-haspopup="dialog"
            aria-label={ui("{action} του «{name}»", { action: ui(SEE_PICTURES_LABEL), name: row.displayName })}
            onClick={() => onSeeLiveDifferences(row.slug)}
          >
            {ui(SEE_PICTURES_LABEL)}
          </button>
        ) : null
      ) : row.kind === "noBackup" ? (
        <NoBackupButton row={row} onBackUpSite={onBackUpSite} onFilterSites={onFilterSites} />
      ) : (
        <button type="button" className="cp-button cp-button-small" onClick={onOpenSettings}>
          {ui(SEE_LIST_LABEL)}
        </button>
      )}
    </li>
  );
}

/** Under the list: the queue through the refused build keys and the printable sheet for the Doctor (RS-SCALE-08). */
function AttentionSectionActions({ buildKey, refusedCount }: { buildKey: BuildKeyActions; refusedCount: number }) {
  return (
    <p className="cp-attention-actions">
      <button type="button" className="cp-button cp-button-small" onClick={buildKey.onRepairInTurn}>
        {ui(REPAIR_IN_TURN_LABEL, { count: refusedCount })}
      </button>{" "}
      <button type="button" className="cp-button cp-button-small" onClick={buildKey.onPrintSheet}>
        {ui(PRINT_SHEET_LABEL)}
      </button>
    </p>
  );
}

/** The no-backup line's button (B1-08): one site → its backup status, where the backup is sent; several → the list shows just them. */
export function NoBackupButton({
  row,
  onBackUpSite,
  onFilterSites,
}: {
  row: Extract<AttentionRow, { kind: "noBackup" }>;
  onBackUpSite?: (slug: string) => void;
  onFilterSites?: (slugs: readonly string[]) => void;
}) {
  if (noBackupActionId(row) === "openBackup") {
    if (!onBackUpSite) return null;
    return (
      <button type="button" className="cp-button cp-button-small" aria-haspopup="dialog" onClick={() => onBackUpSite(row.slugs[0])}>
        {ui(OPEN_BACKUP_LABEL)}
      </button>
    );
  }
  if (!onFilterSites) return null;
  return (
    <button type="button" className="cp-button cp-button-small" onClick={() => onFilterSites(row.slugs)}>
      {ui(SEE_THEM_LABEL)}
    </button>
  );
}
