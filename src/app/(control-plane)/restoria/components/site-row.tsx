"use client";

import { MenuButton, type MenuCommand } from "@/app/admin/menubar";
import { CopyValueButton } from "@/app/admin/ui-kit/copy-button";
import { StatusPill } from "@/app/admin/ui-kit/status-pill";
import { WorkingIcon } from "@/app/admin/ui-kit/spinner";
import { Ellipsis } from "lucide-react";
import { useId } from "react";
import { ui } from "@/lib/ui-text";
import { lastSavedLabel, SITE_CARD_ACTION_HINTS, SITE_CARD_ACTION_LABELS, siteCardActions, siteEditorPath, siteRowId, siteSubtitle, type SiteCardAction } from "../lib/dashboard-copy";
import {
  backupLabel,
  canPublish,
  CHECK_NOW_LABEL,
  namesPublishSettings,
  NO_BACKUP,
  publishActionProblem,
  DANGEROUS_PUBLISH_ACTIONS,
  NEEDS_SETTINGS_SHORT,
  publishButtonState,
  publishMenuGroups,
  publishMenuLabel,
  RETRY_BUILD_LABEL,
  rowChipWithoutBadge,
  SETTINGS_LABEL,
  testBadgeLabel,
  UNPUBLISHED_INFO,
  type PublishMenuAction,
  type SitePublishInfo,
} from "../lib/publish-copy";
import type { SiteSummary } from "../lib/sites";
import type { PublishBadge } from "../publish/types";
import { PublishBadgeChip } from "./publish-dialogs";
import { NEW_TAB_HINT } from "./new-tab-note";
import { TechnicianFold } from "./technician-fold";

/** The row menu's items that open a new tab instead of a dialog (`publishAct` in sites-dashboard.tsx). */
const NEW_TAB_ACTIONS: readonly PublishMenuAction[] = ["openSite", "openRepo"];

/**
 * One site of «Οι ιστότοποί μου» (plan 62 Phase 5, option B: a list, no cards): its name (a link into the editor)
 * with where it came from, its publish state with «Νέα κατασκευή» when its build failed, when it was last saved and backed up,
 * and the actions — «Άνοιγμα» (an outline button, like the others), «Δημοσίευση» / «Πρώτη δημοσίευση…», and the ⋯ menu with the rest.
 */
export function SiteRow({
  site,
  now,
  nameOf,
  onAction,
  info = UNPUBLISHED_INFO,
  badge,
  badgeChecked = false,
  onCheckNow,
  checkingNow = false,
  onRetryBuild,
  onPublishAction = () => {},
  publishOpening = false,
  onOpenSettings,
  settingsConfigured = true,
  showFolder = false,
}: {
  site: SiteSummary;
  now: number;
  nameOf: (slug: string) => string | null;
  onAction: (action: SiteCardAction, site: SiteSummary) => void;
  info?: SitePublishInfo;
  /** The badge to show: the last status check's, else the local guess (`null`: a site never published from here). */
  badge: PublishBadge | null;
  /** A status check read `badge` from Cloudflare; without it an «Online» is the last publish's word and says so (UXF-24). */
  badgeChecked?: boolean;
  /** «Έλεγχος τώρα» beside a guessed «Δημοσιευμένος»: reads the real state. */
  onCheckNow?: (site: SiteSummary) => void;
  /** That check is running. */
  checkingNow?: boolean;
  /** The last status found a build that failed or never started: «Νέα κατασκευή» beside the badge builds it again. */
  onRetryBuild?: (site: SiteSummary) => void;
  onPublishAction?: (action: PublishMenuAction | "publish", site: SiteSummary) => void;
  /** The publish button's dialog is being prepared: the button works (a spinner, its label and focus kept) and ignores clicks (RS-UI-E06-c). */
  publishOpening?: boolean;
  /** A message of the row names «Ρυθμίσεις δημοσίευσης…»: its button opens them (UX-022). */
  onOpenSettings?: () => void;
  /** The publish settings are saved: until then the publish button is off, with its reason beside it (UXF2-B12-F, B1-26). */
  settingsConfigured?: boolean;
  /** Another listed site has this name: the folder line tells them apart (B1-28); otherwise the folder is in the name link's tooltip. */
  showFolder?: boolean;
}) {
  const reasonId = useId();
  // «Άνοιγμα» is the row's button, so the menu does not repeat it; «Μεταφορά στον κάδο…» comes last, in the danger colour (UXF-28, UXF2-B8-B).
  const rowActions = siteCardActions(site).filter((action) => action !== "open");
  const toItem = (action: SiteCardAction): MenuCommand => ({
    id: action,
    label: SITE_CARD_ACTION_LABELS[action],
    hint: SITE_CARD_ACTION_HINTS[action],
    danger: action === "delete",
    onSelect: () => onAction(action, site),
  });
  const siteItems: MenuCommand[] = rowActions.filter((action) => action !== "delete").map(toItem);
  const deleteItems: MenuCommand[] = rowActions.filter((action) => action === "delete").map((action) => ({ ...toItem(action), separatorBefore: true }));
  // Daily items, rare ones, and the ones that change the live site (in the danger colour) are three parts, each set off by a separator (B1-07).
  const publishItems: MenuCommand[] = publishMenuGroups(site, info).flatMap((group) =>
    group.map((action, index) => ({
      id: action,
      label: publishMenuLabel(action),
      onSelect: () => onPublishAction(action, site),
      // An attached site's Cloudflare operations, while the key cannot reach its account (the row says why).
      disabled: publishActionProblem(action, info) !== null,
      // «Προβολή δημοσιευμένου ιστότοπου» / «Προβολή αποθετηρίου στο GitHub» open a new tab (`window.open`) and say so (UXF2-B7-C review).
      hint: publishActionProblem(action, info) ?? (NEW_TAB_ACTIONS.includes(action) ? NEW_TAB_HINT : undefined),
      danger: DANGEROUS_PUBLISH_ACTIONS.includes(action),
      separatorBefore: index === 0,
    })),
  );
  const publishButton = publishButtonState(site, info, settingsConfigured);
  const testLabel = testBadgeLabel(site, info);
  const subtitle = siteSubtitle(site, nameOf);
  const guessedOnline = badge === "online" && !badgeChecked;
  // No backup yet is counted in «Χρειάζονται προσοχή»; here the backup line shows only a backup that exists (UXF-24). The
  // row's chip also says a missing one, when the row has no publish badge (Owner E16, 2026-11-25).
  const backupLine = canPublish(site) ? backupLabel(info.lastBackupAt, now) : NO_BACKUP;
  return (
    <li className="cp-site-row" data-site={site.slug} id={siteRowId(site.slug)}>
      <SiteRowIdentity site={site} subtitle={subtitle} showFolder={showFolder} />
      <SiteRowStatus
        site={site}
        now={now}
        info={info}
        badge={badge}
        badgeChecked={badgeChecked}
        guessedOnline={guessedOnline}
        testLabel={testLabel}
        checkingNow={checkingNow}
        onCheckNow={onCheckNow}
        onRetryBuild={onRetryBuild}
        onOpenSettings={onOpenSettings}
      />
      <SiteRowSaved site={site} now={now} info={info} backupLine={backupLine} />
      <SiteRowActions
        site={site}
        publishButton={publishButton}
        publishOpening={publishOpening}
        reasonId={reasonId}
        onPublishAction={onPublishAction}
        menuItems={[...siteItems, ...publishItems, ...deleteItems]}
      />
    </li>
  );
}

/** The row's first cell: the site's name (a link into the editor), where it came from, its folder, and why it is broken. */
function SiteRowIdentity({ site, subtitle, showFolder }: { site: SiteSummary; subtitle: string | null; showFolder: boolean }) {
  return (
    <div className="cp-site-cell">
      <h2 className="cp-site-title">
        {site.broken ? (
          site.displayName
        ) : (
          // «Άνοιγμα» opens the same address and is the keyboard stop; the name stays a link for the mouse and for touch (B1-27).
          <a href={siteEditorPath(site.slug)} tabIndex={-1} title={ui("Όνομα φακέλου: {folder}", { folder: site.slug })}>
            {site.displayName}
          </a>
        )}
      </h2>
      {subtitle ? <p className="cp-muted">{ui(subtitle)}</p> : null}
      {/* A broken site has no name link to carry the folder, and its reason names a file inside it: the line stays (UXF2-B12-F review F3). */}
      {showFolder || site.broken ? (
        <p className="cp-muted cp-folder-line">
          {ui("Όνομα φακέλου:")} <span className="cp-folder-value">
            <code>{site.slug}</code>
            <CopyValueButton value={site.slug} name={ui("Όνομα φακέλου")} />
          </span>
        </p>
      ) : null}
      {site.readOnly ? <p className="cp-muted">{ui("Μόνο για ανάγνωση")}</p> : null}
      {site.broken ? <p className="cp-card-broken">{ui(site.broken)}</p> : null}
    </div>
  );
}

/** The row's second cell: the status chip, «Έλεγχος τώρα», «Νέα κατασκευή», the test label and the Cloudflare problem with its settings button. */
function SiteRowStatus({
  site,
  now,
  info,
  badge,
  badgeChecked,
  guessedOnline,
  testLabel,
  checkingNow,
  onCheckNow,
  onRetryBuild,
  onOpenSettings,
}: {
  site: SiteSummary;
  now: number;
  info: SitePublishInfo;
  badge: PublishBadge | null;
  badgeChecked: boolean;
  guessedOnline: boolean;
  testLabel: string | null;
  checkingNow: boolean;
  onCheckNow?: (site: SiteSummary) => unknown;
  onRetryBuild?: (site: SiteSummary) => unknown;
  onOpenSettings?: () => unknown;
}) {
  return (
    <div className="cp-site-cell">
      {/* The row's one status chip. */}
      {site.broken ? null : badge ? <PublishBadgeChip badge={badge} guess={badgeChecked ? undefined : { info, now }} checkable={onCheckNow !== undefined} dot /> : <StatusPill dot {...rowChipWithoutBadge(site, info)} />}
      {guessedOnline && onCheckNow ? (
        // aria-disabled, not disabled: a disabled button loses the keyboard focus the moment the check starts (UXF-24 review).
        <button
          type="button"
          className="cp-button cp-button-small"
          data-check-now=""
          aria-busy={checkingNow || undefined}
          aria-disabled={checkingNow || undefined}
          aria-label={ui("{action}: κατάσταση του «{name}»", { action: ui(CHECK_NOW_LABEL), name: site.displayName })}
          onClick={() => {
            if (!checkingNow) onCheckNow(site);
          }}
        >
          <WorkingIcon working={checkingNow} />
          {ui(CHECK_NOW_LABEL)}
        </button>
      ) : null}
      {onRetryBuild ? (
        <button
          type="button"
          className="cp-button cp-button-small"
          aria-label={ui("{action} για «{name}»", { action: ui(RETRY_BUILD_LABEL), name: site.displayName })}
          onClick={() => onRetryBuild(site)}
        >
          {ui(RETRY_BUILD_LABEL)}
        </button>
      ) : null}
      {testLabel ? <p className="cp-muted">{ui(testLabel)}</p> : null}
      {canPublish(site) && info.cloudflareProblem ? <p className="cp-muted">{ui(info.cloudflareProblem)}</p> : null}
      {canPublish(site) && onOpenSettings && namesPublishSettings([info.cloudflareProblem]) ? (
        <button type="button" className="cp-button cp-button-small" onClick={onOpenSettings}>
          {ui(SETTINGS_LABEL)}
        </button>
      ) : null}
    </div>
  );
}

/** The row's third cell: when the site was last saved and backed up, and a backup problem with its technician fold. */
function SiteRowSaved({ site, now, info, backupLine }: { site: SiteSummary; now: number; info: SitePublishInfo; backupLine: string }) {
  return (
    <div className="cp-site-cell">
      {site.broken || site.readOnly ? null : (
        // A date older than a month is written out by Intl, whose Node and browser builds may space it differently.
        <p className="cp-muted" suppressHydrationWarning>
          {ui(lastSavedLabel(site.updatedAt, now))}
        </p>
      )}
      {backupLine !== NO_BACKUP ? (
        <p className="cp-muted" suppressHydrationWarning>
          {ui(backupLine)}
        </p>
      ) : null}
      {/* «Δεν έχει ρυθμιστεί ακόμα» is said once, in «Χρειάζονται προσοχή»: the line above is its short form (UX-023). */}
      {canPublish(site) && info.backupProblem && !namesPublishSettings([info.backupProblem]) ? <p className="cp-card-warn">{ui(info.backupProblem)}</p> : null}
      {canPublish(site) && info.backupProblem && !namesPublishSettings([info.backupProblem]) ? <TechnicianFold command={info.backupTechnician} /> : null}
    </div>
  );
}

/** The row's actions: «Άνοιγμα», the publish button with its reason, and the ⋯ menu. */
function SiteRowActions({
  site,
  publishButton,
  publishOpening,
  reasonId,
  onPublishAction,
  menuItems,
}: {
  site: SiteSummary;
  publishButton: ReturnType<typeof publishButtonState>;
  publishOpening: boolean;
  reasonId: string;
  onPublishAction: (action: PublishMenuAction | "publish", site: SiteSummary) => unknown;
  menuItems: MenuCommand[];
}) {
  return (
    <div className="cp-site-actions">
      {site.broken ? null : (
        <a className="cp-button" href={siteEditorPath(site.slug)} aria-label={ui("Άνοιγμα του «{name}»", { name: site.displayName })} title={ui("Άνοιγμα στον επεξεργαστή")}>
          {ui("Άνοιγμα")}
        </a>
      )}
      {publishButton ? (
        <>
          <button
            type="button"
            className="cp-button"
            aria-label={ui("{action} του «{name}»", { action: ui(publishButton.label).replace("…", ""), name: site.displayName })}
            // Never off for missing settings: the click opens the explaining dialog; its reason is read with the button (B1-26, AUD-09-a-007).
            aria-busy={publishOpening || undefined}
            aria-disabled={publishOpening || undefined}
            aria-describedby={publishButton.reason ? reasonId : undefined}
            title={publishButton.reason ? ui(publishButton.reason) : undefined}
            onClick={() => {
              if (!publishOpening) onPublishAction("publish", site);
            }}
          >
            <WorkingIcon working={publishOpening} />
            {ui(publishButton.label)}
          </button>
          {publishButton.reason ? (
            <span id={reasonId} className="cp-muted">
              {ui(NEEDS_SETTINGS_SHORT)}
            </span>
          ) : null}
        </>
      ) : null}
      <MenuButton
        label={ui("Ενέργειες για τον ιστότοπο «{name}»", { name: site.displayName })}
        items={menuItems}
        className="admin-menu-trigger cp-row-menu"
        tooltip
      >
        <Ellipsis aria-hidden="true" size={18} />
      </MenuButton>
    </div>
  );
}
