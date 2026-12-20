/**
 * Where the editor loads and saves (plan 34, DESIGN §3.1): a site of the local workspace, opened from the control
 * plane (`/restoria`) and served by Route Handlers under `/restoria/sites/<slug>/…`. (A client site's own `/admin`
 * editor was removed in plan 62: client sites ship no editor.)
 *
 * A plain module (no `"use client"`): the host is serializable data a server page builds and hands to the
 * client `AdminApp`, and `hostUrls` is pure so a node test can pin it. It imports nothing heavy, so the loader can
 * use it without pulling the editor into its first load.
 */

import { ui } from "@/lib/ui-text";
import type { MediaLibraryEntry } from "@/lib/media-library";
import type { PublishSource } from "@/lib/service-form";
import type { Part } from "@/lib/parts/schema";
import type { Content } from "@/lib/schema";
import type { DraftResponse } from "./types";
import { isRecord } from "@/lib/is-record";

/** The one editor host left: a site of the local workspace. */
type HostMode = "local";

/** Serializable: built by a server page and passed to a client component. */
export interface EditorHost {
  mode: HostMode;
  /** `"/restoria/sites/<slug>"`. */
  base: string;
  /** Linked sites: rendered faithfully, never written. */
  readOnly: boolean;
  /** The local site's display name for the status area. */
  siteName: string | null;
}

/** The live-preview route (`src/app/(control-plane)/admin/preview`, loopback only). */
export const PREVIEW_SRC = "/admin/preview";

export interface HostUrls {
  /** GET load; PUT save. */
  draft: string;
  /** `<base>/api/history`. */
  history: string;
  /** `<base>/api/media` (straight to disk). */
  mediaUpload: string;
  /** `<base>/media/`: `content/media/x` resolves to `mediaBase + "x"` in the preview. */
  mediaBase: string;
  /** `<base>/public/`: a site-root path `/images/…` resolves to `publicBase + "images/…"` in the preview. */
  publicBase: string;
  /** `<base>/api/rating-scan` («Ανάγνωση αριθμών»). */
  ratingScan: string;
  /** `<base>/api/translate` («Αυτόματη μετάφραση», p27-04). */
  translate: string;
}

/** The only place URLs are derived. */
export function hostUrls(host: EditorHost): HostUrls {
  const base = host.base;
  return {
    draft: `${base}/api/draft`,
    history: `${base}/api/history`,
    mediaUpload: `${base}/api/media`,
    mediaBase: `${base}/media/`,
    publicBase: `${base}/public/`,
    ratingScan: `${base}/api/rating-scan`,
    translate: `${base}/api/translate`,
  };
}

/** What the File menu needs from AdminApp before it leaves or copies the site. */
export interface EditorApi {
  /** Saves if dirty; `true` = nothing is left unsaved. */
  flush(): Promise<boolean>;
  /**
   * A publish is about to start, right after `flush` said `true`: the editor records the saved document, which is
   * what the publish sends. A finished publish then freezes the services' addresses of that copy, not of a later one.
   */
  markPublishStart(): void;
  /** The operator chose to leave and was asked (or nothing is unsaved): the browser's own «Leave site» box stays quiet. */
  allowLeave(): void;
  /**
   * A version from the history is only being looked at, and the Owner's own work behind it was saved before the
   * preview: leaving just ends the preview and loses nothing (UXF-17 review M1).
   */
  isPreviewingSaved(): boolean;
  /** The document as the editor holds it now, saved or not (a bulk change builds its next document from it). */
  document(): unknown;
  /**
   * Replaces the whole document as ONE undoable step: Ctrl+Z and «Αναίρεση» bring the old one back in one go (UXF-12:
   * emptying the example's leftovers). The caller hands over a new document and keeps the old one unchanged.
   */
  replaceDocument(next: unknown): void;
  /** «Αναίρεση» as the task bar's button does it. */
  undo(): void;
  /** Opens the field at `path` in the editor, as a «Μετάβαση» link does, without a page load. */
  openField(path: readonly (string | number)[]): void;
  /**
   * Why a publish may not start now: the document's problem that holds the publish items back (THEME-14, as one
   * sentence), or `null`. A publish the host starts outside those items (the list's «Δοκιμαστική δημοσίευση…») asks it.
   */
  publishHold(): string | null;
}

/** What the Φόρμες tab knows when its «Ρύθμιση ελέγχου κατά των spam…» is pressed (`SiteCommands.spamCheck`). */
export interface SpamCheckOptions {
  /** The site shows a newsletter form: its Brevo key's save sets up the check too, so the key box keeps the focus. */
  readonly newsletterShown: boolean;
}

/** Client callbacks, supplied only by the control-plane wrapper; absent ⇒ those File items are hidden. */
export interface SiteCommands {
  /** The site's list name as last read: a save can make it follow the site's name (RS-UX-FIX-02), and the heading shows it. */
  siteName?: string;
  newSite(api: EditorApi): void;
  openSite(api: EditorApi): void;
  duplicateSite(api: EditorApi): void;
  /** Resolves to the new display name (the same one when it was left unchanged), or `null` when cancelled. */
  renameSite(): Promise<string | null>;
  deleteSite(api: EditorApi): void;
  close(api: EditorApi): void;
  /**
   * The File menu's publishing items (plan 35 WP7: Δημοσίευση · Κατάσταση δημοσίευσης · Επαναφορά έκδοσης… ·
   * Απόκρυψη από το κοινό…), labelled and enabled by the control plane, which owns their words; absent = none.
   */
  publishing?: readonly SiteMenuItem[];
  /**
   * The control plane's own actions for this site that the dashboard and «Πελάτες» also have («Οδηγός παράδοσης…»,
   * «Καρτέλα πελάτη», RS-UX-FIX-08, UX-038): listed in «Περισσότερα» and in Ctrl K, in this order. Absent = none.
   */
  siteActions?: readonly SiteMenuItem[];
  /**
   * «Τι λείπει πριν τη δημοσίευση» (RS-UX-FIX-04): the count beside the task bar's publish button, which opens the list.
   * Its menu and Ctrl K entry is one of `publishing`. Absent = no badge.
   */
  missing?: MissingCommands;
  /**
   * The editor asks to hear of every finished publish (REGRESSION2-03): `listener` runs after each one, and the
   * returned function stops it. The editor then treats the saved services' addresses as live. `source` says whether
   * this editor's own publish flow finished it or it was learned from elsewhere. Absent = never told.
   */
  onPublished?(listener: (source: PublishSource) => void): () => void;
  /**
   * A linked read-only site: «Επεξεργασία εδώ…» (plan 36), offered in the read-only notice;
   * absent = not offered. `label` is the control plane's own wording.
   */
  attach?: { label: string; run(api: EditorApi): void };
  /**
   * «Αποθήκευση ως νέος ιστότοπος…» (audit 37, A-6): a tab whose site was saved elsewhere first (`stale`) keeps its work
   * by copying the site and writing `doc` — this tab's document, as a save sends it — into the copy. Absent = not
   * offered.
   */
  saveAsCopy?(doc: unknown, api: EditorApi): void;
  /**
   * Opens this site's spam-check set-up («Κλειδί Brevo…» → «Μόνο έλεγχος Turnstile») for the Φόρμες tab's warning
   * button (UXF2-B4-D). Absent = no button, and the tab says the menu path in words instead.
   */
  spamCheck?(api: EditorApi, options: SpamCheckOptions): void;
  /**
   * The Owner's component library (plan 42 phase 4, D9 a: the Owner and colleagues only): «Στοιχεία» of the
   * picker, «Στη βιβλιοθήκη» and «Ενημέρωση». Absent = none of them.
   */
  library?: LibraryCommands;
}

/** The task bar's badge of «Τι λείπει πριν τη δημοσίευση»: what a real publish would still stop at, as a number. */
interface MissingCommands {
  /** How many rows stop a publish now; `null` until it is known. The badge shows only a count above zero. */
  count: number | null;
  /** The badge's accessible name, with the count, in the control plane's words. */
  badgeLabel: string;
  /** The site's own key (its slug): the first-open line's dismissal is remembered per site (V3-7). Absent = the line is not offered. */
  siteKey?: string;
  /** What stops a publish still includes the example's texts or pictures: the first-open line speaks of the sample (V3-7). */
  sampleLeft?: boolean;
  /** Reads the count again: the editor calls it once its draft is saved (the checks read the saved file). */
  refresh(): void;
  open(api: EditorApi): void;
}

/** The revision of the site a library request is based on: a site saved meanwhile is refused (`stale`). */
export interface SiteRevision {
  siteId: string;
  revision: number;
}

/** A library request's answer: its value, or the Greek sentence of the refusal, with the route's details. */
export type LibraryAnswer<T> = { ok: true; value: T } | { ok: false; message: string; code: string | null; details: Record<string, unknown> | null };

/** One library version's summary line. */
interface LibraryVersionLine {
  version: number;
  note: string;
  savedAt: string;
}

/** One component of the library, as `GET /restoria/api/library` lists it. */
export interface LibraryListEntry {
  id: string;
  name: string;
  category: string;
  latest: number;
  versions: LibraryVersionLine[];
}

/** One library version with its tree, for the cards' pictures and the side-by-side view. */
export interface LibraryEntry {
  id: string;
  version: number;
  name: string;
  category: string;
  root: Part;
}

/** An instance change a library update would drop: its part is gone, or no longer takes that field. */
export interface DroppedChange {
  partId: string;
  field: string | null;
}

/** «Ενημέρωση» of one site component: what the newer library version changes, before anything is applied. */
export interface ComponentUpdate {
  blockId: string;
  libraryId: string;
  name: string;
  fromVersion: number;
  toVersion: number;
  added: string[];
  removed: string[];
  changed: string[];
  changedHere: boolean;
  dropped: DroppedChange[];
  notes: LibraryVersionLine[];
}

/** One look the Owner saved from the Στυλ tab (`kind: "style-combo"` of the library, UXF-06): a name and a whole theme. */
export interface SavedLook {
  name: string;
  theme: Content["theme"];
}

/** The saved looks of the library (`/restoria/api/library?kind=style-combo`): shared by every site of this computer. */
export interface LookCommands {
  list(): Promise<LibraryAnswer<SavedLook[]>>;
  /** Keeps the look; one of the same name is replaced. */
  save(look: SavedLook): Promise<LibraryAnswer<SavedLook>>;
}

/** The library's requests (`/restoria/api/library/**`, `/restoria/api/sites/<slug>/components`), for this site. */
export interface LibraryCommands {
  /** The Owner's saved looks; absent = they stay in this browser (the old way). */
  looks?: LookCommands;
  list(): Promise<LibraryAnswer<LibraryListEntry[]>>;
  entry(id: string, version?: number): Promise<LibraryAnswer<LibraryEntry>>;
  /** «Στη βιβλιοθήκη»: the site component becomes the library's next version; the route saves the site. */
  publish(input: { blockId: string; note: string; ifMatch: SiteRevision }): Promise<LibraryAnswer<{ id: string; version: number; revision: number }>>;
  /** A copy of the library's newest version into the site's blocks; the route saves the site. */
  insert(input: { id: string; ifMatch: SiteRevision }): Promise<LibraryAnswer<{ blockId: string; revision: number; media?: MediaLibraryEntry[] }>>;
  /** The site's components whose library version is newer. */
  updates(): Promise<LibraryAnswer<ComponentUpdate[]>>;
  /** «Ενημέρωση»: 409 `confirm_drop` until `confirmDrop`; the route saves the site. */
  update(input: { blockId: string; confirmDrop: boolean; ifMatch: SiteRevision }): Promise<LibraryAnswer<{ revision: number; version: number; media?: MediaLibraryEntry[] }>>;
}

/** One File-menu item the host adds. */
export interface SiteMenuItem {
  label: string;
  /**
   * Shorter words for the task bar's publish button on a phone (under 768 px), where the full label pushed it onto a
   * third row: «Δημοσίευση…» for «Πρώτη δημοσίευση…». `label` stays the button's name and its tooltip.
   */
  phoneLabel?: string;
  /** Shown but not runnable (`aria-disabled`), e.g. on a linked, read-only folder. */
  disabled?: boolean;
  /** Why the item is off: its second line in the menu, read as its description (UXF-22). */
  hint?: string;
  /**
   * The item publishes the site («Δημοσίευση», «Πρώτη δημοσίευση…»). The frame holds it back while the document has
   * a problem that blocks publishing — colours that are hard to read, a rating that is not complete, a redirect over a
   * live page (`siteItemDisabled`, THEME-14).
   */
  publishes?: boolean;
  /**
   * The item publishes too but is not the bar's button («Δοκιμαστική δημοσίευση…», UXF2-B5-A review R1): held back by
   * the same problems as `publishes`, while it stays in the button's ▾ menu.
   */
  heldWhileBlocked?: boolean;
  /** The item opens the handover guide («Οδηγός παράδοσης…»): the editor's help links its last step to it. */
  handover?: boolean;
  onSelect(api: EditorApi): void;
}

/** Whether a host's File-menu item cannot run now: it is off by itself, or it publishes while `publishBlocked`. */
export function siteItemDisabled(item: Pick<SiteMenuItem, "disabled" | "publishes" | "heldWhileBlocked">, publishBlocked: boolean): boolean {
  const publishing = item.publishes === true || item.heldWhileBlocked === true;
  return item.disabled === true || (publishing && publishBlocked);
}

/** The item's second line: its own reason, else the problem that holds publishing back while it holds this item. */
export function siteItemHint(item: Pick<SiteMenuItem, "disabled" | "publishes" | "heldWhileBlocked" | "hint">, publishBlocked: boolean, publishBlockedReason: string | null | undefined): string | undefined {
  if (item.hint !== undefined) return item.hint;
  const heldByProblem = item.disabled !== true && siteItemDisabled(item, publishBlocked);
  return heldByProblem && publishBlockedReason ? publishBlockedReason : undefined;
}

/** What a rename says, from the dashboard and from the editor's File menu alike (`renameSite`). */
export function renamedNotice(name: string): string {
  return ui("Το όνομα του ιστότοπου άλλαξε σε «{name}».", { name });
}

/**
 * Why the draft did not load (DESIGN §3.1). The editor never falls back to build-time content: a failed
 * load shows one of these, in full Greek sentences.
 */
export type LoadFailureKind = "not-found" | "denied" | "unavailable" | "server" | "invalid" | "unsupported" | "timeout";

/**
 * Why a site of a vertical this engine does not support (`SUPPORTED_VERTICALS`) does not open: the load
 * screen's sentence (`unsupported`) and the control plane's `unsupported_site` message, one wording.
 */
export const UNSUPPORTED_SITE_SENTENCE =
  "Ο επεξεργαστής δεν υποστηρίζει αυτό το είδος ιστότοπου· μπορείτε να τον μεταφέρετε στον κάδο.";

export interface LoadFailure {
  kind: LoadFailureKind;
  /** `invalid` only: the server's description of the field that does not parse. */
  field?: string;
}

/**
 * Classifies a finished `GET <draft>` whose body was not a usable `DraftResponse`. `status` is `null` when
 * `fetch` itself rejected (no answer). `json` is the parsed body, or `null` when it was not JSON.
 */
export function classifyLoadFailure(status: number | null, json: unknown): LoadFailure {
  if (status === null) return { kind: "unavailable" };
  // The editor answered, with an error: not the same as a closed editor (UXF-18).
  if (status >= 500) return { kind: "server" };
  if (status === 401 || status === 403) return { kind: "denied" };
  if (status === 404 || json === null) return { kind: "not-found" };
  if (status === 400 && isRecord(json) && json.error === "invalid_content") {
    return { kind: "invalid", field: typeof json.message === "string" && json.message ? json.message : undefined };
  }
  if (status === 400 && isRecord(json) && json.error === "unsupported_site") return { kind: "unsupported" };
  // Any other refusal still came from the editor: it answered, so it is not «δεν απαντά» (V3-11 review).
  return { kind: "server" };
}

/** Whether the failure screen offers «Δοκιμή ξανά» (a transient failure; the others need another action). */
export function loadFailureRetryable(failure: LoadFailure): boolean {
  return failure.kind === "unavailable" || failure.kind === "server" || failure.kind === "timeout";
}

/** The port of the operator's editor (`scripts/editor.mjs`); a test or audit editor serves on another one. */
const EDITOR_PORT = "3200";
const DASHBOARD_PATH = "/restoria";

/** The local editor's dashboard on the port the page was served on (`npm run editor`, loopback only); no port gives the operator's 3200. */
export function localDashboardUrl(port: string): string {
  return `http://127.0.0.1:${port || EDITOR_PORT}${DASHBOARD_PATH}`;
}

/** The operator's editor dashboard, for texts that are not tied to the page's own port. */
export const LOCAL_DASHBOARD_URL = localDashboardUrl(EDITOR_PORT);
const DASHBOARD_LINK_LABEL = "Οι ιστότοποί μου";

/** The failures whose way back is the dashboard on the server that answered (`loadFailureLink`). */
const DASHBOARD_LINK_KINDS: ReadonlySet<LoadFailureKind> = new Set(["not-found", "invalid", "unsupported", "server", "timeout"]);

/**
 * The link under the failure sentence, so a failed load is never a dead end (V3-11): not found, invalid or
 * unsupported (this site cannot open here, but the dashboard still lists the others and can copy or trash this one),
 * and an editor that answered with an error or too slowly (it still serves the dashboard; «Δοκιμή ξανά» stays the
 * first step). A relative `/restoria` stays on the server that answered; a request that did not come from this
 * computer (`denied`) needs the loopback address itself. `null` only for `unavailable`: nothing answers, so the
 * dashboard on the same server would not open either, and the in-page «Δοκιμή ξανά» works once the editor is back.
 */
export function loadFailureLink(failure: LoadFailure, port: string = EDITOR_PORT): { href: string; label: string } | null {
  if (DASHBOARD_LINK_KINDS.has(failure.kind)) return { href: DASHBOARD_PATH, label: DASHBOARD_LINK_LABEL };
  if (failure.kind === "denied") return { href: localDashboardUrl(port), label: DASHBOARD_LINK_LABEL };
  return null;
}

/** The way out of the loading screen once it is slow (V3-11): the same link a failure offers. */
export function slowLoadLink(): { href: string; label: string } {
  return { href: DASHBOARD_PATH, label: DASHBOARD_LINK_LABEL };
}

/** The technician's detail for a failure (the server's own words), or `null` when there is none (V3-11). */
export function loadFailureDetail(failure: LoadFailure): string | null {
  return failure.kind === "invalid" && failure.field ? failure.field : null;
}

/** The failure screen's sentence (DESIGN §3.1 table, verbatim). */
export function loadFailureMessage(failure: LoadFailure, port: string = EDITOR_PORT): string {
  switch (failure.kind) {
    case "not-found":
      return ui("Ο ιστότοπος δεν βρέθηκε. Επιστρέψτε στη λίστα «Οι ιστότοποί μου».");
    case "denied":
      return ui("Ο τοπικός επεξεργαστής δέχεται μόνο αιτήματα από αυτόν τον υπολογιστή. Ανοίξτε τον από τη διεύθυνση {address}.", {
        address: localDashboardUrl(port),
      });
    case "invalid":
      // The server's raw text is `loadFailureDetail`, in the failure screen's closed technician fold (V3-11).
      return ui("Αυτός ο ιστότοπος δεν ανοίγει σε αυτή την έκδοση της Restoria. Τα αρχεία του δεν χάθηκαν.");
    case "unsupported":
      return ui(UNSUPPORTED_SITE_SENTENCE);
    case "timeout":
      return ui("Ο επεξεργαστής άργησε πολύ να απαντήσει. Δοκιμάστε ξανά· αν επαναληφθεί, κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».");
    case "server":
      return ui("Ο επεξεργαστής απάντησε με σφάλμα. Δοκιμάστε ξανά· αν επαναληφθεί, κλείστε τον επεξεργαστή και ανοίξτε τον ξανά από το εικονίδιο «Restoria».");
    default:
      // UXF-18: no command; the failure screen's «Δοκιμή ξανά» is the retry.
      return ui("Ο επεξεργαστής δεν απαντά. Αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria» και δοκιμάστε ξανά.");
  }
}

/**
 * Every save names itself (`SAVE_ID_HEADER`, a random id), and the save after one whose answer never came names
 * that one (`UNANSWERED_SAVE_HEADER`). When the only save since this tab's revision is that very one (it reached
 * the disk, its answer was lost), the server takes the next save instead of answering `stale`.
 */
export const SAVE_ID_HEADER = "X-Restoria-Save-Id";
export const UNANSWERED_SAVE_HEADER = "X-Restoria-Unanswered-Save";

/**
 * A response's body when it is JSON, else `null`: a non-JSON answer (Next's HTML 404 page, a proxy's error
 * page), or a JSON header on a body that isn't. Every editor and dashboard request reads its answer through this,
 * so a stray HTML page is never mistaken for a refusal or a success.
 */
export async function readJsonBody(res: Response): Promise<unknown> {
  if (!(res.headers.get("content-type") ?? "").includes("application/json")) return null;
  try {
    return (await res.json()) as unknown;
  } catch {
    return null;
  }
}

/** Whether a parsed `GET <draft>` body is usable: the saved site, with the revision the next save names. */
export function isDraftResponse(json: unknown): json is DraftResponse {
  return isRecord(json) && isRecord(json.base) && typeof json.revision === "number" && typeof json.siteId === "string";
}
