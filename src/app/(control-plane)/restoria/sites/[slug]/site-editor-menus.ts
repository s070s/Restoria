import type { EditorApi, SiteMenuItem, SpamCheckOptions } from "@/app/admin/host";
import type { PublishFlow } from "../../components/publish-dialogs";
import { backUpSiteNowRequest } from "../../components/site-api";
import { SPAM_CHECK_FIRST_PUBLISH_BUSY, SPAM_CHECK_TITLE } from "../../lib/brevo-key-copy";
import { CLIENT_RECORD_LABEL, clientRecordPath } from "../../lib/clients-copy";
import { MISSING_LABEL, type MissingEditor } from "../../lib/missing-copy";
import { backupNowAction, type MessageAction } from "../../lib/message-action";
import {
  BACKUP_STATUS_LABEL,
  BACKUP_STATUS_MENU_LABEL,
  backupStatusMessage,
  editorPublishItems,
  FIRST_PUBLISH_LABEL,
  PUBLISH_ITEM_REASONS,
  PUBLISH_MENU_LABELS,
  TEST_PUBLISH_COMMAND_LABEL,
  type SitePublishInfo,
} from "../../lib/publish-copy";
import { spamCheckOpening } from "../../lib/spam-check-opening";
import type { OpenDialog } from "./site-editor";

/** What the menu builders of `SiteEditor` read and call: the page's state and its setters, passed in because the builders are plain functions. */
export interface SiteMenuContext {
  slug: string;
  displayName: string;
  info: SitePublishInfo;
  readOnly: boolean;
  clientId: number | null;
  refreshInfo: () => Promise<SitePublishInfo | null>;
  /** Whether the publishing settings are filled in; an unread state counts as filled in. */
  readSettingsConfigured: () => Promise<boolean>;
  startPublish: (api: EditorApi, test: boolean, missingEditor: MissingEditor) => Promise<void>;
  missingEditorFor: (api: EditorApi) => MissingEditor;
  saveFirst: (api: EditorApi) => Promise<boolean>;
  setFlow: (flow: PublishFlow | null) => void;
  setOpen: (dialog: OpenDialog | null) => void;
}

/** The clock, read from an event handler only (React's purity check refuses `Date.now()` in code the render can reach). */
function readClock(): number {
  return Date.now();
}

/** The publish items of the ▾ menu («Δημοσίευση», its dialogs) and «Δοκιμαστική δημοσίευση…», in the menu's order. */
export function publishMenuItems(context: SiteMenuContext): SiteMenuItem[] {
  const { slug, displayName, info, readOnly, refreshInfo, startPublish, missingEditorFor, setFlow } = context;
  const publishItems = editorPublishItems(readOnly, info).map(
    (item): SiteMenuItem => ({
      label: item.label,
      phoneLabel: item.phoneLabel,
      disabled: item.disabled,
      hint: item.hint,
      // The editor frame holds it back while a problem blocks publishing (colours, rating, redirects: THEME-14).
      publishes: item.action === "publish",
      async onSelect(api) {
        // What goes out is what is on disk: a publish saves first and does not start when that save fails.
        if (item.action === "publish") return startPublish(api, false, missingEditorFor(api));
        // Read again: the dashboard (another tab) may have published meanwhile, e.g. a test publish.
        const fresh = (await refreshInfo()) ?? info;
        setFlow({ kind: item.action, site: { slug, displayName }, info: fresh, missingEditor: missingEditorFor(api) });
      },
    }),
  );
  // «Δοκιμαστική δημοσίευση…» in the ▾ menu: the publish plan with its box ticked, so the Owner can practise on a site made
  // from the example (RS-NO-PRACTICE). Off while the folder is read-only or the site is hidden, as «Δημοσίευση» is, and
  // held back by the document's problems as it is (`heldWhileBlocked`, review R1).
  const testPublishReason = readOnly ? PUBLISH_ITEM_REASONS.readOnly : info.offline ? PUBLISH_ITEM_REASONS.hidden : null;
  const testPublishItem: SiteMenuItem = {
    label: TEST_PUBLISH_COMMAND_LABEL,
    heldWhileBlocked: true,
    disabled: testPublishReason !== null,
    ...(testPublishReason === null ? {} : { hint: testPublishReason }),
    onSelect: (api) => startPublish(api, true, missingEditorFor(api)),
  };
  return [...publishItems, testPublishItem];
}

/**
 * «Τι λείπει πριν τη δημοσίευση» (its menu item and `open`, also the badge's click), «Οδηγός παράδοσης…» and «Καρτέλα πελάτη»
 * (`siteActions`) and the spam-check dialog (`spamCheck`). `leaveThrough` leaves the editor to a URL after saving.
 */
export function siteMenuActions(
  context: SiteMenuContext,
  leaveThrough: (api: EditorApi, url: string) => Promise<void>,
): {
  missingItem: SiteMenuItem;
  openMissing: (api: EditorApi) => Promise<void>;
  siteActions: SiteMenuItem[];
  openSpamCheck: (api: EditorApi, options: SpamCheckOptions) => Promise<void>;
} {
  const { slug, displayName, info, readOnly, clientId, refreshInfo, startPublish, missingEditorFor, saveFirst, setFlow, setOpen } = context;
  // «Τι λείπει πριν τη δημοσίευση»: in the publish menu and Ctrl K, and as the badge's click. It reads the saved file,
  // so a draft not yet saved is saved first.
  const openMissing = async (api: EditorApi) => {
    await saveFirst(api);
    const fresh = (await refreshInfo()) ?? info;
    setFlow({ kind: "missing", site: { slug, displayName }, info: fresh, missingEditor: missingEditorFor(api) });
  };
  const missingItem: SiteMenuItem = { label: MISSING_LABEL, disabled: readOnly, onSelect: openMissing };
  // «Οδηγός παράδοσης…» (the dashboard row's own action; a linked read-only folder is never handed over from here) and
  // «Καρτέλα πελάτη», in «Περισσότερα» and Ctrl K (UX-038). The guide reads the saved file, so a draft is saved first.
  const siteActions: SiteMenuItem[] = [];
  if (!readOnly) {
    siteActions.push({
      label: PUBLISH_MENU_LABELS.handover,
      handover: true,
      async onSelect(api) {
        await saveFirst(api);
        const fresh = (await refreshInfo()) ?? info;
        setFlow({ kind: "handover", site: { slug, displayName }, info: fresh, missingEditor: missingEditorFor(api) });
      },
    });
  }
  /**
   * «Ρύθμιση ελέγχου κατά των spam…» on the Φόρμες tab: the «Κλειδί Brevo…» dialog, saved first like the other flows
   * (UXF2-B4-D). Its save writes the site key into the document, so closing it loads the editor again (`documentChanged`).
   * A site never published is told to publish first (`spamCheckOpening`).
   */
  async function openSpamCheck(api: EditorApi, options: SpamCheckOptions): Promise<void> {
    await saveFirst(api);
    const fresh = (await refreshInfo()) ?? info;
    const opening = spamCheckOpening(fresh, options);
    if (opening.kind === "notReady") {
      // «Πρώτη δημοσίευση…» is step 1: the button closes this message and starts the editor's own publish.
      const firstPublish: MessageAction = {
        label: FIRST_PUBLISH_LABEL,
        busyLabel: SPAM_CHECK_FIRST_PUBLISH_BUSY,
        async onSelect() {
          setOpen(null);
          await startPublish(api, false, missingEditorFor(api));
          return { ok: true, message: "" };
        },
      };
      setOpen({ kind: "message", title: SPAM_CHECK_TITLE, message: opening.message, action: firstPublish });
      return;
    }
    setFlow({ kind: "brevoKey", site: { slug, displayName }, info: fresh, turnstileFirst: opening.turnstileFirst });
  }
  if (clientId !== null) {
    siteActions.push({
      label: CLIENT_RECORD_LABEL,
      onSelect: (api) => leaveThrough(api, clientRecordPath(clientId)),
    });
  }
  return { missingItem, openMissing, siteActions, openSpamCheck };
}

/** «Αντίγραφο ασφαλείας (GitHub)»: when the last backup reached GitHub, with «Αντίγραφο ασφαλείας τώρα» to send one now (R-148). */
export function backupMenuItem(context: SiteMenuContext): SiteMenuItem {
  const { slug, info, readOnly, refreshInfo, readSettingsConfigured, setOpen } = context;
  async function showBackupStatus(): Promise<void> {
    const fresh = (await refreshInfo()) ?? info;
    const settingsConfigured = await readSettingsConfigured();
    setOpen({
      kind: "message",
      title: BACKUP_STATUS_LABEL,
      message: backupStatusMessage(fresh, readClock(), settingsConfigured),
      action: backupAction,
    });
  }
  /** The dialog stays open: a refusal is said once, in the dialog's live line (the action stays, to try again), a success refreshes the sentence. */
  const backupAction: MessageAction = backupNowAction(() => backUpSiteNowRequest(slug), showBackupStatus);
  return {
    label: BACKUP_STATUS_MENU_LABEL,
    disabled: readOnly,
    onSelect: showBackupStatus,
  };
}
