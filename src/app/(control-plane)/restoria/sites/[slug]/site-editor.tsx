"use client";

import { useCallback, useMemo, useRef, useState } from "react";
import { AdminApp } from "@/app/admin/AdminApp";
import { useDialogs } from "@/app/admin/dialogs";
import type { EditorApi, EditorHost, SiteCommands } from "@/app/admin/host";
import { saveCopyDocument } from "@/app/admin/use-persistence";
import { Z_LAYERS } from "@/lib/admin-layout";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { startHidden } from "@/lib/start-hidden";
import { ui } from "@/lib/ui-text";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { focusMissingBadge, MissingDock } from "../../components/missing-dialog";
import { missingRequest, publishOverviewRequest } from "../../components/publish-api";
import { PublishDialogs, type ChangedHandler, type PublishFlow } from "../../components/publish-dialogs";
import { PublishTray } from "../../components/publish-tray";
import { currentTrays, subscribeAnswers } from "../../components/activity-store";
import { libraryCommands } from "../../components/library-api";
import { fetchSites, renameSiteRequest, trashSiteRequest } from "../../components/site-api";
import { AttachSiteDialog, DuplicateSiteDialog, MessageDialog, NewSiteDialog, OpenSiteDialog, unsavedDeleteDialog } from "../../components/site-dialogs";
import { dashboardAfterTrash, dashboardReturnPath, renameDialog, siteEditorPath } from "../../lib/dashboard-copy";
import { assignLocation, leaveEditor, leaveForUrl, LEAVING_SAVE_SENTENCE, UNSAVED_LEAVE_DIALOG } from "../../lib/leave-editor";
import { applyExampleClear, hasExampleRows, missingBadgeLabel, missingCount, pathKey, type MissingEditor, type MissingReport } from "../../lib/missing-copy";
import type { MessageAction } from "../../lib/message-action";
import { createPublishTracker, isFinishedPublish, ownRunning, readAfterOperation, refreshThenMarkStart } from "../../lib/publish-finished";
import {
  ATTACH_LABEL,
  PUBLISH_NEEDS_SAVE,
  PUBLISH_ITEM_REASONS,
  PUBLISH_NOT_STARTED_TITLE,
  siteDeleteDialog,
  type SitePublishInfo,
} from "../../lib/publish-copy";
import type { SiteMeta, SiteSummary } from "../../lib/sites";
import { useBackupOnLeave } from "./backup-on-leave";
import { backupMenuItem, publishMenuItems, siteMenuActions, type SiteMenuContext } from "./site-editor-menus";

/**
 * A local site in the editor (plan 34, DESIGN §2.1/§3.1): `AdminApp` on the local host, plus the File menu's
 * site commands (`SiteCommands`) and the dialogs behind them.
 *
 * - Every command that leaves or copies the site first asks the editor to save (`api.flush()`), so a copy has
 *   the latest edits and nothing is left behind. A copy or a deletion after a failed save says so in its dialog.
 * - Leaving is a full page load (`location.assign`), never a client-side route change: the editor's own
 *   unsaved-changes guard (`beforeunload`) then still speaks if a save failed, and the next editor starts from
 *   a clean slate.
 * - A refusal that arrives after its dialog closed (rename, delete, listing the sites) is shown in a small
 *   dialog, with the route's own Greek sentence.
 * - Publishing (plan 35 WP7): Αρχείο → Δημοσίευση (or «Πρώτη δημοσίευση…»), Κατάσταση δημοσίευσης, Επαναφορά
 *   έκδοσης…, Απόκρυψη από το κοινό… open the dashboard's own dialogs (`publish-dialogs.tsx`). What goes out is what is
 *   on disk, so a publish saves first and does not start when that save fails. They are disabled on a linked,
 *   read-only folder, which is never published from here. «Λήψη αλλαγών» replaces the local
 *   document, so the editor then loads it again. «Αντίγραφο ασφαλείας (GitHub)» says when the last backup went
 *   out and why the next one is failing, if it is.
 * - The component library (plan 42 phase 4) reaches the editor as `commands.library` (`library-api.ts`).
 * - A confirmed publish goes on in the activity tray (`publish-tray.tsx`, plan 62 Phase 5) while the editing goes on:
 *   its steps, then its build on Cloudflare; a build the dashboard started is followed here too.
 */

export type OpenDialog =
  | { kind: "new"; sites: SiteSummary[] }
  /** `infoBySlug`: each site's publishing facts, `undefined` when they could not be read. */
  | { kind: "open"; sites: SiteSummary[]; infoBySlug?: Readonly<Record<string, SitePublishInfo>> }
  | { kind: "duplicate"; sites: SiteSummary[]; unsaved: boolean }
  /** «Αποθήκευση ως νέος ιστότοπος…» of a tab whose site was saved elsewhere: the copy gets `doc`, this tab's work. */
  | { kind: "save-copy"; sites: SiteSummary[]; doc: unknown }
  | { kind: "message"; message: string; title?: string; action?: MessageAction }
  | { kind: "attach" };

/** The docked «Τι λείπει» bar's state: the editor it went in and the field the Owner is at. */
type MissingDockState = { api: EditorApi; currentKey: string | null };

/** «Αποθήκευση ως νέος ιστότοπος…» made the copy but could not write this tab's work into it. */
const SAVE_COPY_FAILED_TITLE = "Ο νέος ιστότοπος δεν πήρε τις αλλαγές σας";
function saveCopyFailed(name: string): string {
  return ui("Ο ιστότοπος «{name}» δημιουργήθηκε με την τελευταία αποθηκευμένη μορφή, αλλά οι αλλαγές αυτής της καρτέλας δεν γράφτηκαν σε αυτόν· μένουν εδώ, σε αυτή την καρτέλα.", { name });
}

/**
 * Where «Αποθήκευση πριν την έξοδο…» sits: over the editor, at the bottom centre, above the tray and the bottom sheet
 * (`Z_LAYERS.leavingSign`). Idle, the live region stays in the page, empty and out of sight, so a screen reader
 * announces the text when it is set.
 */
const LEAVING_SIGN_STYLES = `
.cp-leaving-sign { position: fixed; bottom: 1rem; left: 50%; transform: translateX(-50%); z-index: ${Z_LAYERS.leavingSign}; margin: 0; padding: var(--rs-space-1) var(--rs-space-3); border: 1px solid ${P.border}; border-radius: var(--rs-radius-lg); background: ${P.surfaceAlt}; color: ${P.ink}; font-size: var(--rs-text-md); box-shadow: var(--rs-shadow-2); }
.cp-leaving-idle { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip-path: inset(50%); white-space: nowrap; border: 0; }
`;

/** The message dialog's title for a command the server refused. */
const REFUSED_TITLE = "Η ενέργεια δεν ολοκληρώθηκε";

/** Load the editor again: the document on disk changed under it («Λήψη αλλαγών»). */
function reloadEditor(): void {
  window.location.reload();
}

/** `api.flush()`, where a throw counts as «not saved» (the command goes on; a copy then says so). */
function saveFirst(api: EditorApi): Promise<boolean> {
  return api.flush().catch(() => false);
}

/** «Διαγραφή»: save first, ask in the app, move the site to the trash and leave for the dashboard (its `confirm` and `setOpen` are the page's). */
async function deleteSiteAfterConfirm(
  api: EditorApi,
  page: {
    site: { displayName: string; slug: string; readOnly: boolean };
    info: SitePublishInfo;
    confirm: ReturnType<typeof useDialogs>["confirm"];
    setOpen: (dialog: OpenDialog | null) => void;
  },
): Promise<void> {
  const { site, info, confirm, setOpen } = page;
  // Saved first, so the copy in the trash — the one «Επαναφορά» brings back — has every edit; when that save
  // fails, the dialog says the trash copy lacks the last changes before anything is deleted.
  const saved = await saveFirst(api);
  // A linked read-only folder's dialog also says its repository is never touched (as on the dashboard).
  const dialog = siteDeleteDialog(site, info);
  const confirmed = await confirm(unsavedDeleteDialog(dialog, saved));
  if (!confirmed) return;
  const result = await trashSiteRequest(site.slug);
  // The dashboard then says it went to the trash, with «Επαναφορά» (the entry is named in the URL).
  // The Owner has confirmed the deletion (and what a failed save costs): the browser asks nothing more.
  if (result.ok) leaveForUrl(api, dashboardAfterTrash(result.value.entry));
  else setOpen({ kind: "message", message: result.message });
}

export function SiteEditor({
  slug,
  title,
  media,
  host,
  publishInfo,
  clientId,
}: {
  slug: string;
  title: string;
  media: MediaLibraryEntry[];
  host: EditorHost;
  /** What `site.json` says about publishing (no provider asked). */
  publishInfo: SitePublishInfo;
  /** The «Πελάτες» record linked to this site, `null` when there is none («Καρτέλα πελάτη» is then not offered). */
  clientId: number | null;
}) {
  // The menu items below are built once per language: they are outside the editor's own redrawn frame.
  const language = useUiLanguage();
  const { confirm, prompt, element } = useDialogs();
  const [open, setOpen] = useState<OpenDialog | null>(null);
  /** The editor the last site command came from: a dialog it opened answers the Owner, so the page may then change quietly. */
  const [editorApi, setEditorApi] = useState<EditorApi | null>(null);
  // «Αποθήκευση πριν την έξοδο…» while «← Οι ιστότοποί μου» saves a pending edit first (UXF-17).
  const [leavingSave, setLeavingSave] = useState(false);
  const [displayName, setDisplayName] = useState(host.siteName ?? slug);
  const [info, setInfo] = useState(publishInfo);
  const [flow, setFlow] = useState<PublishFlow | null>(null);
  /** An import replaced the document on disk: closing its dialog loads the editor again. */
  const imported = useRef(false);
  /** The editor's listeners for a finished publish (`SiteCommands.onPublished`) and the revision last published, as this page knows them. */
  const [publishTracker] = useState(() => createPublishTracker(publishInfo.publishedRevision));

  /**
   * Read this site's publishing facts again (only its own `site.json`); the menu's labels follow them. `read.tell`: tell
   * the editor's listeners when the last published revision changed, which only a publish elsewhere (the dashboard in
   * another tab) does unseen. The editor has no start copy then and freezes the saved document as it is now. `read.own`:
   * the revision is a publish this editor reports itself (`readAfterOperation`), never "elsewhere" (RES-CPE-01).
   */
  const refreshInfo = useCallback(async (read: { tell: boolean; own: boolean } = { tell: true, own: false }): Promise<SitePublishInfo | null> => {
    const result = await publishOverviewRequest(slug);
    const next = result.ok ? result.value.sites[slug] : undefined;
    if (!next) return null;
    setInfo(next);
    // The server records the new revision before this page's own running publish reports back: that one is told as "own".
    publishTracker.observe(next.publishedRevision, { tell: read.tell, own: read.own || currentTrays().some((tray) => ownRunning(tray, slug)) });
    return next;
  }, [slug, publishTracker]);

  /** Whether the publishing settings are filled in, read when the backup dialog opens; an unread state keeps the usual sentence. */
  const readSettingsConfigured = useCallback(async (): Promise<boolean> => {
    const result = await publishOverviewRequest(slug);
    return result.ok ? result.value.settings.configured : true;
  }, [slug]);

  /** How many rows «Τι λείπει πριν τη δημοσίευση» lists as stopping a publish (the task bar's badge); `null` until read. */
  const [missing, setMissing] = useState<number | null>(null);
  // Several saves ask in a row: only the answer of the latest request counts, an older one that arrives late is dropped.
  const missingRequests = useRef(0);
  /** The list as last read: the docked bar counts and walks it (`MissingDock`). */
  const [missingReport, setMissingReport] = useState<MissingReport | null>(null);
  /** After a «Μετάβαση» from the list: the editor it went in and the field the Owner is at; the list stays as a docked bar. */
  const [dock, setDock] = useState<MissingDockState | null>(null);
  const refreshMissing = useCallback(() => {
    const mine = ++missingRequests.current;
    void missingRequest(slug).then((result) => {
      if (!result.ok || mine !== missingRequests.current) return;
      setMissingReport(result.value);
      setMissing(missingCount(result.value));
      // A save can make the list name follow the site's name: «Μετονομασία…» and the heading start from the new one.
      if (result.value.displayName) setDisplayName(result.value.displayName);
    });
  }, [slug]);

  useBackupOnLeave(slug, host.readOnly);

  /**
   * Opens the publish plan from this editor: what goes out is what is on disk, so the edits are saved first and a failed
   * save stops it; the dashboard may have published meanwhile (a test publish), so the facts are read again and told to the
   * editor before its start copy is recorded. `test`: the plan opens with «Δοκιμαστική δημοσίευση» ticked (UXF2-B5-A).
   */
  /** Why a publish may not start from here now, as the menu's reasons say it (UXF2-B5-A review R1), or `null`. */
  const publishHoldOf = useCallback(
    (api: EditorApi): string | null => (host.readOnly ? PUBLISH_ITEM_REASONS.readOnly : info.offline ? PUBLISH_ITEM_REASONS.hidden : api.publishHold()),
    [host.readOnly, info],
  );

  const startPublish = useCallback(
    async (api: EditorApi, test: boolean, missingEditor: MissingEditor) => {
      // Every start here (the list's buttons, the guide's step) is outside the held-back «Δημοσίευση»: it is held by the same reasons.
      const hold = publishHoldOf(api);
      if (hold !== null) {
        setOpen({ kind: "message", title: PUBLISH_NOT_STARTED_TITLE, message: hold });
        return;
      }
      if (!(await saveFirst(api))) {
        setOpen({ kind: "message", title: PUBLISH_NOT_STARTED_TITLE, message: PUBLISH_NEEDS_SAVE });
        return;
      }
      const fresh = (await refreshThenMarkStart(refreshInfo, () => api.markPublishStart())) ?? info;
      setFlow({ kind: "publish", site: { slug, displayName }, info: fresh, missingEditor, ...(test ? { test } : {}) });
    },
    [refreshInfo, info, slug, displayName, publishHoldOf],
  );

  /**
   * What «Τι λείπει» may do in this editor (UXF-12): open a field in place (the list closes and stays as a docked bar),
   * and empty the example's leftovers as one undoable step, saved at once so the list reads the new file.
   */
  const missingEditorFor = useCallback(
    (api: EditorApi): MissingEditor => {
      const editor: MissingEditor = {
        goTo(path) {
          setDock({ api, currentKey: pathKey(path) });
          setFlow(null);
          refreshMissing();
          // After the dialog is gone, so its closing does not take the focus back from the field.
          window.setTimeout(() => api.openField(path), 0);
        },
        async clear(parts) {
          const { doc, cleared } = applyExampleClear(api.document(), parts);
          if (cleared.length === 0) return 0;
          api.replaceDocument(doc);
          await saveFirst(api);
          refreshMissing();
          return cleared.length;
        },
        async undo() {
          api.undo();
          await saveFirst(api);
          refreshMissing();
        },
        publish: (test) => startPublish(api, test, editor),
        publishHold: () => publishHoldOf(api),
      };
      return editor;
    },
    [refreshMissing, startPublish, publishHoldOf],
  );

  // The editor's first-open line speaks of the sample: only while a row that stops a publish is the example's (V3-7).
  const sampleLeft = missingReport !== null && hasExampleRows(missingReport);
  const commands = useMemo<SiteCommands>(() => {
    /** The workspace's sites, for a dialog that lists them or checks a folder name against them. */
    const withSites = async (show: (sites: SiteSummary[]) => OpenDialog) => {
      const result = await fetchSites();
      setOpen(result.ok ? show(result.value) : { kind: "message", message: result.message });
    };
    /** «← Οι ιστότοποί μου», «Καρτέλα πελάτη»: a pending edit is saved first, a failed save is asked in the app, never by the browser. */
    const leaveThrough = (api: EditorApi, url: string) =>
      leaveEditor({
        isPreviewingSaved: () => api.isPreviewingSaved(),
        flush: () => api.flush(),
        showSaving: setLeavingSave,
        askLeaveUnsaved: () => confirm({ ...UNSAVED_LEAVE_DIALOG, message: ui(UNSAVED_LEAVE_DIALOG.message) }),
        allowLeave: () => api.allowLeave(),
        leave: () => assignLocation(url),
      });
    const menuContext: SiteMenuContext = { slug, displayName, info, readOnly: host.readOnly, clientId, refreshInfo, readSettingsConfigured, startPublish, missingEditorFor, saveFirst, setFlow, setOpen };
    const { missingItem, openMissing, siteActions, openSpamCheck } = siteMenuActions(menuContext, leaveThrough);
    return {
      siteName: displayName,
      async newSite(api) {
        setEditorApi(api);
        await saveFirst(api);
        await withSites((sites) => ({ kind: "new", sites }));
      },
      async openSite(api) {
        setEditorApi(api);
        await saveFirst(api);
        const overview = await publishOverviewRequest();
        const infoBySlug = overview.ok ? overview.value.sites : undefined;
        await withSites((sites) => ({ kind: "open", sites, infoBySlug }));
      },
      async duplicateSite(api) {
        setEditorApi(api);
        const saved = await saveFirst(api);
        await withSites((sites) => ({ kind: "duplicate", sites, unsaved: !saved }));
      },
      async saveAsCopy(doc, api) {
        setEditorApi(api);
        await withSites((sites) => ({ kind: "save-copy", sites, doc }));
      },
      async renameSite() {
        const next = await prompt(renameDialog({ displayName, slug }));
        if (next === null || next === displayName) return next;
        const result = await renameSiteRequest(slug, next);
        if (!result.ok) {
          setOpen({ kind: "message", message: result.message });
          return null;
        }
        setDisplayName(result.value.displayName);
        return result.value.displayName;
      },
      deleteSite: (api) => deleteSiteAfterConfirm(api, { site: { displayName, slug, readOnly: host.readOnly }, info, confirm, setOpen }),
      close: (api) => leaveThrough(api, dashboardReturnPath(document.referrer, window.location.origin, slug)),
      siteActions,
      spamCheck: openSpamCheck,
      onPublished: publishTracker.listen,
      publishing: [...publishMenuItems(menuContext), missingItem, backupMenuItem(menuContext)],
      ...(host.readOnly ? {} : { missing: { count: missing, siteKey: slug, sampleLeft, badgeLabel: missingBadgeLabel(missing ?? 0), refresh: refreshMissing, open: openMissing } }),
      // A linked read-only folder: «Επεξεργασία εδώ…» in its read-only notice (plan 36).
      ...(host.readOnly
        ? {
            attach: {
              label: ATTACH_LABEL,
              run: (api: EditorApi) => {
                setEditorApi(api);
                setOpen({ kind: "attach" });
              },
            },
          }
        : {}),
      // The component library (plan 42 phase 4): «Στοιχεία», «Στη βιβλιοθήκη», «Ενημέρωση»; never on a linked folder.
      ...(host.readOnly ? {} : { library: libraryCommands(slug) }),
    };
    // `language` is no value the commands read: the menu items are drawn again when it changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [confirm, prompt, slug, displayName, clientId, host.readOnly, info, refreshInfo, missing, sampleLeft, refreshMissing, missingEditorFor, startPublish, language]);

  const dismiss = () => setOpen(null);
  const created = ({ url }: { url: string }) => leaveForUrl(editorApi, url);
  /**
   * The copy exists (with what is on disk): this tab's work is written into it, then the editor moves there. Like every
   * new site the copy is hidden from search engines (`startHidden`, plan 40 A21), whatever this tab's work says.
   */
  const createdWithDoc = (doc: unknown) => async ({ site, url }: { site: SiteMeta; url: string }) => {
    const failure = await saveCopyDocument(siteEditorPath(site.slug), site, startHidden(doc));
    if (!failure) {
      leaveForUrl(editorApi, url);
      return;
    }
    setOpen({ kind: "message", title: SAVE_COPY_FAILED_TITLE, message: `${saveCopyFailed(site.displayName)} ${failure}` });
  };
  const changed: ChangedHandler = (changedSlug, done) => {
    // Another site's change (or the bulk upgrade's end) says nothing about this one (UXF-24 re-review N3).
    if (changedSlug !== undefined && changedSlug !== slug) return;
    if (done?.imported) imported.current = true;
    if (isFinishedPublish(done, slug)) publishTracker.notify("own");
    // A finished publish of this editor was told above; its other publish answers count as its own; any other change
    // may carry a publish from elsewhere.
    void refreshInfo(readAfterOperation(done, slug));
  };
  // «Ρυθμίσεις δημοσίευσης…» over the dialog that names them, which shows again once they are closed (UX-022).
  const openSettings = () => setFlow({ kind: "settings" });
  // «Δημοσίευση στο Google…» saved the document (or took its save back): this tab's copy is stale, so closing the flow loads it again.
  const documentChanged = () => {
    imported.current = true;
  };
  const closeFlow = () => {
    setFlow(null);
    if (!imported.current) return;
    // A confirmed run is still in flight (the dialog handed it to the tray): a reload now would lose its answer, so the
    // page loads again once the answer is a finished publish; a refusal stays in the tray.
    if (currentTrays().some((tray) => tray.state.phase === "running")) {
      const stop = subscribeAnswers((answeredSlug, answer) => {
        if (answeredSlug !== slug) return;
        stop();
        if (answer.ok && answer.value.kind === "done") reloadEditor();
      });
      return;
    }
    reloadEditor();
  };

  return (
    <>
      <AdminApp title={title} media={media} host={host} commands={commands} />
      {element}
      <SiteEditorLeavingSign leavingSave={leavingSave} />
      <SiteEditorDock dock={dock} report={missingReport} flow={flow} slug={slug} displayName={displayName} info={info} missingEditorFor={missingEditorFor} setDock={setDock} setFlow={setFlow} />
      <SiteEditorDialogs
        open={open}
        slug={slug}
        displayName={displayName}
        onDismiss={dismiss}
        onCreated={created}
        createdWithDoc={createdWithDoc}
        onOpenSettings={openSettings}
      />
      <SiteEditorPublish
        flow={flow}
        slug={slug}
        displayName={displayName}
        onClose={closeFlow}
        onChanged={changed}
        onFlow={setFlow}
        onDocumentChanged={documentChanged}
      />
    </>
  );
}

/** «Αποθήκευση πριν την έξοδο…»: its styles and the live region that says it (empty while idle). */
function SiteEditorLeavingSign({ leavingSave }: { leavingSave: boolean }) {
  return (
    <>
      <style href="cp-leaving-sign" precedence="default">
        {LEAVING_SIGN_STYLES}
      </style>
      <p role="status" className={leavingSave ? "cp-leaving-sign" : "cp-leaving-idle"}>
        {leavingSave ? ui(LEAVING_SAVE_SENTENCE) : ""}
      </p>
    </>
  );
}

/** The docked «Τι λείπει» bar, shown only after a «Μετάβαση» from the list. */
function SiteEditorDock({
  dock,
  report,
  flow,
  slug,
  displayName,
  info,
  missingEditorFor,
  setDock,
  setFlow,
}: {
  dock: MissingDockState | null;
  report: MissingReport | null;
  flow: PublishFlow | null;
  slug: string;
  displayName: string;
  info: SitePublishInfo;
  missingEditorFor: (api: EditorApi) => MissingEditor;
  setDock: (dock: MissingDockState | null) => void;
  setFlow: (flow: PublishFlow | null) => void;
}) {
  // Mounted while a dialog is open (hidden): «Λίστα» is then still there to take the focus back when the list closes.
  if (!dock) return null;
  return (
    <MissingDock
      report={report}
      currentKey={dock.currentKey}
      hidden={flow !== null}
      onGo={(row) => {
        setDock({ api: dock.api, currentKey: pathKey(row.path) });
        dock.api.openField(row.path);
      }}
      onList={() => setFlow({ kind: "missing", site: { slug, displayName }, info, missingEditor: missingEditorFor(dock.api) })}
      onClose={() => {
        // The bar goes, and so does the button that was pressed: the focus goes to the badge, which stays.
        focusMissingBadge(document);
        setDock(null);
      }}
    />
  );
}

/** The dialog behind a File-menu site command (new, duplicate, save as a copy, open, message, attach), whichever is open. */
function SiteEditorDialogs({
  open,
  slug,
  displayName,
  onDismiss,
  onCreated,
  createdWithDoc,
  onOpenSettings,
}: {
  open: OpenDialog | null;
  slug: string;
  displayName: string;
  onDismiss: () => void;
  onCreated: (created: { url: string }) => void;
  createdWithDoc: (doc: unknown) => (created: { site: SiteMeta; url: string }) => void;
  onOpenSettings: () => void;
}) {
  return (
    <>
      {open?.kind === "new" ? <NewSiteDialog open sites={open.sites} onCancel={onDismiss} onCreated={onCreated} /> : null}
      {open?.kind === "duplicate" ? (
        <DuplicateSiteDialog
          open
          source={{ slug, displayName }}
          unsaved={open.unsaved}
          sites={open.sites}
          onCancel={onDismiss}
          onCreated={onCreated}
        />
      ) : null}
      {open?.kind === "save-copy" ? (
        <DuplicateSiteDialog
          open
          title="Αποθήκευση ως νέος ιστότοπος"
          source={{ slug, displayName }}
          sites={open.sites}
          onCancel={onDismiss}
          onCreated={createdWithDoc(open.doc)}
        />
      ) : null}
      {open?.kind === "open" ? <OpenSiteDialog open sites={open.sites} currentSlug={slug} infoBySlug={open.infoBySlug} onCancel={onDismiss} /> : null}
      {open?.kind === "message" ? (
        <MessageDialog open title={open.title ?? REFUSED_TITLE} message={open.message} onClose={onDismiss} onOpenSettings={onOpenSettings} action={open.action} />
      ) : null}
      {open?.kind === "attach" ? (
        <AttachSiteDialog open site={{ slug, displayName }} onCancel={onDismiss} onAttached={onCreated} onDoneClose={reloadEditor} onOpenSettings={onOpenSettings} />
      ) : null}
    </>
  );
}

/** The publish dialogs and the activity tray of a confirmed publish. */
function SiteEditorPublish({
  flow,
  slug,
  displayName,
  onClose,
  onChanged,
  onFlow,
  onDocumentChanged,
}: {
  flow: PublishFlow | null;
  slug: string;
  displayName: string;
  onClose: () => void;
  onChanged: ChangedHandler;
  onFlow: (next: PublishFlow) => void;
  onDocumentChanged: () => void;
}) {
  return (
    <>
      <PublishDialogs flow={flow} onClose={onClose} onChanged={onChanged} onFlow={onFlow} onImported={reloadEditor} onDocumentChanged={onDocumentChanged} />
      {/* A confirmed publish runs here while the editing goes on (plan 62 Phase 5); a build left by the dashboard too. */}
      <PublishTray nameOf={(other) => (other === slug ? displayName : null)} onChanged={onChanged} onFlow={onFlow} />
    </>
  );
}
