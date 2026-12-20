"use client";

import { useRef, type ReactNode } from "react";
import { quoted, ui } from "@/lib/ui-text";
import {
  buildStillRunning,
  DIFFERENCES_TITLE,
  executeLabelFor,
  type ConfirmFlow,
  FIRST_PUBLISH_LABEL,
  INVITE_DESCRIPTION,
  PUBLISH_ITEM_REASONS,
  PUBLISH_LABEL,
  PUBLISH_MENU_LABELS,
  RESTORE_FROM_GITHUB_LABEL,
  type RefusalCommand,
} from "../lib/publish-copy";
import { liveDiffersSentence } from "../lib/attention-copy";
import type { HandoverCommand } from "../lib/handover";
import type { OperationDone } from "../publish/types";
import {
  backupRestoreRequest,
  freshPublishInfo,
  goPublicUndoRequest,
  liveDifferencesRequest,
  operationRequest,
  type PlannedOperation,
  type StatusAnswer,
} from "./publish-api";
import { cancelStoppedRun, startLiveRun, type HandOff } from "./activity-store";
import { BrevoKeyDialog } from "./brevo-key-dialog";
import { HandoverDialog } from "./handover-dialog";
import { type PublishSite, type PublishFlow, carryMissingEditor, menuTitle, SettingsOpenerContext, settingsReturnLabel, type DoneAction, type ReturnableFlow } from "./publish-dialog-parts";
import { GoPublicDialog } from "./go-public-dialog";
import { MissingDialog } from "./missing-dialog";
import { OperationDialog } from "./publish-operation-dialog";
import { StatusDialog } from "./publish-status-dialog";
import { RollbackDialog } from "./publish-rollback-dialog";
import { ProvisionDialog } from "./publish-provision-dialog";
import { DomainDialog } from "./publish-domain-dialog";
import { SettingsDialog } from "./publish-settings-dialog";
import { AuditDialog } from "./publish-audit-dialog";
import { UpgradeAllDialog } from "./publish-upgrade-all-dialog";

// The dashboard's and the editor's way in: the dialogs, the publish badges and the flow type.
export { PublishBadgeChip } from "./publish-dialog-parts";
export type { PublishFlow } from "./publish-dialog-parts";

/**
 * The publishing dialogs (plan 35, DESIGN §2/§3/§7, WP7), shared by the dashboard (`/restoria`) and the editor's
 * Αρχείο menu. `PublishDialogs` shows the one `PublishFlow` asked for:
 *
 * - every operation (Πρώτη δημοσίευση, Δημοσίευση, Επαναφορά έκδοσης, Απόκρυψη από το κοινό / Επανεμφάνιση στο κοινό,
 *   Αναβάθμιση μηχανής, Επαναφορά από GitHub…) is `OperationDialog`: first the dry run's
 *   plan — each step «υπάρχει ήδη» / «θα δημιουργηθεί» / «χρειάζεται εσάς» (provisioning; the other operations
 *   create nothing, so «έχει ήδη γίνει» / «θα γίνει»), the warnings, «Βήμα-βήμα», and the
 *   folder name to type when a step is destructive — then the confirm button sends the same request with its `planHash`;
 * - «Κατάσταση δημοσίευσης…» asks again every 10 s only while the site is building, and is opened by itself after
 *   a publish;
 * - «Ρυθμίσεις δημοσίευσης…» has a password field for the Cloudflare key and only ever shows
 *   «Αποθηκεύτηκε · ελέγχθηκε …»; the stored key never comes back to the browser.
 */

// ---------------------------------------------------------------------------------------------------------
// The one entry point

const OFFLINE_DESCRIPTION =
  "Ο ιστότοπος θα σταματήσει να φαίνεται: κλείνει η διεύθυνση workers.dev και αποσυνδέονται οι τομείς του. Η «Δημοσίευση» δεν γίνεται όσο είναι κρυφός από το κοινό.";
const ONLINE_DESCRIPTION = "Ο ιστότοπος θα φαίνεται ξανά στη διεύθυνσή του και στους τομείς που είχε.";
const UPGRADE_DESCRIPTION =
  "Ο ιστότοπος παίρνει την τρέχουσα έκδοση της μηχανής Restoria· το περιεχόμενό του μένει ίδιο. Πρώτα συγκρίνονται οι σελίδες του με τη νέα έκδοση, κάτι που μπορεί να κρατήσει πάνω από 20 λεπτά· μετά χρειάζονται συνήθως 2–3 λεπτά κατασκευής στο Cloudflare.";
const ENGINE_ROLLBACK_DESCRIPTION = "Η μηχανή του ιστότοπου επιστρέφει στην έκδοση πριν από την τελευταία αναβάθμιση· το περιεχόμενο μένει όπως είναι τώρα.";
const BACKUP_RESTORE_DESCRIPTION =
  "Κάθε ιστότοπος επανέρχεται σε αυτόν τον υπολογιστή από το αντίγραφο ασφαλείας του στο GitHub. Χρήσιμο σε νέο υπολογιστή.";

/** After an operation: which site changed (none for the header's commands) and, for an operation, its answer. */
export type ChangedHandler = (slug?: string, done?: OperationDone) => void;

/** The button a finished «Λήψη αλλαγών» offers in the editor, which must load the new document. */
const RELOAD_EDITOR_LABEL = "Φόρτωση ξανά";

interface PublishDialogsProps {
  flow: PublishFlow | null;
  onClose: () => void;
  /** Something was set up, published or imported: read the overview again (and forget what is now stale). */
  onChanged: ChangedHandler;
  /** Open the next flow (a publish opens its status). */
  onFlow: (next: PublishFlow) => void;
  onStatus?: (slug: string, status: StatusAnswer) => void;
  /** The editor only: the online document replaced the local one, so the editor loads it again. */
  onImported?: () => void;
  /** The editor only: «Δημοσίευση στο Google…» saved the document (or took that save back), so the editor's copy is stale. */
  onDocumentChanged?: () => void;
  /** The dashboard only: the confirmed run went to the activity tray and the dialog closes at once (`onClose` follows). */
  onHandedOff?: (slug: string) => void;
  /** The dashboard only: a repair run inside its own dialog (step by step) finished; «Επισκευή με τη σειρά» moves on. */
  onRepairAnswered?: (slug: string) => void;
}

/**
 * The dialog of `flow`. A message in it that names «Ρυθμίσεις δημοσίευσης…» gets a button (`SettingsForMessages`) that
 * opens them with `flow` as `returnTo`: once they are closed this dialog comes back, built anew from the facts as they
 * are then (UX-022).
 */
export function PublishDialogs(props: PublishDialogsProps): ReactNode {
  const { flow, onFlow } = props;
  if (!flow) return null;
  const openSettings = flow.kind === "settings" ? null : () => onFlow({ kind: "settings", returnTo: flow });
  return (
    <SettingsOpenerContext.Provider value={openSettings}>
      {/* A new `returned` mounts the dialog anew, so it asks again. */}
      <FlowDialog key={"returned" in flow ? (flow.returned ?? 0) : 0} {...props} flow={flow} />
    </SettingsOpenerContext.Provider>
  );
}

/** The settings are closed: the dialog that asked for them comes back, its site's facts read again (exported for its test). */
export function comeBack(target: ReturnableFlow, onFlow: (next: PublishFlow) => void): void {
  const returned = Date.now();
  if (!("site" in target)) {
    onFlow({ ...target, returned });
    return;
  }
  // Not `answered`: a flow the tray opened on a finished run asks again, the settings having changed what it would say.
  void freshPublishInfo(target.site.slug, target.info).then((info) => onFlow({ ...target, answered: undefined, fromTray: undefined, info, returned }));
}

function FlowDialog({ flow, onClose, onChanged, onFlow, onStatus, onImported, onDocumentChanged, onHandedOff, onRepairAnswered }: PublishDialogsProps & { flow: PublishFlow }): ReactNode {
  switch (flow.kind) {
    case "settings": {
      const { returnTo } = flow;
      return <SettingsDialog onClose={returnTo ? () => comeBack(returnTo, onFlow) : onClose} returnLabel={settingsReturnLabel(returnTo)} onSaved={() => onChanged()} />;
    }
    case "upgradeAll":
      return <UpgradeAllDialog onClose={onClose} onDone={() => onChanged()} />;
    case "restoreBackup":
      return (
        <OperationDialog
          title={menuTitle(RESTORE_FROM_GITHUB_LABEL)}
          description={BACKUP_RESTORE_DESCRIPTION}
          executeLabel={executeLabelFor("restoreBackup")}
          run={(body) => backupRestoreRequest(body)}
          onClose={onClose}
          onDone={() => onChanged()}
        />
      );
    default:
      return <SiteFlow flow={flow} onClose={onClose} onChanged={onChanged} onFlow={onFlow} onStatus={onStatus} onImported={onImported} onDocumentChanged={onDocumentChanged} onHandedOff={onHandedOff} onRepairAnswered={onRepairAnswered} />;
  }
}

type SiteFlowData = Extract<PublishFlow, { site: PublishSite }>;

/** «Δημοσίευση στο Google…»: the tick is saved first, so the normal «Δημοσίευση» that opens next shows (and the Owner confirms) the plan with it. */
function SiteFlowGoPublic({
  site,
  info,
  editor,
  onFlow,
  onChanged,
  onDocumentChanged,
  onClose,
}: {
  site: PublishSite;
  info: SiteFlowData["info"];
  editor: SiteFlowData["missingEditor"];
  onFlow: (next: PublishFlow) => unknown;
  onChanged: ChangedHandler;
  onDocumentChanged?: () => unknown;
  onClose: () => unknown;
}) {
  // That publish takes the save back (`goPublic.revision`) when it is closed or refused before it is confirmed.
  return (
    <GoPublicDialog
      site={site}
      editor={editor}
      onClose={onClose}
      onOpenDomain={() => onFlow({ kind: "domain", site, info })}
      onChanged={() => {
        onDocumentChanged?.();
        onChanged(site.slug);
      }}
      onPublish={(revision) => void freshPublishInfo(site.slug, info).then((fresh) => onFlow({ kind: "publish", site, info: fresh, ...(revision === null ? {} : { goPublic: { revision } }) }))}
    />
  );
}

/** «Κλειδί Brevo»: a refusal that says the domain is missing offers «Σύνδεση τομέα…», which opens that dialog for the same site. */
function SiteFlowBrevoKey({
  site,
  info,
  turnstileFirst,
  onFlow,
  onDocumentChanged,
  onClose,
}: {
  site: PublishSite;
  info: SiteFlowData["info"];
  turnstileFirst: boolean | undefined;
  onFlow: (next: PublishFlow) => unknown;
  onDocumentChanged?: () => unknown;
  onClose: () => unknown;
}) {
  // A save that puts a new site key in the document makes the editor's copy stale (`onDocumentChanged`, UXF2-B4-D review R1).
  return <BrevoKeyDialog site={site} turnstileFirst={turnstileFirst} domainFirst={!info.domain} onDocumentChanged={onDocumentChanged} onClose={onClose} onOpenDomain={() => onFlow({ kind: "domain", site, info })} />;
}

/** The refusals of a publish that happen before anything is pushed: after one, «Εκτός μηχανών αναζήτησης» can safely go back on. */
const REFUSED_BEFORE_PUSH = new Set(["checks_failed", "remote_changed", "not_configured", "provider_auth", "busy", "offline", "not_provisioned", "engine_dirty"]);

function SiteFlow({
  flow,
  onClose,
  onChanged,
  onFlow,
  onStatus,
  onImported,
  onDocumentChanged,
  onHandedOff,
  onRepairAnswered,
}: {
  flow: Extract<PublishFlow, { site: PublishSite }>;
  onClose: () => void;
  onChanged: ChangedHandler;
  onFlow: (next: PublishFlow) => void;
  onStatus?: (slug: string, status: StatusAnswer) => void;
  onImported?: () => void;
  onDocumentChanged?: () => void;
  onHandedOff?: (slug: string) => void;
  onRepairAnswered?: (slug: string) => void;
}): ReactNode {
  const { site, info } = flow;
  // «Δημοσίευση στο Google…» saved the switch off before this publish: until the publish is confirmed (handed over) or
  // done, a close or a refusal takes that save back, once.
  const goPublicRevision = flow.goPublic?.revision ?? null;
  const goPublicOpen = useRef(goPublicRevision !== null);
  // The one undo in flight: a second Cancel waits for the same save instead of closing before it is done.
  const undoing = useRef<Promise<void> | null>(null);
  const undoGoPublic = (): Promise<void> => {
    if (goPublicRevision === null || !goPublicOpen.current) return undoing.current ?? Promise.resolve();
    goPublicOpen.current = false;
    undoing.current ??= (async () => {
      await goPublicUndoRequest(site.slug, goPublicRevision);
      onDocumentChanged?.();
      onChanged(site.slug);
    })();
    return undoing.current;
  };
  const closeAfterUndo = () => void undoGoPublic().then(onClose);
  const changed = (done?: OperationDone) => {
    goPublicOpen.current = false;
    onChanged(site.slug, done);
  };
  // After a publish the build starts on Cloudflare: its status (polled while building) is the next thing to see.
  // An import published nothing: the editor loads the new document instead (the dashboard has nothing to load).
  const publishNext = (done: OperationDone): DoneAction | undefined => {
    if (done.imported) return onImported ? { label: RELOAD_EDITOR_LABEL, onSelect: onImported } : undefined;
    return { label: PUBLISH_MENU_LABELS.status, onSelect: () => onFlow({ kind: "status", site, info, afterPublish: true }) };
  };
  // After a rollback the older version is served at once: the status shows it.
  const statusNext = (): DoneAction => ({ label: PUBLISH_MENU_LABELS.status, onSelect: () => onFlow({ kind: "status", site, info }) });
  // After a first publish or a domain: the handover guide shows what is left (plan 39 task 2b).
  const handoverNext = (): DoneAction => ({ label: PUBLISH_MENU_LABELS.handover, onSelect: () => onFlow(carryMissingEditor({ kind: "handover", site, info }, flow)) });
  // A first publish whose build still runs hands over to the status, which follows it (plan 62 H1); the guide is
  // one menu away meanwhile.
  const followBuild = (done: OperationDone): DoneAction | undefined =>
    buildStillRunning(done) ? { label: PUBLISH_MENU_LABELS.status, onSelect: () => onFlow({ kind: "status", site, info, afterPublish: true }) } : undefined;
  const firstPublishNext = (done: OperationDone): DoneAction => followBuild(done) ?? handoverNext();
  // The confirm button hands the confirmed run to the activity tray and the dialog closes (plan 62 Phase 5): the Owner keeps
  // working; the tray follows the request and then the build, and its «Λεπτομέρειες» opens this flow again on the answer.
  const handOffTo = (title: string) => (handOff: HandOff) => {
    // Confirmed: the Owner saw the plan (it says it opens the site to Google); the tray runs it, nothing is taken back.
    goPublicOpen.current = false;
    startLiveRun({ site, flowKind: flow.kind, info, title, ...handOff });
    onHandedOff?.(site.slug);
    onClose();
  };
  // A command a refusal names, or the handover guide's button: opened as the menus open it. In the editor a publish start
  // goes through the editor's own publish (held by its reasons, saved first), never straight to a plan (B5-A re-review).
  // Not given to «Πρώτη δημοσίευση…» / its repair: before a first publish the menus hold «Κατάσταση δημοσίευσης…», and
  // provisioning is never refused as not set up, so «Έλεγχος ξανά» is its way on.
  const openCommand = (command: HandoverCommand | RefusalCommand, options: { returnTo?: ReturnableFlow; turnstileFirst?: boolean } = {}) => {
    if (command === "publish" && flow.missingEditor) {
      void flow.missingEditor.publish(false);
      return;
    }
    void freshPublishInfo(site.slug, info).then((fresh) => onFlow(carryMissingEditor({ kind: command, site, info: fresh, ...options }, flow)));
  };
  // The guide's buttons: the dialogs a step opens to look at or fix something close back to the guide, which then reads fresh
  // facts (UXF3-M, C3-09). «Σύνδεση τομέα…» and «Πρώτη δημοσίευση…» come back through their own follow-up (`handoverNext`).
  const openFromGuide = (command: HandoverCommand, turnstileFirst = false) => {
    const comesBack = command === "status" || command === "missing" || command === "goPublic" || command === "brevoKey";
    openCommand(command, { ...(comesBack ? { returnTo: flow } : {}), ...(turnstileFirst ? { turnstileFirst } : {}) });
  };
  // A dialog the guide opened closes back to the guide; any other closes.
  const { returnTo, fromTray } = flow;
  const closeOrReturn = returnTo ? () => comeBack(returnTo, onFlow) : onClose;
  const refusedBeforePush = (refusal: { code: string | null }) => {
    if (refusal.code !== null && REFUSED_BEFORE_PUSH.has(refusal.code)) void undoGoPublic();
    return false;
  };
  const publishing = (operation: PlannedOperation, confirmFlow: ConfirmFlow, title: string, description: string, extra: Record<string, unknown> = {}) => (
    <OperationDialog
      // The dialog names its site; the activity tray's row (`handOffTo`) names the site itself.
      title={`${menuTitle(title)}: ${quoted(site.displayName)}`}
      description={description}
      executeLabel={executeLabelFor(confirmFlow)}
      run={(body) => operationRequest(site.slug, operation, { ...body, ...extra })}
      rebuildable={operation === "publish"}
      siteSlug={site.slug}
      editor={flow.missingEditor}
      testOption={operation === "publish" ? { initial: flow.test ?? info.test } : undefined}
      doneAction={operation === "publish" ? publishNext : undefined}
      onHandOff={handOffTo(title)}
      onRefused={goPublicRevision === null ? undefined : refusedBeforePush}
      onCommand={openCommand}
      answered={flow.answered}
      answeredPlan={fromTray?.plan ?? undefined}
      onStopCancelled={fromTray ? () => cancelStoppedRun(fromTray.trayId) : undefined}
      onClose={goPublicRevision === null ? onClose : closeAfterUndo}
      onDone={changed}
    />
  );
  switch (flow.kind) {
    case "publish":
      if (!info.provisioned) {
        return (
          <ProvisionDialog
            site={site}
            info={info}
            editor={flow.missingEditor}
            testInitial={flow.test}
            doneAction={firstPublishNext}
            onHandOff={handOffTo(FIRST_PUBLISH_LABEL)}
            answered={flow.answered}
            onClose={onClose}
            onDone={changed}
          />
        );
      }
      return publishing("publish", "publish", PUBLISH_LABEL, ui("Οι αλλαγές του «{name}» θα σταλούν και ο ιστότοπος θα κατασκευαστεί ξανά.", { name: site.displayName }));
    case "provision":
      return (
        <ProvisionDialog
          site={site}
          info={info}
          repair={info.provisioned}
          doneAction={followBuild}
          onHandOff={handOffTo(PUBLISH_MENU_LABELS.provision)}
          answered={flow.answered}
          onClose={onClose}
          onDone={(done) => {
            changed(done);
            onRepairAnswered?.(site.slug);
          }}
        />
      );
    case "status":
      return <StatusDialog site={site} afterPublish={flow.afterPublish} retryOnOpen={flow.retry} onStatus={onStatus} onRetried={changed} onClose={closeOrReturn} />;
    case "rollback":
      return <RollbackDialog site={site} onClose={onClose} onDone={changed} doneAction={statusNext} onCommand={openCommand} />;
    case "offline":
      return publishing("offline", "offline", menuTitle(PUBLISH_MENU_LABELS.offline), OFFLINE_DESCRIPTION, { offline: true });
    case "online":
      return publishing("offline", "online", PUBLISH_MENU_LABELS.online, ONLINE_DESCRIPTION, { offline: false });
    case "upgrade":
      return publishing("upgrade", "upgrade", menuTitle(PUBLISH_MENU_LABELS.upgrade), UPGRADE_DESCRIPTION);
    case "engineRollback":
      return publishing("engine_rollback", "engineRollback", menuTitle(PUBLISH_MENU_LABELS.engineRollback), ENGINE_ROLLBACK_DESCRIPTION);
    case "liveDifferences":
      return (
        <OperationDialog
          title={ui(DIFFERENCES_TITLE)}
          run={() => liveDifferencesRequest(site.slug)}
          executeLabel=""
          readOnlyDifferences={liveDiffersSentence(site.displayName, info.liveDiffering ?? 0)}
          onClose={onClose}
        />
      );
    case "invite":
      return publishing("invite", "invite", menuTitle(PUBLISH_MENU_LABELS.invite), INVITE_DESCRIPTION);
    case "audit":
      return <AuditDialog site={site} onClose={onClose} />;
    case "handover":
      // The guide stays open across runs (a first publish, a test publish): its next dialog reads the facts again.
      return (
        <HandoverDialog
          site={site}
          editor={flow.missingEditor}
          onClose={onClose}
          onCommand={openFromGuide}
        />
      );
    case "domain":
      return <DomainDialog site={site} doneAction={handoverNext} onClose={onClose} onDone={changed} onCommand={openCommand} />;
    case "brevoKey":
      return <SiteFlowBrevoKey site={site} info={info} turnstileFirst={flow.turnstileFirst} onFlow={onFlow} onDocumentChanged={onDocumentChanged} onClose={closeOrReturn} />;
    case "missing":
      // «Δοκιμαστική δημοσίευση…»: the editor saves first and marks the publish start; the dashboard opens the plan from the disk's facts.
      // Held as the menus hold it: the editor knows its own reasons, the dashboard only that the site is hidden (review R1).
      return (
        <MissingDialog
          site={site}
          editor={flow.missingEditor}
          testHold={flow.missingEditor ? flow.missingEditor.publishHold() : info.offline ? PUBLISH_ITEM_REASONS.hidden : null}
          onTestPublish={() => (flow.missingEditor ? void flow.missingEditor.publish(true) : void freshPublishInfo(site.slug, info).then((fresh) => onFlow({ kind: "publish", site, info: fresh, test: true })))}
          onClose={closeOrReturn}
        />
      );
    case "goPublic":
      return <SiteFlowGoPublic site={site} info={info} editor={flow.missingEditor} onFlow={onFlow} onChanged={onChanged} onDocumentChanged={onDocumentChanged} onClose={closeOrReturn} />;
  }
}
