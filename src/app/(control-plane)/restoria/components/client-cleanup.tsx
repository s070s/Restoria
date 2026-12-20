"use client";

import { Ellipsis } from "lucide-react";
import { useState } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { MenuButton, type MenuCommand } from "@/app/admin/menubar";
import { MORE_LABEL } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import { PROSPECT_RETENTION_DAYS } from "../lib/client-rules";
import {
  CANCEL_LABEL,
  CLEANUP_HINT,
  CLEANUP_LABEL,
  cleanupDoneSentence,
  cleanupIntro,
  cleanupRow,
  DELETE_CLIENT_LABEL,
  DELETING_LABEL,
  INGEST_PURGE_NOTE,
  INGEST_PURGE_WHERE,
  nothingToCleanSentence,
} from "../lib/clients-copy";
import { INGEST_PURGE } from "../lib/technician-commands";
import type { CleanupCandidate } from "../lib/prospect-cleanup";
import { cleanupCandidatesRequest, cleanupRequest } from "./client-api";
import { TechnicianFold } from "./technician-fold";

/** What the screen shows under its header after «Εκκαθάριση…»: one or more sentences, and whether they are a failure. */
export interface CleanupNotice {
  readonly lines: string[];
  readonly error: boolean;
}

/**
 * «Εκκαθάριση…» (plan 56): the item of the header's ⋯ menu (its hint under it, as the dashboard's menu does) reads the old prospects; none gives one sentence (`onNotice`), some open
 * a dialog listing them with their count. «Διαγραφή» deletes them and says what went and what was left.
 */
export function ClientCleanup({ onDeleted, onNotice }: { onDeleted: (ids: number[]) => void; onNotice: (notice: CleanupNotice | null) => void }) {
  const [candidates, setCandidates] = useState<CleanupCandidate[] | null>(null);
  const [loading, setLoading] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const open = async () => {
    if (loading) return;
    onNotice(null);
    setLoading(true);
    const result = await cleanupCandidatesRequest();
    setLoading(false);
    if (!result.ok) return onNotice({ lines: [result.message], error: true });
    if (result.value.length === 0) return onNotice({ lines: [nothingToCleanSentence()], error: false });
    setError(null);
    setCandidates(result.value);
  };

  const close = () => {
    if (deleting) return;
    setCandidates(null);
  };

  const remove = async () => {
    if (!candidates || deleting) return;
    setDeleting(true);
    setError(null);
    const result = await cleanupRequest(candidates.map((candidate) => candidate.id));
    setDeleting(false);
    if (!result.ok) return setError(result.message);
    setCandidates(null);
    onDeleted(result.value.deletedIds);
    const done = cleanupDoneSentence(result.value.deletedIds.length, result.value.skipped);
    const problems = result.value.problems.map((problem) => `${problem.name}: ${problem.message}`);
    onNotice({ lines: [done, ...problems], error: problems.length > 0 });
  };

  // The hint stays visible in the menu: «Εκκαθάριση…» deletes records (UXF-03), but no longer fills the toolbar (UXF2-B12-G).
  const items: MenuCommand[] = [{ label: CLEANUP_LABEL, hint: ui(CLEANUP_HINT, { days: PROSPECT_RETENTION_DAYS }), disabled: loading, onSelect: () => void open() }];

  return (
    <>
      <MenuButton label={MORE_LABEL} items={items} className="admin-menu-trigger cp-more-menu" tooltip>
        <Ellipsis aria-hidden="true" size={18} />
      </MenuButton>
      {candidates ? (
        <Dialog open lightDismiss={false} wide title={ui(CLEANUP_LABEL).replace("…", "")} description={cleanupIntro(candidates.length)} onClose={close}>
          <ul className="cp-cleanup-list">
            {candidates.map((candidate) => (
              <li key={candidate.id}>{cleanupRow(candidate)}</li>
            ))}
          </ul>
          <p className="admin-dialog-hint">{ui(INGEST_PURGE_NOTE)}</p>
          <TechnicianFold command={INGEST_PURGE} note={INGEST_PURGE_WHERE} />
          {error ? (
            <p className="admin-dialog-error" role="alert">
              {ui(error)}
            </p>
          ) : null}
          <div className="admin-dialog-actions">
            <button type="button" className="admin-dialog-button admin-dialog-quiet" onClick={close} {...{ [AUTOFOCUS]: "" }}>
              {ui(CANCEL_LABEL)}
            </button>
            <button type="button" className="admin-dialog-button admin-dialog-danger" aria-disabled={deleting || undefined} onClick={() => void remove()}>
              {ui(deleting ? DELETING_LABEL : DELETE_CLIENT_LABEL)}
            </button>
          </div>
        </Dialog>
      ) : null}
    </>
  );
}
