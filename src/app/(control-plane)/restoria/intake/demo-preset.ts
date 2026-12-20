/**
 * A stored intake record as a client file (RS-FOLLOW-INTAKE-DEMO): the facts an imported form or a restoria-ingest
 * demo file holds (`./types.ts` `IntakeFacts`) become the same JSON `templates/clients/example-doctor.json` shows
 * (`../lib/client-preset.ts`), so a legacy intake file read by «Από αρχείο…» (`../lib/client-file-kind.ts`) goes through
 * the one preset path — the checks of `parseClientPreset` — and has no creation path of its own.
 *
 * What maps, and what deliberately does not:
 * - the business name is the practice's name and the site's name; it is NOT written as the doctor's name (a listing's
 *   name may be a practice, and a guessed «Δρ.» would be shipped). The file has no `doctor`: the example's doctor,
 *   biography, legal details and photos stay and are listed after creation, exactly as for a client file that leaves
 *   them out (a prospect's «Δείγμα ιστότοπου» takes the doctor from the client's own record, `../lib/prospect-sample.ts`);
 * - the address, phone, e-mail, map point, the week's hours, the services (their names and descriptions; a price has
 *   no field on the site) and every profile link the preset knows;
 * - nothing is invented: a value the record leaves out is left out of the file.
 *
 * No phone or e-mail rule lives here: values pass as they are and `parseClientPreset` (the shared
 * `src/lib/value-formats.ts` rules, mirrored in restoria-ingest) judges them. Pure, so a node test pins it.
 */
import { formatRange, parseRanges } from "@/lib/hours";
import { greeklishSlug } from "@/lib/slug";
import { PRESENCE_LINKS, PRESET_VERSION, SOCIAL_LINKS, WEEKDAYS } from "../lib/client-preset";
import { isRecord } from "../lib/is-record";
import type { PipelineEntry } from "./types";

/** The part of a stored record the mapping reads. */
export type IntakeRecord = Pick<PipelineEntry, "slug" | "facts">;

/** The slug a service gets when its name has no latin letters to make one from. */
const FALLBACK_SERVICE_SLUG = "ypiresia";
const POSTAL_AND_PLACE = /^(\d{3}\s?\d{2})(?:\s+(.+))?$/;

/** A trimmed, non-empty text, else `undefined`. */
function text(value: unknown): string | undefined {
  if (typeof value !== "string") return undefined;
  return value.trim() || undefined;
}

/** `"…"` when only Greek is given, `{el, en}` when both, `undefined` when neither (a lone English text is the reader's problem). */
function localized(value: unknown): string | { el: string; en: string } | undefined {
  if (typeof value === "string") return text(value);
  if (!isRecord(value)) return undefined;
  const el = text(value.el) ?? "";
  const en = text(value.en) ?? "";
  if (!el && !en) return undefined;
  return en ? { el, en } : el;
}

function sameText(first: string, second: string): boolean {
  return first !== "" && first.toLocaleLowerCase("el") === second.toLocaleLowerCase("el");
}

/**
 * The street of an address a scraper left whole (`street` empty, the line in `full`): the line without the postal code
 * and the area or city it repeats at its end, which the preset writes again from its own parts.
 */
function streetFromWholeLine(full: string, parts: { zip: string; area: string; city: string }): { street: string; zip: string } {
  const segments = full.split(",").map((segment) => segment.trim()).filter(Boolean);
  let zip = parts.zip;
  while (segments.length > 1) {
    const last = segments[segments.length - 1];
    const postal = POSTAL_AND_PLACE.exec(last);
    const place = postal ? (postal[2] ?? "") : last;
    const repeatsPlace = postal && place === "" ? true : sameText(place, parts.city) || sameText(place, parts.area);
    if (!repeatsPlace) break;
    if (postal && !zip) zip = postal[1];
    segments.pop();
  }
  return { street: segments.join(", "), zip };
}

function addressOf(value: unknown): Record<string, string> | undefined {
  if (!isRecord(value)) return undefined;
  const parts = { street: text(value.street) ?? "", zip: text(value.zip) ?? "", area: text(value.area) ?? "", city: text(value.city) ?? "" };
  // The English spellings are the preset's own optional parts (a record may carry them); empty ones are left out.
  const english = Object.fromEntries((["areaEn", "cityEn"] as const).flatMap((key) => (text(value[key]) ? [[key, text(value[key])]] : [])));
  const full = text(value.full) ?? "";
  if (!full && Object.values(parts).every((part) => part === "")) return undefined;
  if (parts.street || !full) return { ...parts, ...english };
  return { ...parts, ...streetFromWholeLine(full, parts), ...english };
}

/** One day's stretches as `"09:00-13:00"`: canonical when they read, as written when they do not (the reader says why). */
function rangesOf(day: Record<string, unknown>): string[] {
  if (typeof day.times === "string" && !Array.isArray(day.ranges)) return parseRanges(day.times).map(formatRange);
  if (!Array.isArray(day.ranges)) return [];
  return day.ranges.flatMap((range) => {
    if (!isRecord(range) || typeof range.open !== "string" || typeof range.close !== "string") return [];
    const raw = `${range.open.trim()}-${range.close.trim()}`;
    const canonical = parseRanges(raw);
    return [canonical.length === 1 ? formatRange(canonical[0]) : raw];
  });
}

/** The week as a client file holds it (a day the record does not name is closed), or `undefined` when it names no day. */
function weekOf(value: unknown): Record<string, string[]> | undefined {
  if (!Array.isArray(value)) return undefined;
  const week: Record<string, string[]> = Object.fromEntries(WEEKDAYS.map((day) => [day, []]));
  let named = false;
  for (const day of value) {
    if (!isRecord(day) || typeof day.day !== "string" || !(WEEKDAYS as readonly string[]).includes(day.day)) continue;
    named = true;
    week[day.day] = day.open === false ? [] : rangesOf(day);
  }
  return named ? week : undefined;
}

/** The services with a latin slug each, unique among themselves; a nameless row is left out and the price is dropped. */
function servicesOf(value: unknown): Record<string, unknown>[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const used = new Set<string>();
  const services: Record<string, unknown>[] = [];
  for (const item of value) {
    const name = isRecord(item) ? text(item.name) : undefined;
    if (!isRecord(item) || !name) continue;
    const base = greeklishSlug(name) || FALLBACK_SERVICE_SLUG;
    let slug = base;
    for (let number = 2; used.has(slug); number++) slug = `${base}-${number}`;
    used.add(slug);
    services.push({ slug, name, description: text(item.description) });
  }
  return services.length > 0 ? services : undefined;
}

/** The profile links the preset knows: the listings from `presence`, the social networks from `contact.socials`. */
function linksOf(presence: unknown, socials: unknown): Record<string, string> | undefined {
  const links: Record<string, string> = {};
  const take = (source: unknown, keys: readonly string[]) => {
    if (!isRecord(source)) return;
    for (const key of keys) {
      const link = text(source[key]);
      if (link) links[key] = link;
    }
  };
  take(presence, PRESENCE_LINKS);
  take(socials, SOCIAL_LINKS);
  return Object.keys(links).length > 0 ? links : undefined;
}

/** `group` when any of its parts is given, else `undefined` (an empty group is left out of the file). */
function given(group: Record<string, unknown>): Record<string, unknown> | undefined {
  return Object.values(group).some((part) => part !== undefined) ? group : undefined;
}

/**
 * The client file of a stored record, as JSON would hold it (parts the record leaves out are left out). The record's
 * `slug` is the site's folder name. Never throws: a value of an unexpected shape is passed on for `parseClientPreset`
 * to name.
 */
export function presetFileFromIntake(record: IntakeRecord): Record<string, unknown> {
  const facts: unknown = record.facts;
  const seed = isRecord(facts) && isRecord(facts.seed) ? facts.seed : {};
  const identity = isRecord(seed.identity) ? seed.identity : {};
  const contact = isRecord(seed.contact) ? seed.contact : {};
  const name = localized(identity.name);
  const file = {
    presetVersion: PRESET_VERSION,
    vertical: isRecord(facts) ? facts.vertical : undefined,
    displayName: typeof name === "string" ? name : name?.el,
    slug: record.slug,
    practice: given({ name, brandLine: localized(identity.brandLine) }),
    // The coordinates go on as the record has them: a value of another shape is named by the reader.
    contact: given({ phone: text(contact.phone), email: text(contact.email), address: addressOf(contact.address), coords: contact.coords ?? undefined }),
    hours: weekOf(contact.hours),
    services: servicesOf(isRecord(facts) ? facts.items : undefined),
    links: linksOf(seed.presence, contact.socials),
    domain: text(identity.domain),
  };
  // Through JSON once: the `undefined` parts disappear, exactly as in a saved file.
  return JSON.parse(JSON.stringify(file)) as Record<string, unknown>;
}
