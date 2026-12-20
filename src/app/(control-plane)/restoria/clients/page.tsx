/**
 * `/restoria/clients` — «Πελάτες» (plan 39 task 6): the Owner's prospects and clients, linked from the dashboard's
 * header. The gate runs first, before anything is read (`control-plane-gate.test.ts`); then the list, the sites
 * (for the «Ιστότοπος» dropdown) and their publishing facts (from disk only) go to the client screen.
 */
import { ClientsScreen } from "../components/clients-screen";
import { TabTitle } from "../components/tab-title";
import { requireControlPlane } from "../lib/access-gate";
import { clientsNoticeCode, DATABASE_UNREADABLE_NOTICE, startedEmptyNotice } from "../lib/clients-copy";
import { tabTitle } from "../lib/dashboard-copy";
import { getControlPlaneDb, startedEmptyAt } from "../lib/db";
import { isDatabaseError } from "../lib/database-errors";
import { applyStoredUiLanguage, UNREADABLE_SETTINGS } from "../lib/editor-settings";
import { listClients, parseClientId, prefetchClientSites } from "../lib/clients";
import { moveAllHandoffAccountsToRecords } from "../lib/handoff-accounts";
import { readPublishOverview } from "../lib/publish-overview";
import { listSites, prefetchSiteListing } from "../lib/sites";

export const dynamic = "force-dynamic";

/** The tab's title is in the editor's interface language (the gate first, like the page). */
export async function generateMetadata() {
  await requireControlPlane();
  // A store that cannot be read (locked) leaves the title in the default language and the page still opens, as in the layout.
  await applyStoredUiLanguage().catch(() => UNREADABLE_SETTINGS);
  return { title: tabTitle("clients"), robots: { index: false, follow: false } };
}

/** `?client=<id>`: the client the page opens on (the guide's «Λογαριασμοί» step links to it), else none. */
function clientToOpen(value: unknown): number | null {
  try {
    return typeof value === "string" ? parseClientId(value) : null;
  } catch {
    return null;
  }
}

export default async function ClientsPage({ searchParams }: PageProps<"/restoria/clients">) {
  await requireControlPlane();
  const { client, notice } = await searchParams;
  // A client database that cannot be read (damaged, locked) leaves the page open with an empty list and the notice, and
  // the sites from disk; any other error is not the database's and goes on up (AUD-17-d-002).
  let initialClients: ReturnType<typeof listClients> = [];
  let databaseNotice: string | null = null;
  try {
    // The first open after the editor starts reads the site files many at a time (a later open has them in memory). The
    // clients' site facts come first: from the database they tell the listing which documents it need not open.
    await prefetchClientSites();
    await prefetchSiteListing();
    // Older sites keep their «Λογαριασμοί» in site.json: they move into the records before the list is read.
    const movedAccounts = moveAllHandoffAccountsToRecords();
    // A record the move made has no facts read yet.
    if (movedAccounts > 0) await prefetchClientSites();
    initialClients = listClients();
    // A file that was there but empty (a lost `-wal`, a 0-byte file) starts an empty list: said only while the list is empty.
    const emptyAt = initialClients.length === 0 ? startedEmptyAt(getControlPlaneDb()) : null;
    if (emptyAt) databaseNotice = startedEmptyNotice(emptyAt);
  } catch (err) {
    if (!isDatabaseError(err)) throw err;
    console.error("[restoria/clients]", err);
    databaseNotice = DATABASE_UNREADABLE_NOTICE;
    await prefetchSiteListing();
  }
  const sites = listSites();
  const choices = sites.map((site) => ({ slug: site.slug, displayName: site.displayName, revision: site.revision, readOnly: site.readOnly, broken: site.broken }));
  return (
    <>
      <TabTitle screen="clients" />
      <ClientsScreen initialClients={initialClients} sites={choices} initialOverview={await readPublishOverview(sites)} openClientId={clientToOpen(client)} noticeCode={databaseNotice ?? clientsNoticeCode(notice)} />
    </>
  );
}
