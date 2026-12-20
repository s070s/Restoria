"use client";

import { useEffect, useId, useState } from "react";
import { ui } from "@/lib/ui-text";
import { NewTabNote } from "./new-tab-note";
import {
  CLOUDFLARE_HINT,
  CLOUDFLARE_LINK,
  CLOUDFLARE_TITLE,
  cloudflareFacts,
  cloudflareWorkerUrl,
  NO_LINKED_SITE,
  NOT_PUBLISHED_YET,
  READ_ONLY_SITE,
  ROLLBACK_HIDDEN_REASON,
  SITE_GONE,
} from "../lib/clients-copy";
import { canPublish, localBadge, namesPublishSettings, PUBLISH_MENU_LABELS, publishButtonState, SETTINGS_LABEL, UNPUBLISHED_INFO, type PublishOverview, type SitePublishInfo } from "../lib/publish-copy";
import type { PublishBadge } from "../publish/types";
import type { SiteChoice } from "./client-panel";
import { freshPublishInfo, publishOverviewRequest } from "./publish-api";
import { PublishBadgeChip, PublishDialogs, type PublishFlow } from "./publish-dialogs";

/**
 * «Cloudflare» of one client (plan 39 task 6): for his linked site, the account, the Worker, the address and the last
 * publish (from disk, `publish-overview`), its badge, and the dashboard's own dialogs — «Δημοσίευση» (or «Πρώτη
 * δημοσίευση…»), «Κατάσταση» (asks Cloudflare for the build) and «Επαναφορά» — plus «Cloudflare» to the Worker (a new tab).
 */
export function ClientCloudflare({ site, slug, overview }: { site: SiteChoice | null; slug: string; overview: PublishOverview }) {
  const id = useId();
  const [info, setInfo] = useState<SitePublishInfo>(() => overview.sites[slug] ?? UNPUBLISHED_INFO);
  // The panel opens after a click (a record is read first), so its clock is the browser's: the guess names its time like the dashboard's row (UXF-24).
  const [now] = useState(() => Date.now());
  const [liveBadge, setLiveBadge] = useState<PublishBadge | null>(null);
  const [flow, setFlow] = useState<PublishFlow | null>(null);

  // The page's facts may be older than a publish made since in another tab: read this site's once more.
  useEffect(() => {
    if (!slug) return;
    let current = true;
    void publishOverviewRequest(slug).then((result) => {
      if (current && result.ok) setInfo(result.value.sites[slug] ?? UNPUBLISHED_INFO);
    });
    return () => {
      current = false;
    };
  }, [slug]);

  if (!slug) return <section aria-labelledby={`${id}-heading`}><ClientCloudflareHeading id={id} /><p className="cp-muted">{ui(NO_LINKED_SITE)}</p></section>;
  if (!site) return <section aria-labelledby={`${id}-heading`}><ClientCloudflareHeading id={id} /><p className="cp-muted">{ui(SITE_GONE)}</p></section>;
  if (!canPublish(site)) return <section aria-labelledby={`${id}-heading`}><ClientCloudflareHeading id={id} /><p className="cp-muted">{ui(READ_ONLY_SITE)}</p></section>;

  const chosen = site;
  const target = { slug: chosen.slug, displayName: chosen.displayName };
  const badge = liveBadge ?? localBadge(site, info);
  // Off, with its reason and «Ρυθμίσεις δημοσίευσης…», until the publish settings are saved (as on the dashboard's row: UXF2-B12-F review F2).
  const publishButton = publishButtonState(site, info, overview.settings.configured);
  const publishReasonId = `${id}-publish-reason`;
  // Offline: the hidden-site line says why; otherwise the Cloudflare problem line below does.
  const rollbackReasonId = `${id}-rollback-reason`;
  const workerUrl = cloudflareWorkerUrl(info.accountId, info.workerName);
  // The dashboard's rule: an offline site, or an attached one the key cannot reach, has no rollback.
  const canRollBack = !info.offline && !info.cloudflareProblem;

  /** Open a flow on the newest facts: the editor in another tab may have published meanwhile. */
  async function open(kind: "publish" | "status" | "rollback") {
    const fresh = await freshPublishInfo(chosen.slug, info);
    setInfo(fresh);
    setFlow({ kind, site: target, info: fresh });
  }

  async function changed() {
    setLiveBadge(null);
    const result = await publishOverviewRequest(slug);
    if (result.ok) setInfo(result.value.sites[slug] ?? UNPUBLISHED_INFO);
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <ClientCloudflareHeading id={id} />
      <p className="cp-muted">{site.displayName}</p>
      {badge ? <PublishBadgeChip badge={badge} guess={liveBadge ? undefined : { info, now }} /> : null}
      {info.provisioned ? null : <p className="cp-muted">{ui(NOT_PUBLISHED_YET)}</p>}
      <ClientCloudflareFacts info={info} />
      <ClientCloudflareActions
        info={info}
        publishButton={publishButton}
        publishReasonId={publishReasonId}
        rollbackReasonId={rollbackReasonId}
        canRollBack={canRollBack}
        workerUrl={workerUrl}
        onOpen={(kind) => void open(kind)}
      />
      <ClientCloudflareNotes
        info={info}
        publishButton={publishButton}
        publishReasonId={publishReasonId}
        rollbackReasonId={rollbackReasonId}
        onSettings={() => setFlow({ kind: "settings" })}
      />
      <PublishDialogs
        flow={flow}
        onClose={() => setFlow(null)}
        onChanged={() => void changed()}
        onFlow={setFlow}
        onStatus={(_slug, status) => setLiveBadge(status.badge)}
      />
    </section>
  );
}

/** The heading and its hint: the same on every state of the panel (the section's label). */
function ClientCloudflareHeading({ id }: { id: string }) {
  return (
    <>
      <h4 id={`${id}-heading`}>{ui(CLOUDFLARE_TITLE)}</h4>
      <p className="cp-clients-hint">{ui(CLOUDFLARE_HINT)}</p>
    </>
  );
}

/** The account, Worker, address and last publish of the linked site. */
function ClientCloudflareFacts({ info }: { info: SitePublishInfo }) {
  return (
    <dl className="cp-clients-facts">
      {cloudflareFacts(info).map((fact) => (
        <div key={fact.label} className="cp-clients-fact">
          <dt>{ui(fact.label)}</dt>
          <dd>
            {fact.href ? (
              <a href={fact.href} target="_blank" rel="noreferrer">
                {ui(fact.value)}
                <NewTabNote />
              </a>
            ) : (
              ui(fact.value)
            )}
          </dd>
        </div>
      ))}
    </dl>
  );
}

type PublishButton = ReturnType<typeof publishButtonState>;

/** «Δημοσίευση», «Κατάσταση», «Επαναφορά» and the link to the Worker. */
function ClientCloudflareActions({
  info,
  publishButton,
  publishReasonId,
  rollbackReasonId,
  canRollBack,
  workerUrl,
  onOpen,
}: {
  info: SitePublishInfo;
  publishButton: PublishButton;
  publishReasonId: string;
  rollbackReasonId: string;
  canRollBack: boolean;
  workerUrl: ReturnType<typeof cloudflareWorkerUrl>;
  onOpen: (kind: "publish" | "status" | "rollback") => void;
}) {
  return (
    <div className="cp-dash-actions">
      {publishButton ? (
        <button
          type="button"
          className="cp-button"
          aria-describedby={publishButton.reason ? publishReasonId : undefined}
          onClick={() => onOpen("publish")}
        >
          {ui(publishButton.label)}
        </button>
      ) : null}
      {info.provisioned ? (
        <>
          <button type="button" className="cp-button" onClick={() => onOpen("status")}>
            {ui(PUBLISH_MENU_LABELS.status)}
          </button>
          <button
            type="button"
            className="cp-button cp-button-danger"
            aria-disabled={!canRollBack || undefined}
            aria-describedby={canRollBack ? undefined : rollbackReasonId}
            onClick={() => canRollBack && onOpen("rollback")}
          >
            {ui(PUBLISH_MENU_LABELS.rollback)}
          </button>
        </>
      ) : null}
      {workerUrl ? (
        <a className="cp-button" href={workerUrl} target="_blank" rel="noreferrer">
          {ui(CLOUDFLARE_LINK)}
          <NewTabNote />
        </a>
      ) : null}
    </div>
  );
}

/** The lines that say why a button is off or what Cloudflare refused, and «Ρυθμίσεις δημοσίευσης…». */
function ClientCloudflareNotes({
  info,
  publishButton,
  publishReasonId,
  rollbackReasonId,
  onSettings,
}: {
  info: SitePublishInfo;
  publishButton: PublishButton;
  publishReasonId: string;
  rollbackReasonId: string;
  onSettings: () => void;
}) {
  return (
    <>
      {publishButton?.reason ? (
        <p id={publishReasonId} className="cp-muted">
          {ui(publishButton.reason)}
        </p>
      ) : null}
      {info.provisioned && info.offline ? (
        <p id={rollbackReasonId} className="cp-muted">
          {ui(ROLLBACK_HIDDEN_REASON, { name: ui(PUBLISH_MENU_LABELS.online) })}
        </p>
      ) : null}
      {info.cloudflareProblem ? (
        <p id={info.offline ? undefined : rollbackReasonId} className="cp-muted">
          {ui(info.cloudflareProblem)}
        </p>
      ) : null}
      {publishButton?.reason || namesPublishSettings([info.cloudflareProblem]) ? (
        <button type="button" className="cp-button cp-button-small" onClick={() => onSettings()}>
          {ui(SETTINGS_LABEL)}
        </button>
      ) : null}
    </>
  );
}
