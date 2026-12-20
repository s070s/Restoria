/**
 * The «Πελάτες» record of an intake record (RS-UX-FIX-01): a stored intake record is a prospect. What the record
 * maps to is read here, and what it adds to «Νέος πελάτης…» (the writer that made the record at the import went with
 * the import page, UXF-11).
 *
 * What maps: the business name (the record's name until a site says the doctor's), the city, phone and e-mail of the
 * form, and into «Σημειώσεις» the form's own notes and the «Αναφορά επαφής» the Owner typed at the import. A value the
 * record's rules refuse (a phone of another shape) is left out rather than refusing the import. Server only.
 */
import { cleanClient, clientProblems, findClientForFacts, MAX_CLIENT_NAME, MAX_CLIENT_NOTES, type ClientFields } from "../lib/client-rules";
import { isRecord } from "../lib/is-record";
import type { PipelineEntry } from "./types";

/** What the record is made from: the stored intake record. */
type IntakeClientSource = Pick<PipelineEntry, "slug" | "facts" | "discoveryRef" | "siteSlug">;

/** A trimmed text, `""` for anything else (a stored record of an unexpected shape never throws here). */
function text(value: unknown): string {
  return typeof value === "string" ? value.trim() : "";
}

/** The Greek half of a bilingual name, or a plain string. */
function nameOf(value: unknown): string {
  return isRecord(value) ? text(value.el) : text(value);
}

/**
 * The form's notes and the contact reference, one per line. The line is data the record keeps, not interface text, so
 * it is always Greek: after a switch of the editor's language a re-import finds the same line and adds no second one.
 */
function notesOf(source: IntakeClientSource, formNotes: string, photoNames: readonly string[]): string {
  const reference = source.discoveryRef ? `Αναφορά επαφής: ${source.discoveryRef}` : ""; // ui-text-keep: stored note, never translated
  // Once the demo is made, the photos the form named are the Owner's to-do on the record (the banner shows them only once).
  const photos = source.siteSlug && photoNames.length > 0 ? `Φωτογραφίες από τη φόρμα: ${photoNames.join(", ")}` : ""; // ui-text-keep: stored note, never translated
  return [formNotes, reference, photos].filter((line) => line !== "").join("\n");
}

/** The file names of the photos a stored record names (a record of an unexpected shape names none). */
function photoNamesOf(facts: unknown): string[] {
  const photos = isRecord(facts) && Array.isArray(facts.photos) ? facts.photos : [];
  return photos.flatMap((photo) => (isRecord(photo) && typeof photo.filename === "string" && photo.filename.trim() !== "" ? [photo.filename.trim()] : []));
}

/** `fields` with every part the record's rules refuse emptied (the name and the status are not parts to drop). */
function withoutRefusedParts(fields: ClientFields): ClientFields {
  const problems = clientProblems(fields);
  const kept = (field: "city" | "email" | "phone") => (problems[field] ? "" : fields[field]);
  return { ...fields, city: kept("city"), email: kept("email"), phone: kept("phone"), notes: fields.notes.slice(0, MAX_CLIENT_NOTES) };
}

/**
 * The client record the intake record stands for, or `null` when it names no business (there is nothing to call him).
 * «Υποψήφιος» until a site is made; `siteSlug` is the demo site once there is one.
 */
export function clientFieldsFromIntake(source: IntakeClientSource): ClientFields | null {
  const facts: unknown = source.facts;
  const seed = isRecord(facts) && isRecord(facts.seed) ? facts.seed : {};
  const identity = isRecord(seed.identity) ? seed.identity : {};
  const contact = isRecord(seed.contact) ? seed.contact : {};
  const address = isRecord(contact.address) ? contact.address : {};
  const name = nameOf(identity.name).slice(0, MAX_CLIENT_NAME);
  if (name === "") return null;
  const fields = cleanClient({
    name,
    status: "prospect",
    city: address.city,
    email: contact.email,
    phone: contact.phone,
    notes: notesOf(source, isRecord(facts) ? text(facts.notes) : "", photoNamesOf(facts)),
    siteSlug: source.siteSlug ?? "",
  });
  return withoutRefusedParts(fields);
}

/** What an intake record adds to the sheet (`ClientRecordStart`'s address and specialty parts). */
export interface IntakeStart {
  street?: string;
  zip?: string;
  area?: string;
  addressLine?: string;
  specialtyLine?: string;
}

/** `value` under `key` when it is not empty, else nothing. */
function given(key: keyof IntakeStart, value: string): IntakeStart {
  return value === "" ? {} : { [key]: value };
}

/**
 * The address parts of a stored address: its street, zip and area as they are when it has a street; else its whole
 * line (with the area, which the split may use); else nothing (a city or an area alone is no street).
 */
function addressStartOf(address: Record<string, unknown>): IntakeStart {
  const area = given("area", text(address.area));
  if (text(address.street) !== "") return { ...given("street", text(address.street)), ...given("zip", text(address.zip)), ...area };
  return text(address.full) !== "" ? { ...given("addressLine", text(address.full)), ...area } : {};
}

/** The intake record that is this client: the one linked to the same site, else the only one with his name that his e-mail and phone do not contradict (`findClientForFacts`). */
function entryOfClient(client: { name: string; email: string; phone: string; siteSlug: string }, entries: readonly IntakeClientSource[]): IntakeClientSource | undefined {
  // A site link outlives a deleted site, and its folder name can be reused (client-rules.ts): the linked record must
  // pass the same identity rule.
  if (client.siteSlug !== "") {
    const linkedCandidates = entries.flatMap((entry, id) => {
      const fields = entry.siteSlug === client.siteSlug ? clientFieldsFromIntake(entry) : null;
      return fields ? [{ id, name: fields.name, email: fields.email, phone: fields.phone, siteSlug: client.siteSlug }] : [];
    });
    const linked = findClientForFacts(linkedCandidates, { name: client.name, email: client.email, phone: client.phone, siteSlug: client.siteSlug });
    if (linked) return entries[linked.id];
  }
  const candidates = entries.flatMap((entry, id) => {
    const fields = clientFieldsFromIntake(entry);
    return fields && fields.name === client.name ? [{ id, name: fields.name, email: fields.email, phone: fields.phone, siteSlug: "" }] : [];
  });
  const found = findClientForFacts(candidates, { name: client.name, email: client.email, phone: client.phone, siteSlug: "" });
  return found ? entries[found.id] : undefined;
}

/**
 * What the intake record behind a «Πελάτες» record adds to «Νέος πελάτης…» (RS-ONBOARD-08): its address (the stored
 * street, zip and area, or its one-line address) and the line under the practice's name. `{}` when no intake record is
 * surely his, so the sheet opens as it did.
 */
export function intakeStartFor(client: { name: string; email: string; phone: string; siteSlug: string }, entries: readonly IntakeClientSource[]): IntakeStart {
  const facts: unknown = entryOfClient(client, entries)?.facts;
  const seed = isRecord(facts) && isRecord(facts.seed) ? facts.seed : {};
  const identity = isRecord(seed.identity) ? seed.identity : {};
  const contact = isRecord(seed.contact) ? seed.contact : {};
  const address = isRecord(contact.address) ? addressStartOf(contact.address) : {};
  const specialtyLine = identity.brandLine === undefined ? "" : nameOf(identity.brandLine);
  return { ...address, ...given("specialtyLine", specialtyLine) };
}
