// ui-text-keep-file: the texts a new site is written with are site content, not editor text
/**
 * The texts a new site writes from the client's own facts (plan 39 task 2a): the example's search-engine titles and
 * descriptions, its footer line and its About text talk about the example's specialty («Ουρολόγος στην Αθήνα»,
 * «κυστεοσκόπηση»), which no rewrite of names can fix. When the client file gives the facts, these texts are written
 * anew from them; when it does not, they stay as the example has them and the leftover list names them
 * (`client-leftovers.ts`).
 *
 * Plain, short sentences only — the operator or the doctor refines them in the editor. Pure.
 */
import { isRecord } from "./is-record";
import { practiceGenitive } from "./example-identity";
import type { ClientPreset, PresetText } from "./client-preset";

/** The services a description names at most: a search result shows about two lines. */
const MAX_NAMED_SERVICES = 3;

const BOOK_EL = "Κλείστε ραντεβού.";
const BOOK_EN = "Book an appointment.";

/** The English text of a client value, or its Greek one when the file gives no English. */
function englishOf(text: PresetText): string {
  return text.en || text.el;
}

/** `text, place`, or `text` when there is no place. */
function withPlace(text: string, place: string): string {
  return place ? `${text}, ${place}` : text;
}

function joined(parts: readonly string[]): string {
  return parts.filter(Boolean).join(", ");
}

/** The facts the texts are written from; `null` parts leave their texts as the example has them. */
interface TextFacts {
  readonly name: PresetText | null;
  readonly specialty: PresetText | null;
  readonly brand: PresetText | null;
  readonly practice: PresetText | null;
  readonly placeEl: string;
  readonly placeEn: string;
  readonly cityEl: string;
  readonly cityEn: string;
  readonly servicesEl: string;
  readonly servicesEn: string;
}

function factsOf(preset: ClientPreset): TextFacts {
  const address = preset.contact.address;
  const named = (preset.services ?? []).slice(0, MAX_NAMED_SERVICES);
  return {
    name: preset.doctor.name,
    specialty: preset.doctor.specialty,
    brand: preset.practice.brandLine ?? preset.doctor.specialty,
    practice: preset.practice.name ?? preset.doctor.name,
    placeEl: address ? joined([address.area, address.city]) : "",
    placeEn: address ? joined([address.areaEn, address.cityEn]) : "",
    cityEl: address?.city ?? "",
    cityEn: address?.cityEn ?? "",
    servicesEl: joined(named.map((service) => service.name.el)),
    servicesEn: joined(named.map((service) => englishOf(service.name))),
  };
}

function pageOf(doc: Record<string, unknown>, slug: string): Record<string, unknown> | null {
  const pages = Array.isArray(doc.pages) ? doc.pages : [];
  const page = pages.find((candidate) => isRecord(candidate) && candidate.slug === slug);
  return isRecord(page) ? page : null;
}

/** Write `title` and/or `description` (each `{el, en}`, or `null` to keep) into the page's SEO settings. */
function setSeo(doc: Record<string, unknown>, slug: string, title: PresetText | null, description: PresetText | null): void {
  const page = pageOf(doc, slug);
  if (!page || !isRecord(page.seo)) return;
  if (title) page.seo.title = { el: title.el, en: title.en };
  if (description) page.seo.description = { el: description.el, en: description.en };
}

function homeTexts(facts: TextFacts): { title: PresetText | null; description: PresetText | null } {
  const { name, specialty, brand } = facts;
  const title = name && specialty ? { el: withPlace(`${name.el} – ${specialty.el}`, facts.cityEl), en: withPlace(`${englishOf(name)} – ${englishOf(specialty)}`, facts.cityEn) } : null;
  if (!brand) return { title, description: null };
  const servicesEl = facts.servicesEl ? `: ${facts.servicesEl}` : "";
  const servicesEn = facts.servicesEn ? `: ${facts.servicesEn}` : "";
  const description = {
    el: `${withPlace(brand.el, facts.placeEl)}${servicesEl}. ${BOOK_EL}`,
    en: `${withPlace(englishOf(brand), facts.placeEn)}${servicesEn}. ${BOOK_EN}`,
  };
  return { title, description };
}

function aboutTexts(facts: TextFacts): { title: PresetText | null; description: PresetText | null } {
  const { name, specialty } = facts;
  if (!name) return { title: null, description: null };
  const title = { el: `Βιογραφικό – ${name.el}`, en: `Biography – ${englishOf(name)}` };
  if (!specialty) return { title, description: null };
  const description = {
    el: `Βιογραφικό, σπουδές και επαγγελματική εμπειρία: ${withPlace(`${name.el}, ${specialty.el}`, facts.placeEl)}.`,
    en: `Biography, education and professional experience: ${englishOf(name)}, ${englishOf(specialty)}.`,
  };
  return { title, description };
}

function servicesTexts(facts: TextFacts): { title: PresetText | null; description: PresetText | null } {
  const { practice } = facts;
  if (!practice) return { title: null, description: null };
  const title = { el: `Υπηρεσίες – ${practice.el}`, en: `Services – ${englishOf(practice)}` };
  if (!facts.servicesEl) return { title, description: null };
  const description = {
    el: `Οι υπηρεσίες ${practiceGenitive(practice.el)}: ${facts.servicesEl}. ${BOOK_EL}`,
    en: `The services of ${englishOf(practice)}: ${facts.servicesEn}. ${BOOK_EN}`,
  };
  return { title, description };
}

/** The footer's line under the name: the practice's line and its place. */
function fillFooterBlurb(doc: Record<string, unknown>, facts: TextFacts): void {
  const site = isRecord(doc.site) ? doc.site : null;
  const footer = site && isRecord(site.footer) ? site.footer : null;
  if (!footer || !facts.brand) return;
  footer.blurb = { el: `${withPlace(facts.brand.el, facts.placeEl)}.`, en: `${withPlace(englishOf(facts.brand), facts.placeEn)}.` };
}

/** The biography: the text of every «Ο ιατρός» section (`about-doctor`). */
function fillBio(doc: Record<string, unknown>, bio: PresetText | null): void {
  if (!bio) return;
  const pages = Array.isArray(doc.pages) ? doc.pages : [];
  for (const page of pages) {
    const sections = isRecord(page) && Array.isArray(page.sections) ? page.sections : [];
    for (const section of sections) {
      if (!isRecord(section) || section.type !== "about-doctor" || !isRecord(section.props)) continue;
      section.props.body = { el: bio.el, en: englishOf(bio) };
    }
  }
}

/** Every text this module writes, into `doc` (a copy of the doctor example, its identity already rewritten). */
export function fillClientTexts(doc: Record<string, unknown>, preset: ClientPreset): void {
  const facts = factsOf(preset);
  const home = homeTexts(facts);
  const about = aboutTexts(facts);
  const services = servicesTexts(facts);
  setSeo(doc, "home", home.title, home.description);
  setSeo(doc, "about", about.title, about.description);
  setSeo(doc, "services", services.title, services.description);
  fillFooterBlurb(doc, facts);
  fillBio(doc, preset.doctor.bio);
}
