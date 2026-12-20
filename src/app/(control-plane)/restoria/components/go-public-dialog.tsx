"use client";

import { useEffect, useRef, useState, type Ref } from "react";
import { AUTOFOCUS, Dialog } from "@/app/admin/dialogs";
import { fieldSizeClass } from "@/app/admin/field-size";
import { ui } from "@/lib/ui-text";
import { CLIENTS_PAGE_PATH, clientRecordPath } from "../lib/clients-copy";
import { editorFieldUrl } from "../lib/editor-field-url";
import { GO_PUBLIC_FIX_COMMAND, GO_PUBLIC_LABEL, type GoPublicAnswer, type GoPublicPrecondition } from "../lib/go-public";
import { REQUIRED_LEGAL_FIELDS } from "../lib/handover";
import type { MissingEditor } from "../lib/missing-copy";
import { PUBLISH_MENU_LABELS, RETRY_READ_LABEL } from "../lib/publish-copy";
import { goPublicPlanRequest, goPublicRequest } from "./publish-api";
import { CANCEL, CLOSE, menuTitle, type PublishSite } from "./publish-dialog-parts";

/**
 * «Δημοσίευση στο Google…» (RS-ONBOARD-05): the handover guide's one action that opens a site to search engines. It
 * first asks what it would do (nothing is written): a missing precondition is shown as one sentence with the button that
 * fixes it (`GO_PUBLIC_FIX_COMMAND`) beside «Κλείσιμο». Otherwise «Συνέχεια στη «Δημοσίευση»» saves the one change (the «Εκτός μηχανών αναζήτησης» tick off) and
 * opens the normal publish plan, which the Owner confirms there (and which says it opens the site to Google); a plan
 * that is closed or refused takes the save back (`publish-dialogs.tsx`). The SEO check after the build is the one of
 * «Κατάσταση δημοσίευσης…». The Search Console steps are a list, with the sitemap address to copy (the guide's
 * Search Console step shows the address again); nothing calls Google.
 */

const COPY_LABEL = "Αντιγραφή";
const COPIED_LABEL = "Αντιγράφηκε";
const COPIED_MS = 2000;
const CONTINUE_LABEL = "Συνέχεια στη «Δημοσίευση»";
const WORKING_LABEL = "Γίνεται…";
const OPEN_SETTINGS_LABEL = "Άνοιγμα στις «Ρυθμίσεις ιστότοπου»";
const OPEN_CLIENTS_LABEL = "Άνοιγμα στους «Πελάτες»";

/**
 * The button that fixes the missing precondition: the domain dialog, the first legal field of the site settings (in the
 * editor it opens in place), or the client's record (the list when the site has none) where the legal pages are ticked
 * (UXF3-M, C3-10).
 */
function RefusalFix({ missing, clientId, slug, editor, onOpenDomain }: { missing: GoPublicPrecondition; clientId?: number; slug: string; editor?: MissingEditor; onOpenDomain: () => void }) {
  const command = GO_PUBLIC_FIX_COMMAND[missing];
  // The missing legal pages are named in the sentence, which says where to add them: no button.
  if (command === "none") return null;
  if (command === "domain") {
    return (
      <button type="button" className="admin-dialog-button" onClick={onOpenDomain}>
        {ui(PUBLISH_MENU_LABELS.domain)}
      </button>
    );
  }
  if (command === "clients") {
    return (
      <a className="admin-dialog-button" href={clientId === undefined ? CLIENTS_PAGE_PATH : clientRecordPath(clientId)}>
        {ui(OPEN_CLIENTS_LABEL)}
      </a>
    );
  }
  const firstLegalField = REQUIRED_LEGAL_FIELDS[0].path;
  if (editor) {
    return (
      <button type="button" className="admin-dialog-button" onClick={() => editor.goTo(firstLegalField)}>
        {ui(OPEN_SETTINGS_LABEL)}
      </button>
    );
  }
  return (
    <a className="admin-dialog-button" href={editorFieldUrl(slug, firstLegalField)}>
      {ui(OPEN_SETTINGS_LABEL)}
    </a>
  );
}

/** The sitemap address in a box with «Αντιγραφή»; a browser that blocks the clipboard still shows it, selected. */
function SitemapAddress({ address }: { address: string }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    const box = document.getElementById("cp-go-public-sitemap") as HTMLInputElement | null;
    navigator.clipboard?.writeText(address).then(
      () => {
        setCopied(true);
        window.setTimeout(() => setCopied(false), COPIED_MS);
      },
      () => box?.select(),
    );
  };
  return (
    <div className="cp-go-public-sitemap">
      <label htmlFor="cp-go-public-sitemap">{ui("Διεύθυνση του sitemap")}</label>
      <input id="cp-go-public-sitemap" className={`admin-dialog-input ${fieldSizeClass("url", "text")}`} readOnly value={address} />
      <button type="button" className="admin-dialog-button" onClick={copy}>
        {ui(copied ? COPIED_LABEL : COPY_LABEL)}
      </button>
    </div>
  );
}

/** The answer of the dry run: the refusal sentence, or what will change and the Search Console steps. */
function GoPublicBody({ answer }: { answer: GoPublicAnswer }) {
  if (answer.refused) {
    return (
      <p className="admin-dialog-error" role="alert" data-go-public-refused={answer.refused.missing}>
        {answer.refused.sentence}
      </p>
    );
  }
  return (
    <>
      <p className="admin-dialog-text">
        {answer.changes.length > 0
          ? ui("Θα απενεργοποιηθεί το «Εκτός μηχανών αναζήτησης» και, αμέσως μετά, θα δείτε το κανονικό σχέδιο της «Δημοσίευσης», που επιβεβαιώνετε εσείς· άλλο δεν αλλάζει.")
          : ui("Το «Εκτός μηχανών αναζήτησης» είναι ήδη ανενεργό· θα δείτε το κανονικό σχέδιο της «Δημοσίευσης».")}
      </p>
      <p className="admin-dialog-text">{ui("Μετά τη δημοσίευση η «Κατάσταση δημοσίευσης…» δείχνει τον έλεγχο για το Google. Ύστερα, στο Search Console:")}</p>
      {answer.searchConsole ? (
        <>
          <ol className="cp-go-public-steps">
            {answer.searchConsole.steps.map((step) => (
              <li key={step}>{step}</li>
            ))}
          </ol>
          <SitemapAddress address={answer.searchConsole.sitemapUrl} />
        </>
      ) : null}
    </>
  );
}

export function GoPublicDialog({
  site,
  editor,
  onClose,
  onOpenDomain,
  onChanged,
  onPublish,
}: {
  site: PublishSite;
  /** Opened from an editor: «Άνοιγμα στις «Ρυθμίσεις ιστότοπου»» opens the field there, in place. */
  editor?: MissingEditor;
  onClose: () => void;
  /** The refusal «ο τομέας δεν έχει συνδεθεί»: open «Σύνδεση τομέα…» for this site. */
  onOpenDomain: () => void;
  /** The tick was saved: the dashboard reads the site again. */
  onChanged: () => void;
  /** Open the normal «Δημοσίευση» of the site, told the revision of the save (to take it back if that publish is not confirmed). */
  onPublish: (revision: number | null) => void;
}) {
  const [answer, setAnswer] = useState<GoPublicAnswer | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [working, setWorking] = useState(false);

  // «Δοκιμή ξανά» after a failed first read asks for one more read (UXF3-N, C3-15).
  const [reads, setReads] = useState(0);
  /** «Κλείσιμο», where the focus goes when «Δοκιμή ξανά» (pressed, so gone) reads again: never the page behind the dialog. */
  const closeButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    void goPublicPlanRequest(site.slug).then((result) => (result.ok ? setAnswer(result.value) : setError(result.message)));
  }, [site.slug, reads]);

  const proceed = async () => {
    setWorking(true);
    setError(null);
    const result = await goPublicRequest(site.slug);
    setWorking(false);
    if (!result.ok) return setError(result.message);
    onChanged();
    onPublish(result.value.revision);
  };

  // «Δοκιμή ξανά»: the focus goes to «Κλείσιμο» first, then the first read is asked for again.
  const retry = () => {
    closeButton.current?.focus();
    setError(null);
    setReads((count) => count + 1);
  };

  const ready = answer !== null && answer.refused === null;
  return (
    <Dialog
      open
      lightDismiss={!working}
      title={`${menuTitle(GO_PUBLIC_LABEL)} — ${site.displayName}`}
      description={ui("Ένα βήμα για να βρίσκεται ο ιστότοπος στο Google: ελέγχει τα προαπαιτούμενα, απενεργοποιεί το «Εκτός μηχανών αναζήτησης» και ανοίγει τη «Δημοσίευση».")}
      onClose={onClose}
    >
      <style href="cp-go-public-dialog" precedence="default">
        {GO_PUBLIC_STYLES}
      </style>
      <GoPublicDialogStatus error={error} answer={answer} />
      {answer ? <GoPublicBody answer={answer} /> : null}
      <GoPublicDialogActions
        slug={site.slug}
        editor={editor}
        answer={answer}
        error={error}
        ready={ready}
        working={working}
        closeButton={closeButton}
        onClose={onClose}
        onOpenDomain={onOpenDomain}
        onRetry={retry}
        onProceed={() => void proceed()}
      />
    </Dialog>
  );
}

/** The error sentence, and the «Φόρτωση…» line while nothing has been answered yet. */
function GoPublicDialogStatus({ error, answer }: { error: string | null; answer: GoPublicAnswer | null }) {
  return (
    <>
      {error ? (
        <p className="admin-dialog-error" role="alert">
          {ui(error)}
        </p>
      ) : null}
      <div role="status">{error || answer ? null : <p className="admin-dialog-text">{ui("Φόρτωση…")}</p>}</div>
    </>
  );
}

/** The dialog's buttons: «Κλείσιμο»/«Άκυρο», then the retry, the fix of a refusal, or the continue button. */
function GoPublicDialogActions({ slug, editor, answer, error, ready, working, closeButton, onClose, onOpenDomain, onRetry, onProceed }: {
  slug: string;
  editor?: MissingEditor;
  answer: GoPublicAnswer | null;
  error: string | null;
  ready: boolean;
  working: boolean;
  closeButton: Ref<HTMLButtonElement>;
  onClose: () => void;
  onOpenDomain: () => void;
  onRetry: () => void;
  onProceed: () => void;
}) {
  return (
    <div className="admin-dialog-actions">
      <button ref={closeButton} type="button" className={ready ? "admin-dialog-button admin-dialog-quiet" : "admin-dialog-button"} onClick={onClose} {...(ready ? {} : { [AUTOFOCUS]: "" })}>
        {ui(ready ? CANCEL : CLOSE)}
      </button>
      {error && !answer ? (
        <button type="button" className="admin-dialog-button" onClick={onRetry}>
          {ui(RETRY_READ_LABEL)}
        </button>
      ) : null}
      {answer?.refused ? <RefusalFix missing={answer.refused.missing} clientId={answer.refused.clientId} slug={slug} editor={editor} onOpenDomain={onOpenDomain} /> : null}
      {ready ? (
        <button type="button" className="admin-dialog-button admin-dialog-primary" onClick={onProceed} disabled={working} {...{ [AUTOFOCUS]: "" }}>
          {ui(working ? WORKING_LABEL : CONTINUE_LABEL)}
        </button>
      ) : null}
    </div>
  );
}

const GO_PUBLIC_STYLES = `
.cp-go-public-steps { margin: 0 0 0.75rem; padding-left: 1.25rem; display: grid; gap: 0.35rem; overflow-wrap: anywhere; }
.cp-go-public-sitemap { display: grid; gap: 0.3rem; justify-items: start; }
.cp-go-public-sitemap input { width: 100%; font-size: 0.85rem; }
`;
