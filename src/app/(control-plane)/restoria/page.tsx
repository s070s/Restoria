/**
 * `/restoria` — «Οι ιστότοποί μου», the local sites workspace's dashboard (plan 34, DESIGN §2.1). Reached on the
 * loopback dev server (`npm run editor` → http://127.0.0.1:3200/restoria).
 *
 * The gate runs first, before anything is read: the root layout's check hides the page but would not stop it
 * running or its lists entering the RSC payload (Next 16 authentication guide), so every control-plane page
 * checks for itself (`control-plane-gate.test.ts`). The lists are read from disk on every request (a site whose
 * files did not change comes from `listSites`' memory) and handed to the client dashboard, which draws the first
 * cards and does the rest through `/restoria/api/*`.
 *
 * `?new=client&from=<id>` («Δημιουργία ιστότοπου» of «Πελάτες») opens «Νέος πελάτης…» filled from that record; a
 * record that is not there opens the empty form. `?new=file` (the moved-form notice of «Πελάτες») opens the same sheet with the
 * focus on its «Επιλογή αρχείου…».
 */
import { Suspense } from "react";
import { DashboardPlaceholder } from "./components/dashboard-placeholder";
import { SitesDashboard, type ClientStartRecord } from "./components/sites-dashboard";
import { TabTitle } from "./components/tab-title";
import { intakeStartFor, type IntakeStart } from "./intake/client-record";
import { listPipelineEntries } from "./intake/pipeline-store";
import { requireControlPlane } from "./lib/access-gate";
import { parseClientId, readClient } from "./lib/clients";
import { FILTER_PARAM, parseSiteFilter, parseSiteSort, SORT_PARAM } from "./lib/site-filter";
import { FROM_CLIENT_PARAM, newParamKind, NEW_PARAM, tabTitle, TRASHED_PARAM } from "./lib/dashboard-copy";
import { getControlPlaneDb } from "./lib/db";
import { applyStoredUiLanguage, UNREADABLE_SETTINGS } from "./lib/editor-settings";
import { BOARD_ROW_LIMIT, type BoardPage } from "./lib/onboarding-board";
import { readOnboardingBoardPage } from "./lib/onboarding-board-read";
import { readPublishOverview } from "./lib/publish-overview";
import { listSites, listTrash, prefetchSiteListing } from "./lib/sites";

export const dynamic = "force-dynamic";

/** The tab's title is in the editor's interface language (the gate first, like the page). */
export async function generateMetadata() {
  await requireControlPlane();
  // A store that cannot be read (locked) leaves the title in the default language and the page still opens, as in the layout.
  await applyStoredUiLanguage().catch(() => UNREADABLE_SETTINGS);
  return { title: tabTitle("dashboard"), robots: { index: false, follow: false } };
}

/** The workspace as this request finds it: both lists, the publishing facts (plan 35, from disk only), and the
 *  clock they were read at («πριν …» on both sides). */
async function readWorkspace() {
  // The first open after the editor starts reads the site files many at a time (a later open has them in memory).
  await prefetchSiteListing();
  const sites = listSites();
  return { sites, trash: listTrash(), overview: await readPublishOverview(sites), now: Date.now() };
}

/**
 * The «Πίνακας παράδοσης» rows to draw (UXF-26), read here so they arrive with the page, not after the paint. A board that
 * cannot be read is `null`: the dashboard then asks for it once it is drawn, as before.
 */
function readBoard(): BoardPage | null {
  try {
    return readOnboardingBoardPage(Date.now(), BOARD_ROW_LIMIT);
  } catch {
    return null;
  }
}

/** The intake record's address and specialty line (RS-ONBOARD-08) save typing the street again; a stored row that cannot be read adds nothing. */
function intakeStartOf(client: { name: string; email: string; phone: string; siteSlug: string }): IntakeStart {
  try {
    return intakeStartFor(client, listPipelineEntries(getControlPlaneDb()));
  } catch {
    return {};
  }
}

/** The «Πελάτες» record `?from=` names, with only what the client form takes; `null` when it is not a stored one. */
function clientStart(from: unknown): ClientStartRecord | null {
  if (typeof from !== "string") return null;
  try {
    const { id, name, specialtyId, city, email, phone, accounts, siteSlug } = readClient(parseClientId(from));
    const intake = intakeStartOf({ name, email, phone, siteSlug });
    return { id, name, specialtyId, city, email, phone, accounts, ...intake };
  } catch {
    return null;
  }
}

export default async function ControlPlaneHome({ searchParams }: PageProps<"/restoria">) {
  // The gate stays outside the boundary: a refused request is refused before anything streams.
  await requireControlPlane();
  return (
    <>
      <TabTitle screen="dashboard" />
      <Suspense fallback={<DashboardPlaceholder />}>
        <DashboardContent searchParams={searchParams} />
      </Suspense>
    </>
  );
}

/** The dashboard with what it reads from disk: the part the page waits for behind its placeholder rows. */
async function DashboardContent({ searchParams }: { searchParams: PageProps<"/restoria">["searchParams"] }) {
  const { sites, trash, overview, now } = await readWorkspace();
  const board = readBoard();
  const params = await searchParams;
  // The editor deleted its site and came here (`dashboardAfterTrash`): the dashboard says so, with «Επαναφορά».
  const trashed = params[TRASHED_PARAM];
  const justTrashed = typeof trashed === "string" ? (trash.find((entry) => entry.entry === trashed) ?? null) : null;
  const arrival = newParamKind(params[NEW_PARAM]);
  const startClientForm = arrival === "client" ? { from: clientStart(params[FROM_CLIENT_PARAM]) } : arrival === "file" ? { from: null, focusFileRow: true } : null;
  return (
    <SitesDashboard
      initialSites={sites}
      initialTrash={trash}
      initialOverview={overview}
      initialBoard={board}
      now={now}
      justTrashed={justTrashed}
      startClientForm={startClientForm}
      initialFilter={parseSiteFilter(params[FILTER_PARAM])}
      initialSort={parseSiteSort(params[SORT_PARAM])}
    />
  );
}
