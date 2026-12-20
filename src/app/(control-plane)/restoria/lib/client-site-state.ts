/**
 * What a client's linked site tells «Πελάτες» (RS-UX-FIX-01): the facts his record shows read from the site
 * (`practice.doctorName`, `practice.specialty`, `contact.address.city`, `contact.phone`) and the handover steps the
 * site's files already answer (`HANDOVER_TASK_STEPS`). Read from disk only; a site that is gone, broken or never linked
 * answers `null`, and the record then keeps its own values. Server only.
 */
import type { DatabaseSync } from "node:sqlite";
import { CURRENT_SCHEMA_VERSION } from "@/lib/migrations";
import type { Content } from "@/lib/schema";
import { HANDOVER_TASK_STEPS, type ClientSiteFacts } from "./client-rules";
import { handoverSteps } from "./handover";
import { readSiteHandoverFacts, type SiteHandoverFacts } from "./handover-site-facts";
import { SiteError } from "./site-error";
import { forgetSiteGuideFacts } from "./site-guide-facts";
import { exampleSeed } from "./site-seeds";
import { SPECIALTY_CHOICES } from "./specialties";
import { engineRoot, forgetValidDocuments, isLinkedSite, readSite, rememberValidDocument, siteFilesStamp, visitSitesReadingAhead } from "./sites";

/** What the site says, and for a site the guide checks, each task title of `HANDOVER_TASK_STEPS` → done. */
export interface ClientSiteState {
  readonly facts: ClientSiteFacts;
  /** `null` for a linked (read-only) repository: the guide is not built for it, so its tasks stay tickable. */
  readonly taskStates: ReadonlyMap<string, boolean> | null;
}

/**
 * The doctor example's four facts, which a new site starts with. A site that still holds one of them word for word has
 * not been given the client's own yet, so the record keeps its own value for it (the same test as `client-leftovers.ts`
 * `exampleFactPaths`: the document is compared with the example, not with a list written once at creation, which never
 * follows the Owner's later edits). `null` when this installation has no example.
 */
function exampleFacts(): ClientSiteFacts | null {
  try {
    const root = engineRoot();
    const known = exampleCache.get(root);
    if (known !== undefined) return known;
    const facts = rawFactsOf(exampleSeed("doctor", root).content);
    exampleCache.set(root, facts);
    return facts;
  } catch {
    return null;
  }
}

const exampleCache = new Map<string, ClientSiteFacts | null>();

/** The four facts as the document holds them (the specialty as its Greek title, not yet an id). */
function rawFactsOf(content: Content): ClientSiteFacts {
  return {
    name: content.practice.doctorName.el.trim(),
    specialtyId: content.practice.specialty.el.trim(),
    city: content.contact.address.city.trim(),
    phone: content.contact.phone.trim(),
  };
}

/** The dropdown's id of a specialty written as the site holds it (the Greek title, a man's or a woman's), else `""`. */
function specialtyIdOfTitle(title: string): string {
  const text = title.trim();
  const choice = SPECIALTY_CHOICES.find((candidate) => candidate.el === text || candidate.elFemale === text);
  return choice?.id ?? "";
}

/** The four facts of an open document; a part that is still the example's is left empty. */
export function siteFactsOf(content: Content, example: ClientSiteFacts | null = exampleFacts()): ClientSiteFacts {
  return shownFactsOf(rawFactsOf(content), example);
}

/** What the record shows of `raw` (the document's four facts as it holds them): the example's own parts left empty. */
function shownFactsOf(raw: ClientSiteFacts, example: ClientSiteFacts | null = exampleFacts()): ClientSiteFacts {
  const own = (field: keyof ClientSiteFacts, value: string): string => (value === example?.[field] ? "" : value);
  return {
    name: own("name", raw.name),
    specialtyId: own("specialtyId", raw.specialtyId) === "" ? "" : specialtyIdOfTitle(raw.specialtyId),
    city: own("city", raw.city),
    phone: own("phone", raw.phone),
  };
}

/**
 * Bump when `rawFactsOf` reads other fields or `readSite` changes how it accepts documents other than through the content
 * schema (the test `client-site-state.test.ts` pins the schema and fails when it changes). A row also carries the
 * engine's `CURRENT_SCHEMA_VERSION`, so an engine upgrade makes the rows of an older one be read from their sites again.
 */
export const FACTS_VERSION = 18;

/** What a row's `version` must say to be used: this reader's version and the engine's content schema version. */
const ROW_VERSION = `${FACTS_VERSION}:${CURRENT_SCHEMA_VERSION}`;

/** A site's document facts as it holds them (`null`: no readable site) and the stamp of the files they were read from (`siteFilesStamp`). */
interface KeptFacts {
  readonly stamp: string;
  readonly raw: ClientSiteFacts | null;
}

/** Each local site's last facts in memory; the table `client_site_facts` (migration 10) keeps them over a restart. */
const factsCache = new Map<string, KeptFacts>();

/**
 * Forget the facts kept in memory, the documents they showed valid and the sites' guide facts (the rows' «next step»),
 * as a restart does (the table keeps its rows): the fleet script and tests.
 */
export function forgetKeptClientSiteFacts(): void {
  factsCache.clear();
  forgetValidDocuments();
  forgetSiteGuideFacts();
}

/** The stored text of facts: `null`, or the four facts; anything else is `undefined` (not usable, read the site again). */
function parseStoredFacts(text: string): ClientSiteFacts | null | undefined {
  const value: unknown = JSON.parse(text);
  if (value === null) return null;
  if (typeof value !== "object") return undefined;
  const { name, specialtyId, city, phone } = value as Record<string, unknown>;
  if (typeof name !== "string" || typeof specialtyId !== "string" || typeof city !== "string" || typeof phone !== "string") return undefined;
  return { name, specialtyId, city, phone };
}

interface StoredRow {
  site_slug: string;
  stamp: string;
  version: string;
  facts: string;
}

/** A row of `client_site_facts` as kept facts; `undefined` when it is of another `ROW_VERSION` or its text is not usable. */
function keptOfRow(row: StoredRow): KeptFacts | undefined {
  if (row.version !== ROW_VERSION) return undefined;
  try {
    const raw = parseStoredFacts(row.facts);
    return raw === undefined ? undefined : { stamp: row.stamp, raw };
  } catch {
    return undefined;
  }
}

/**
 * Site `slug`'s row of `client_site_facts`, `undefined` when there is none or it is not usable (`keptOfRow`). The table is
 * only a faster way to the same answer, so a failing database never fails a page.
 */
function readStoredFacts(db: DatabaseSync, slug: string): KeptFacts | undefined {
  try {
    const row = db.prepare(`SELECT site_slug, stamp, version, facts FROM client_site_facts WHERE site_slug = ?`).get(slug) as unknown as StoredRow | undefined;
    return row && keptOfRow(row);
  } catch {
    return undefined;
  }
}

/** Every usable row of `client_site_facts` in one read, by site: a page of thousands of clients asks the table once. */
function readAllStoredFacts(db: DatabaseSync): ReadonlyMap<string, KeptFacts> {
  const all = new Map<string, KeptFacts>();
  try {
    for (const row of db.prepare(`SELECT site_slug, stamp, version, facts FROM client_site_facts`).all() as unknown as StoredRow[]) {
      const kept = keptOfRow(row);
      if (kept) all.set(row.site_slug, kept);
    }
  } catch {
    // The rows are only a cache: the sites are read.
  }
  return all;
}

/** Run `work` in a transaction of its own, or inside the one the caller has open. */
function inOwnTransaction(db: DatabaseSync, work: () => void): void {
  if (db.isTransaction) {
    work();
    return;
  }
  db.exec("BEGIN IMMEDIATE");
  try {
    work();
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
}

/**
 * Write `entries` to `client_site_facts`, and, when `liveSlugs` is given, drop the rows of every site not in it (one no
 * client links any more). A failure is logged and never thrown: the rows are only a cache.
 */
function storeFacts(db: DatabaseSync, entries: readonly (readonly [string, KeptFacts])[], liveSlugs?: ReadonlySet<string>): void {
  try {
    const gone = liveSlugs
      ? (db.prepare(`SELECT site_slug FROM client_site_facts`).all() as { site_slug: string }[]).filter((row) => !liveSlugs.has(row.site_slug))
      : [];
    if (entries.length === 0 && gone.length === 0) return;
    inOwnTransaction(db, () => {
      const upsert = db.prepare(
        `INSERT INTO client_site_facts (site_slug, stamp, version, facts) VALUES (?, ?, ?, ?)
         ON CONFLICT(site_slug) DO UPDATE SET stamp = excluded.stamp, version = excluded.version, facts = excluded.facts`,
      );
      for (const [slug, kept] of entries) upsert.run(slug, kept.stamp, ROW_VERSION, JSON.stringify(kept.raw));
      const remove = db.prepare(`DELETE FROM client_site_facts WHERE site_slug = ?`);
      for (const row of gone) remove.run(row.site_slug);
    });
  } catch (err) {
    console.error("[restoria/clients] the sites' facts could not be kept in the database; they are read from the sites", err);
  }
}

/** Facts were read from the site's document (not `null`), so the document is valid while its files are as they were: the listing need not open it. */
function noteDocumentRead(slug: string, kept: KeptFacts): void {
  if (kept.raw !== null) rememberValidDocument(slug, kept.stamp);
}

/** What a read of the facts uses besides memory: where a site's stored row is found, and where a new read goes. */
interface FactsTable {
  readonly find: (slug: string) => KeptFacts | undefined;
  readonly keep: (slug: string, kept: KeptFacts) => void;
}

/** The table of `db` for one site at a time (each new read is written at once); no table without a database. */
function tableOf(db: DatabaseSync | undefined): FactsTable | undefined {
  return db && { find: (slug) => readStoredFacts(db, slug), keep: (slug, kept) => storeFacts(db, [[slug, kept]]) };
}

/** The facts kept for `slug` while its files still have `stamp`: from memory, else from the table (and then into memory). */
function keptFacts(slug: string, stamp: string, table: FactsTable | undefined): KeptFacts | undefined {
  const inMemory = factsCache.get(slug);
  if (inMemory?.stamp === stamp) return inMemory;
  const stored = table?.find(slug);
  if (!stored || stored.stamp !== stamp) return undefined;
  factsCache.set(slug, stored);
  noteDocumentRead(slug, stored);
  return stored;
}

/** Whether a read of site `slug` may be kept, and the document's facts (`null`: no readable site). */
function readRawFacts(slug: string): { raw: ClientSiteFacts | null; keepable: boolean } {
  try {
    const site = readSite(slug);
    return { raw: rawFactsOf(site.content), keepable: !site.readOnly };
  } catch (err) {
    // A site that is gone, broken or unreadable is not an error of the client: his own values show. A failure of the
    // disk itself (a file locked for a moment) says nothing about the site, so it is not kept.
    // A linked site's repository lies outside the stamp, so its failure may end without a change here: never kept.
    return { raw: null, keepable: err instanceof SiteError && !isLinkedSite(slug) };
  }
}

/**
 * Site `slug`'s document facts: the kept ones while its files have the stamp they were kept with, else read from the
 * site and kept (given to `table`, which writes it at once, or the caller writes many together).
 */
function rawFactsOfSite(slug: string, table: FactsTable | undefined): ClientSiteFacts | null {
  // Taken before reading: a write landing during the read changes the stamp, so the next call reads again.
  const stamp = siteFilesStamp(slug);
  const kept = stamp === null ? undefined : keptFacts(slug, stamp, table);
  if (kept) return kept.raw;
  const read = readRawFacts(slug);
  if (stamp === null || !read.keepable) {
    factsCache.delete(slug);
    return read.raw;
  }
  const entry: KeptFacts = { stamp, raw: read.raw };
  factsCache.set(slug, entry);
  noteDocumentRead(slug, entry);
  // Memory may keep a site that read as broken, the table only a readable one: a read that failed for a moment (a file
  // locked by the antivirus) must not outlive the restart.
  if (read.raw !== null) table?.keep(slug, entry);
  return read.raw;
}

/**
 * Site `slug`'s facts for its client's record, or `null` when there is no readable local site of that name. They are
 * kept until the site's files change on disk: the page of every client read and parsed his whole site on each open,
 * seconds with thousands of clients (RS-SCALE-14). With `db` they are also kept in its table `client_site_facts`, so the
 * first open after a start reads no site either; a site saved, deleted or renamed has other files, so its row is not
 * used and the site is read again. A linked site is read every time, as its document is elsewhere.
 */
export function readClientSiteFacts(slug: string, db?: DatabaseSync): ClientSiteFacts | null {
  if (slug === "") return null;
  const raw = rawFactsOfSite(slug, tableOf(db));
  return raw && shownFactsOf(raw);
}

/**
 * The facts of every site in `slugs` ready in memory, many files at a time for the sites with no kept facts: for the
 * first open of «Πελάτες» after a start. With `db`, the table's rows serve first (the first open after the table was made
 * finds none and fills it: the migration of the old reader to the table), the new reads are written in one transaction,
 * and the rows of sites not in `slugs` are dropped.
 */
export async function prefetchClientSiteFacts(slugs: readonly string[], db?: DatabaseSync): Promise<void> {
  const stored = db ? readAllStoredFacts(db) : undefined;
  const unsaved: [string, KeptFacts][] = [];
  const table: FactsTable | undefined = db && { find: (slug) => stored?.get(slug), keep: (slug, kept) => void unsaved.push([slug, kept]) };
  // Each site's files are stamped once per open: the same stamps pick the sites to read and the sites that keep a row.
  const stamps = new Map(slugs.map((slug) => [slug, siteFilesStamp(slug)] as const));
  const unread = slugs.filter((slug) => {
    const stamp = stamps.get(slug) ?? null;
    return stamp !== null && keptFacts(slug, stamp, table) === undefined;
  });
  try {
    await visitSitesReadingAhead(unread, (slug) => void rawFactsOfSite(slug, table));
  } finally {
    // A site deleted for good (no files) keeps no row: his facts must not outlive him in the database.
    if (db) storeFacts(db, unsaved, new Set(slugs.filter((slug) => stamps.get(slug) !== null)));
  }
}

/** The done-state of every handover task the guide checks, from the site's facts. */
export function siteTaskStates(facts: SiteHandoverFacts): ReadonlyMap<string, boolean> {
  const steps = handoverSteps(facts);
  const states = new Map<string, boolean>();
  for (const [title, stepId] of Object.entries(HANDOVER_TASK_STEPS)) {
    const step = steps.find((candidate) => candidate.id === stepId);
    if (step?.checked) states.set(title, step.state === "done");
  }
  return states;
}

/**
 * Site `slug`'s state for its client, or `null` when there is no readable local site of that name. `accountsRecorded`:
 * the client's own «Λογαριασμοί» have the Cloudflare login (they are not in the site).
 */
export function readClientSiteState(slug: string, accountsRecorded: boolean): ClientSiteState | null {
  if (slug === "") return null;
  try {
    const site = readSite(slug);
    const handoverFacts = readSiteHandoverFacts(slug, accountsRecorded, site);
    return {
      facts: siteFactsOf(site.content),
      taskStates: site.readOnly ? null : siteTaskStates(handoverFacts),
    };
  } catch {
    // A site that is gone, broken or unreadable is not an error of the client: his own values show.
    return null;
  }
}
