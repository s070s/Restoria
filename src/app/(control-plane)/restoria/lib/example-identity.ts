// ui-text-keep-file: Greek grammar endings and the example doctor identity, used to rewrite site texts, not editor text
/**
 * The example doctor's identity, written over by the client's (finding 14 of the test handover). A site from a
 * client file starts as the doctor example (`content/examples/doctor.content.json`), whose page texts name the
 * example doctor, practice, address, e-mail and links everywhere: SEO titles and descriptions, the About title,
 * portrait descriptions, the privacy text, in every Greek case («Δρ. Παπαδόπουλο», «του Δρ. Ιωάννη Παπαδόπουλου»).
 * `replaceExampleIdentity` rewrites each of them with the client's value, before the client's own fields are filled
 * in, so a client text is never touched.
 *
 * Only what the client file gives replaces anything: without a doctor's name the example's stays, is listed as
 * unfilled, and the pre-publish checks block it. Links follow `fillLinks`: the client's links replace every example
 * link, and the ones the file does not name are removed (a file with no `links` at all names none). The example's fictional reviews never point at the client's
 * real profile: their link is emptied.
 *
 * The example values come from the example document itself; only the English place names do not, because the
 * example has no English address (`EXAMPLE_PLACE_NAMES_EN`). The test with the real example and
 * `templates/clients/example-doctor.json` proves that nothing of the example's identity is left.
 */
import { fullAddressFrom } from "@/lib/address";
import { isRecord } from "./is-record";
import { greekNameForms, surnameOf, type GreekCase, type GreekNameForms } from "./greek-name-forms";
import type { ClientPreset, PresetText } from "./client-preset";

/** The example's area and city as its English texts write them («in Neos Kosmos, Athens»). */
const EXAMPLE_PLACE_NAMES_EN = { area: "Neos Kosmos", city: "Athens" } as const;

/** The articles before a name in each case: [man, woman]. */
const ARTICLES: Readonly<Record<GreekCase, readonly [string, string]>> = {
  nominative: ["ο", "η"],
  genitive: ["του", "της"],
  accusative: ["τον", "την"],
};

/**
 * A place phrase ends a sentence part («…στον Νέο Κόσμο: διάγνωση», «…Athens.»): never «Athens Medical School»,
 * where the city names something else.
 */
const PLACE_END = "(?=\\s*(?:$|[.,:;!?)—–]))";

/** A practice name that starts with this word declines it («του Ιατρείου Ιωαννίδου»). */
const PRACTICE_WORD = "Ιατρείο";

type Replace = (match: string, ...groups: (string | undefined)[]) => string;

/** One rewrite: every match of `pattern` (global) becomes what `replace` returns. */
interface Rewrite {
  readonly pattern: RegExp;
  readonly replace: Replace;
}

function escapeRegExp(text: string): string {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `text` as a whole phrase: not inside a longer word. */
function phrase(text: string): string {
  return `(?<![\\p{L}\\p{N}])${escapeRegExp(text)}(?![\\p{L}\\p{N}])`;
}

/** Words shorter than this are matched whole: their stem would be too short to mean anything. */
const MIN_STEMMED_WORD = 4;
/** The letters a Greek case ending changes at most («-ος» → «-ου»). */
const CASE_ENDING_LENGTH = 2;

/** Words by their stems, so every case ending matches («Νέος», «Νέο»; «Αθήνα», «Αθήνας»). */
function stemPattern(words: string): string {
  return words
    .trim()
    .split(/\s+/)
    .map((word) => (word.length >= MIN_STEMMED_WORD ? word.slice(0, -CASE_ENDING_LENGTH) : word))
    .map((stem) => `${escapeRegExp(stem)}\\p{L}*`)
    .join("\\s+");
}

function rewrite(source: string, replace: Replace): Rewrite {
  return { pattern: new RegExp(source, "gu"), replace };
}

/** `example` → `client` as a whole phrase (a function replacement, so a «$» in the client's text stays a «$»). */
function literalRewrite(example: string, client: string): Rewrite {
  return rewrite(phrase(example), () => client);
}

/** `article` with the first letter's case of `like` («Ο» stays capital). */
function matchCase(article: string, like: string): string {
  return like[0] === like[0].toUpperCase() ? article[0].toUpperCase() + article.slice(1) : article;
}

function textOf(value: unknown, locale: "el" | "en"): string {
  return isRecord(value) && typeof value[locale] === "string" ? (value[locale] as string).trim() : "";
}

/** The English text of a client value, or its Greek one when the file gives no English. */
function englishOf(text: PresetText): string {
  return text.en || text.el;
}

/**
 * The example's name in one case → the client's in the same case, with the article before it (also across one
 * word, «τον ουρολόγο Δρ. …») turned to the client's gender.
 */
function nameRewrite(example: string, client: string, grammaticalCase: GreekCase, female: boolean): Rewrite {
  const articles = ARTICLES[grammaticalCase];
  const alternatives = articles.flatMap((article) => [article, matchCase(article, "Α")]).join("|");
  const source = `(?:(?<![\\p{L}])(${alternatives})\\s+((?:\\p{L}+\\s+)?))?${phrase(example)}`;
  return rewrite(source, (_match, article, between) => {
    if (!article) return client;
    return `${matchCase(female ? articles[1] : articles[0], article)} ${between ?? ""}${client}`;
  });
}

/** Every case of the example doctor's Greek name and its «Δρ. + surname» form. */
function greekDoctorRewrites(example: GreekNameForms, client: GreekNameForms): Rewrite[] {
  const rewrites: Rewrite[] = [];
  const seen = new Set<string>();
  const cases: GreekCase[] = ["genitive", "accusative", "nominative"];
  for (const form of ["full", "short"] as const) {
    for (const grammaticalCase of cases) {
      const exampleText = example[form][grammaticalCase];
      if (seen.has(exampleText)) continue;
      seen.add(exampleText);
      rewrites.push(nameRewrite(exampleText, client[form][grammaticalCase], grammaticalCase, client.female));
    }
  }
  return rewrites;
}

function doctorRewrites(base: Record<string, unknown>, preset: ClientPreset): Rewrite[] {
  const name = preset.doctor.name;
  const practice = isRecord(base.practice) ? base.practice : {};
  const exampleGreek = textOf(practice.doctorName, "el");
  const exampleEnglish = textOf(practice.doctorName, "en");
  if (!name || !exampleGreek) return [];
  const rewrites = greekDoctorRewrites(greekNameForms(exampleGreek), greekNameForms(name.el));
  if (exampleEnglish) {
    const clientEnglish = englishOf(name);
    const exampleTitle = greekNameForms(exampleEnglish).title;
    const clientShort = name.en ? `${greekNameForms(name.en).title || "Dr."} ${surnameOf(name.en)}` : name.el;
    rewrites.push(literalRewrite(exampleEnglish, clientEnglish));
    if (exampleTitle) rewrites.push(literalRewrite(`${exampleTitle} ${surnameOf(exampleEnglish)}`, clientShort));
  }
  return rewrites;
}

/** «Ιατρείο Ιωαννίδου» → «Ιατρείου Ιωαννίδου»; any other name in quotes, which reads in every case. */
export function practiceGenitive(name: string): string {
  return name.startsWith(`${PRACTICE_WORD} `) ? `${PRACTICE_WORD}υ${name.slice(PRACTICE_WORD.length)}` : `«${name}»`;
}

function practiceRewrites(base: Record<string, unknown>, preset: ClientPreset): Rewrite[] {
  const client = preset.practice.name ?? preset.doctor.name;
  const identity = isRecord(base.identity) ? base.identity : {};
  const exampleGreek = textOf(identity.name, "el");
  const exampleEnglish = textOf(identity.name, "en");
  if (!client) return [];
  const rewrites: Rewrite[] = [];
  if (exampleGreek) {
    rewrites.push(literalRewrite(practiceGenitive(exampleGreek), practiceGenitive(client.el)));
    rewrites.push(literalRewrite(exampleGreek, client.el));
  }
  if (exampleEnglish) rewrites.push(literalRewrite(exampleEnglish, englishOf(client)));
  return rewrites;
}

/** A value the example names whole (its specialty, its line under the name): the client's when given. */
function exactValueRewrites(example: unknown, client: PresetText | null): Rewrite[] {
  if (!client) return [];
  const rewrites: Rewrite[] = [];
  const greek = textOf(example, "el");
  const english = textOf(example, "en");
  if (greek) rewrites.push(literalRewrite(greek, client.el));
  if (english) rewrites.push(literalRewrite(english, englishOf(client)));
  return rewrites;
}

/** «Οδός 1, Κέντρο, 54600 Θεσσαλονίκη»: `contact.address.full` as the client file's parts make it. */
function fullAddressOf(address: Pick<NonNullable<ClientPreset["contact"]["address"]>, "street" | "zip" | "area" | "city">): string {
  return fullAddressFrom(address);
}

/**
 * The example's address: a bracketed address («(Λεωφόρος Συγγρού 100, 11741 Νέος Κόσμος, Αθήνα)», also in English),
 * the full address and the street, then the place phrases. A Greek «στον Νέο Κόσμο (της Αθήνας)» becomes «, Κέντρο,
 * Θεσσαλονίκη» (no article to guess); an English «in Neos Kosmos, Athens» becomes the file's English names
 * (`areaEn`, `cityEn`), or is left out when it has none.
 */
function addressRewrites(base: Record<string, unknown>, preset: ClientPreset): Rewrite[] {
  const client = preset.contact.address;
  const contact = isRecord(base.contact) ? base.contact : {};
  const example = isRecord(contact.address) ? contact.address : {};
  const exampleStreet = typeof example.street === "string" ? example.street.trim() : "";
  const exampleZip = typeof example.zip === "string" ? example.zip.trim() : "";
  const exampleArea = typeof example.area === "string" ? example.area.trim() : "";
  const exampleCity = typeof example.city === "string" ? example.city.trim() : "";
  const exampleFull = typeof example.full === "string" ? example.full.trim() : "";
  if (!client || !exampleStreet) return [];

  const clientFull = fullAddressOf(client);
  const rewrites: Rewrite[] = [];
  const markers = [exampleStreet, exampleZip].filter(Boolean).map(escapeRegExp).join("|");
  rewrites.push(rewrite(`\\([^()]*(?:${markers})[^()]*\\)`, () => `(${clientFull})`));
  if (exampleFull) rewrites.push(literalRewrite(exampleFull, clientFull));
  rewrites.push(literalRewrite(exampleStreet, client.street));
  if (!exampleCity) return rewrites;

  const clientPlace = [client.area, client.city].filter(Boolean).join(", ");
  const city = stemPattern(exampleCity);
  const greekPreposition = "\\s+στ(?:ον|ην|ο|η|α)\\s+";
  if (exampleArea) {
    const area = stemPattern(exampleArea);
    const areaThenCity = `(?:,\\s*(?:στην\\s+)?|\\s+(?:της|στην)\\s+)${city}`;
    rewrites.push(rewrite(`${greekPreposition}${area}(?:${areaThenCity})?${PLACE_END}`, () => `, ${clientPlace}`));
  }
  rewrites.push(rewrite(`${greekPreposition}${city}${PLACE_END}`, () => `, ${client.city}`));

  const englishArea = escapeRegExp(EXAMPLE_PLACE_NAMES_EN.area);
  const englishCity = escapeRegExp(EXAMPLE_PLACE_NAMES_EN.city);
  const englishPlace = `(?:\\s+in\\s+(?:${englishArea}(?:,\\s+${englishCity})?|${englishCity})|,\\s+(?:${englishArea},\\s+)?${englishCity})${PLACE_END}`;
  // The client's English place names when the file gives them («in Kentro, Thessaloniki»), else none.
  const clientPlaceEn = [client.areaEn, client.cityEn].filter(Boolean).join(", ");
  rewrites.push(rewrite(englishPlace, (match) => englishPlaceOf(match, clientPlaceEn)));
  return rewrites;
}

/** An English place phrase of the example («in Athens», «, Athens») with the client's place, in the same form. */
function englishPlaceOf(match: string, clientPlace: string): string {
  if (!clientPlace) return "";
  return match.trimStart().startsWith(",") ? `, ${clientPlace}` : ` in ${clientPlace}`;
}

/** The example's e-mail, then its domain (inside the e-mail too, so the e-mail goes first). */
function contactRewrites(base: Record<string, unknown>, preset: ClientPreset): Rewrite[] {
  const contact = isRecord(base.contact) ? base.contact : {};
  const identity = isRecord(base.identity) ? base.identity : {};
  const rewrites: Rewrite[] = [];
  if (preset.contact.email && typeof contact.email === "string" && contact.email) {
    rewrites.push(literalRewrite(contact.email, preset.contact.email));
  }
  if (preset.domain && typeof identity.domain === "string" && identity.domain) {
    rewrites.push(literalRewrite(identity.domain, preset.domain));
  }
  return rewrites;
}

/** Every text rewrite for this client, the most specific first. */
function textRewrites(base: Record<string, unknown>, preset: ClientPreset): Rewrite[] {
  const identity = isRecord(base.identity) ? base.identity : {};
  const practice = isRecord(base.practice) ? base.practice : {};
  return [
    ...addressRewrites(base, preset),
    ...practiceRewrites(base, preset),
    ...doctorRewrites(base, preset),
    ...exactValueRewrites(practice.specialty, preset.doctor.specialty),
    ...exactValueRewrites(identity.brandLine, preset.practice.brandLine),
    ...contactRewrites(base, preset),
  ];
}

function applyRewrites(text: string, rewrites: readonly Rewrite[]): string {
  let result = text;
  for (const { pattern, replace } of rewrites) result = result.replace(pattern, replace);
  return result;
}

/** The example's own links (social networks and profile sites), each with the client-file key that replaces it. */
function exampleLinks(base: Record<string, unknown>): Map<string, string> {
  const contact = isRecord(base.contact) ? base.contact : {};
  const links = new Map<string, string>();
  for (const group of [contact.socials, base.presence]) {
    if (!isRecord(group)) continue;
    for (const [key, url] of Object.entries(group)) {
      if (typeof url === "string" && url) links.set(url, key);
    }
  }
  return links;
}

/** A map link (`maps.google.com/maps?q=…`) pointed at the client's address. */
function mapLink(url: string, address: NonNullable<ClientPreset["contact"]["address"]>): string {
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return url;
  }
  if (parsed.hostname !== "maps.google.com" || !parsed.searchParams.has("q")) return url;
  parsed.searchParams.set("q", [address.street, address.city].filter(Boolean).join(", "));
  return parsed.toString();
}

/** What one string of the example becomes. `inReviews`: under `rating`, the example's fictional reviews. */
function rewriteString(text: string, inReviews: boolean, context: RewriteContext): string {
  const links: Readonly<Record<string, string | undefined>> | null = context.links;
  const linkKey = links ? context.exampleLinks.get(text) : undefined;
  if (linkKey !== undefined) return inReviews ? "" : (links?.[linkKey] ?? "");
  const address = context.address;
  if (address && text.startsWith("https://")) return mapLink(text, address);
  return applyRewrites(text, context.rewrites);
}

interface RewriteContext {
  readonly rewrites: readonly Rewrite[];
  readonly exampleLinks: ReadonlyMap<string, string>;
  readonly links: ClientPreset["links"];
  readonly address: ClientPreset["contact"]["address"];
}

function rewriteValue(value: unknown, inReviews: boolean, context: RewriteContext): unknown {
  if (typeof value === "string") return rewriteString(value, inReviews, context);
  if (Array.isArray(value)) return value.map((item) => rewriteValue(item, inReviews, context));
  if (!isRecord(value)) return value;
  const result: Record<string, unknown> = {};
  for (const [key, child] of Object.entries(value)) result[key] = rewriteValue(child, inReviews, context);
  return result;
}

/**
 * Rewrites, in `doc` (a copy of the doctor example), every mention of the example doctor, practice, address,
 * e-mail, domain and links that the client file gives a value for. Run before the client's fields are filled.
 */
export function replaceExampleIdentity(doc: Record<string, unknown>, preset: ClientPreset, options: { readonly keepExampleLinks?: boolean } = {}): void {
  const context: RewriteContext = {
    rewrites: textRewrites(doc, preset),
    exampleLinks: exampleLinks(doc),
    // No `links` at all is the same as none named: the example's links stay only in a prospect's sample (plan 62).
    links: preset.links ?? (options.keepExampleLinks ? null : {}),
    address: preset.contact.address,
  };
  for (const [key, value] of Object.entries(doc)) doc[key] = rewriteValue(value, key === "rating", context);
  // The header's booking button holds no link of its own: an empty one follows «Σύνδεσμος DoctorAnytime» (UXF-33, audit
  // UX-009). Where the client has no such link there is nothing to follow, so no button.
  const site = isRecord(doc.site) ? doc.site : null;
  const header = site && isRecord(site.header) ? site.header : null;
  if (!header || !isRecord(header.cta)) return;
  const profile = isRecord(doc.presence) ? doc.presence.doctoranytime : null;
  const hasProfile = typeof profile === "string" && profile.trim() !== "";
  header.cta = hasProfile ? { ...header.cta, href: "" } : null;
}
