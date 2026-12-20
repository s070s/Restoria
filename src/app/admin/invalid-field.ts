import { sectionName } from "@/lib/editor-crumbs";
import { weekdayLabel } from "@/lib/hours-edit";
import { pageLabel } from "@/lib/page-labels";
import type { Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";
import type { Locale } from "@/lib/types";
import { ui } from "@/lib/ui-text";
import { SITE_GROUP_LABELS, type SiteGroup } from "./editor-context";
import { outlineLabel } from "./outline";

/**
 * Where the field a refused save names lives in the editor (audit 37, B-3): the server answers a value it cannot
 * accept with the field's path (`pages.2.sections.0.props.items.1.href`, `presence.facebook`); the save line then
 * says, in plain Greek, which section or group of the editor holds it, and offers «Μετάβαση».
 */

/** Where «Μετάβαση» goes. */
export type InvalidFieldTarget =
  | { kind: "section"; slug: string; key: string; field?: string }
  /** `field`: the label path of one of the page's own settings (`pages.seo.description.el`), so its input takes the focus. */
  | { kind: "page"; slug: string; name: string; field?: string }
  /** `field`: the refused field's document path, so the input itself takes the focus (`siteFieldTarget`). */
  | { kind: "site-group"; group: SiteGroup; field?: string }
  | { kind: "tab"; tab: "pages" | "style" | "forms" }
  | { kind: "block"; id: string };

interface InvalidFieldPlace {
  /** «στην ενότητα «2. Χάρτης» της σελίδας «Αρχική»» — completes «Βρίσκεται …». */
  where: string;
  target: InvalidFieldTarget;
}

/** The Ιστότοπος group that edits each top-level part of the document (and `site.*`'s own parts). */
const GROUP_OF_KEY: Readonly<Record<string, SiteGroup>> = {
  identity: "identity",
  contact: "contact",
  rating: "rating",
  practice: "practice",
  announcement: "announcement",
  presence: "presence",
  redirects: "advanced",
};
const GROUP_OF_SITE_PART: Readonly<Record<string, SiteGroup>> = {
  header: "chrome",
  footer: "chrome",
  easyUse: "chrome",
  mobileBar: "mobileBar",
  notFound: "advanced",
};

/**
 * The query parameter of a link that opens the editor at one field (`?field=pages.1.sections.0.props.body.el`,
 * written by the control plane's `editorFieldUrl`, plan 39 task 2a): the dashboard's «Μετάβαση» links.
 */
export const LINKED_FIELD_PARAM = "field";

/** The field path a page address names (`?field=a.0.b`, positions as numbers), or `null`. */
export function linkedFieldPath(search: string): (string | number)[] | null {
  const value = new URLSearchParams(search).get(LINKED_FIELD_PARAM);
  if (!value || !value.trim()) return null;
  return value.split(".").map((part) => (/^\d+$/.test(part) ? Number(part) : part));
}

/** The parts of `integrations` the Φόρμες tab edits: the delivery switch and recipient, the newsletter's list and template, the spam check (UXF-34). */
const FORMS_TAB_INTEGRATIONS: ReadonlySet<unknown> = new Set(["formDelivery", "brevo", "turnstile"]);

function formsPlace(): InvalidFieldPlace {
  return { where: ui("στις «Ρυθμίσεις ιστότοπου» → «Φόρμες»"), target: { kind: "tab", tab: "forms" } };
}

/** The place in the editor of the field at `path` in `content`, or `null` when it is not one the editor shows. */
export function invalidFieldPlace(content: Content, path: readonly (string | number)[], locale: Locale): InvalidFieldPlace | null {
  const [head, second, third, fourth, fifth, sixth] = path;
  if (head === "pages") return pagePlace(content, second, third, fourth, fifth, sixth, locale);
  if (head === "theme") return { where: ui("στις «Ρυθμίσεις ιστότοπου» → «Στυλ»"), target: { kind: "tab", tab: "style" } };
  if (head === "forms" || (head === "integrations" && FORMS_TAB_INTEGRATIONS.has(second))) return formsPlace();
  if (head === "unassigned") return { where: ui("στις ενότητες «Χωρίς θέση» της λίστας «Ενότητες»"), target: { kind: "tab", tab: "pages" } };
  if (head === "blocks" && typeof second === "string" && second in content.blocks) {
    return { where: ui("στην κοινή ενότητα «{name}», στις «Ρυθμίσεις ιστότοπου» → «Κοινές ενότητες»", { name: second }), target: { kind: "block", id: second } };
  }
  // The social links are `contact.socials` in the document, and live in «Διαδίκτυο» (UX-027).
  const group =
    head === "contact" && second === "socials"
      ? "presence"
      : head === "site" && typeof second === "string"
        ? GROUP_OF_SITE_PART[second]
        : typeof head === "string"
          ? GROUP_OF_KEY[head]
          : undefined;
  if (!group) return null;
  const where = ui("στις «Ρυθμίσεις ιστότοπου», κάρτα «{group}»{detail}", {
    group: ui(SITE_GROUP_LABELS[group]),
    detail: hoursDetail(content, path),
  });
  return { where, target: { kind: "site-group", group, field: path.join(".") } };
}

/** «, στο ωράριο «Σάββατο», ώρες 2» for a time of `contact.hours.<day>.ranges.<range>`, else nothing: which day and range. */
function hoursDetail(content: Content, path: readonly (string | number)[]): string {
  const [head, second, dayIndex, third, rangeIndex] = path;
  if (head !== "contact" || second !== "hours" || typeof dayIndex !== "number") return "";
  const day = content.contact.hours[dayIndex];
  if (!day) return "";
  const range = third === "ranges" && typeof rangeIndex === "number" ? ui(", ώρες {number}", { number: rangeIndex + 1 }) : "";
  return ui(", στο ωράριο «{day}»{range}", { day: weekdayLabel(day.day), range });
}

function pagePlace(
  content: Content,
  pageIndex: unknown,
  part: unknown,
  sectionIndex: unknown,
  sectionPart: unknown,
  field: unknown,
  locale: Locale,
): InvalidFieldPlace | null {
  const page = typeof pageIndex === "number" ? content.pages[pageIndex] : undefined;
  if (!page) return null;
  const name = pageLabel(page);
  const entry = part === "sections" && typeof sectionIndex === "number" ? page.sections[sectionIndex] : undefined;
  if (!entry || typeof sectionIndex !== "number") {
    // A field of the page's own settings (`seo.description.el`): labelled `pages.seo.description.el`, without the index.
    const settingParts = [part, sectionIndex, sectionPart, field].filter((piece) => typeof piece === "string");
    const setting = part !== "sections" && settingParts.length > 0 ? ["pages", ...settingParts].join(".") : undefined;
    const target: InvalidFieldTarget = { kind: "page", slug: page.slug, name, ...(setting ? { field: setting } : {}) };
    return { where: ui("στις ρυθμίσεις της σελίδας «{name}»", { name }), target };
  }
  const section = sectionName(sectionIndex, outlineLabel(entry, locale, content.blocks));
  const target: InvalidFieldTarget = { kind: "section", slug: page.slug, key: sectionKey(entry) };
  if (sectionPart === "props" && typeof field === "string") target.field = field;
  const where = ui("στην ενότητα «{section}» της σελίδας «{name}»", { section, name });
  return { where, target };
}
