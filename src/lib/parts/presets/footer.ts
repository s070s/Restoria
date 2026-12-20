import type { ReactNode } from "react";
import type { Brand } from "@/lib/brand";
import type { FooterLayout } from "@/lib/footer-layout";
import { formatRange } from "@/lib/hours";
import type { NavLink } from "@/lib/nav";
import type { ContactFacts, LegalIdentity } from "@/lib/readers";
import { phoneDisplay, phoneHref } from "@/lib/shop-pure";
import { FOOTER_ADDRESS_ROW, FOOTER_HOURS_COLUMN, FOOTER_PHONE_ROW, footerContactColumnRule } from "@/lib/site-chrome";
import { softTintClass } from "@/lib/soft-tints";
import * as look from "../frame-recipes";
import type { PresetTree, Recipe } from "../recipes";
import type { Part } from "../schema";
import type { PartIcon } from "../tokens";
import type { RecipeMap } from "./shared";

/*
 * The footer as a preset (plan 43, Owner decision D7 b): the same props `Footer` takes, drawn by the part renderer byte
 * for byte like `Footer` (`chrome-equivalence.test.ts` proves it). `PresetFooter` draws it; the site does not yet.
 * Every child keeps its old place and every box its old children's shape (`onlyChild`), so the newsletter form's
 * `useId` stays put: a piece the footer leaves out is a part that is not shown, as the old `cond ? … : null` was.
 */

/** The footer's messages for the page's language, read once by `Footer`. */
export interface FooterMessages {
  hoursTitle: string;
  contactTitle: string;
  pagesTitle: string;
  /** The landmark name of the link row of the pages flagged for the footer. */
  linksTitle: string;
  legalTitle: string;
  closed: string;
  vat: string;
  doy: string;
  gemi: string;
  registryNumber: string;
  /** Each day's name by its key (`days.mon`…). */
  days: Readonly<Record<string, string>>;
  /** «Τελευταία ενημέρωση: …», when the site shows it. */
  updated: string | null;
  /** «{area}, {city}», when the site shows it. */
  madeIn: string | null;
  /** The call button's words, «Μεγάλο όνομα» only. */
  call?: string;
}

/** Today's client components the footer places as they are, and its three glyphs as it drew them. */
interface FooterIslands {
  social: ReactNode;
  newsletterForm: ReactNode;
  /** UXF-39: the footer's columns inside the client gate that picks, per page, the columns with or without the newsletter; absent, the columns are drawn as usual. */
  columnsGate?: ReactNode;
  copyright: ReactNode;
  /** The cookie-settings control; absent on a site without analytics, and then no part is placed for it. */
  cookieSettings?: ReactNode;
  /** UXF2-B6-C: the link to the same page in the other language, after the legal links; absent on a one-language
   *  site. A plain link, so it also serves a visitor without JavaScript (no second copy in the `<noscript>` row). */
  languageLink?: ReactNode;
  phoneIcon: ReactNode;
  mailIcon: ReactNode;
  addressIcon: ReactNode;
}

/** What the footer reads (its props come from `SiteShell`, see `FooterProps`). */
export interface FooterInput {
  brand: Brand;
  blurb: string;
  newsletter: { title: string; body: string } | null;
  legalIdentity: LegalIdentity | null;
  contact: ContactFacts;
  email?: string | null;
  /** Whether the social row under the contact rows draws any circle (`socialLinkItems`); absent = it does. */
  hasSocialLinks?: boolean;
  registry?: { number: string | null; association: string | null } | null;
  legalLinks: readonly NavLink[];
  footerLinks?: readonly NavLink[];
  mainLinks?: readonly NavLink[];
  messages: FooterMessages;
  islands: FooterIslands;
  /** «Μεγάλο όνομα» (RS-UI-V07); absent or "columns" = the columns footer. */
  layout?: FooterLayout;
}

/** A part the preset keeps in its place but does not draw. */
const NOT_SHOWN = { style: { hidden: true } } as const;

/** A box drawn as the old element; one child alone, as the old JSX held it, unless the recipe says a mapped list. */
function box(id: string, recipe: Recipe, children: Part[], recipes: RecipeMap, shown = true): Part {
  recipes[id] = { onlyChild: true, ...recipe };
  return { id, kind: "box", children, ...(shown ? {} : NOT_SHOWN) };
}

/** A call or e-mail row's link: the old `<a href class>` (`ActionLink` draws a `tel:` or `mailto:` link so). */
function linkBox(id: string, href: string, children: Part[], recipes: RecipeMap): Part {
  recipes[id] = { className: look.FOOTER_CONTACT_LINK_CLASS, tag: "a" };
  return { id, kind: "box", props: { link: { type: "link", href } }, children };
}

/** A text drawn as the old element ("fragment": its words alone; a title: a heading of the recipe's level). */
function text(id: string, words: string, recipe: Recipe, recipes: RecipeMap, shown = true): Part {
  recipes[id] = recipe;
  const role = recipe.level ? "title" : "paragraph";
  return { id, kind: "text", props: { role, text: words }, ...(shown ? {} : NOT_SHOWN) };
}

/** A column's small gold label, an `<h2>`. */
function label(id: string, words: string, recipes: RecipeMap, shown = true): Part {
  return text(id, words, { className: look.FOOTER_COLUMN_LABEL_CLASS, level: "h2" }, recipes, shown);
}

/** Words alone, with no element of their own. */
function words(id: string, value: string, recipes: RecipeMap, shown = true): Part {
  return text(id, value, { className: "", tag: "fragment" }, recipes, shown);
}

/** An icon part whose picture the footer hands in (`frame-drawing.tsx` draws only that glyph, not the icon list). */
function glyph(id: string, icon: PartIcon, node: ReactNode, recipes: RecipeMap): Part {
  recipes[id] = { className: "", tag: "fragment", component: node };
  return { id, kind: "icon", props: { icon } };
}

/** Today's client component, in its old place. */
function island(id: string, node: ReactNode, recipes: RecipeMap): Part {
  recipes[id] = { className: "", component: node };
  return { id, kind: "box" };
}

/** The pieces of a line, joined by « · », leaving out the empty ones. */
function joinedLine(pieces: ReadonlyArray<string | null>): string {
  return pieces.filter((piece): piece is string => Boolean(piece)).join(" · ");
}

/** The legal identity line: name · ΑΦΜ … · ΔΟΥ … · ΓΕΜΗ … · address; "" with none set. */
function legalIdentityLine(identity: LegalIdentity | null, messages: FooterMessages): string {
  if (!identity) return "";
  return joinedLine([
    identity.legalName,
    identity.vatNumber ? `${messages.vat} ${identity.vatNumber}` : null,
    identity.doy ? `${messages.doy} ${identity.doy}` : null,
    identity.gemi ? `${messages.gemi} ${identity.gemi}` : null,
    identity.registeredAddress,
  ]);
}

/** «Αρ. Μητρώου ΠΙΣ-12345 · Ιατρικός Σύλλογος Αθηνών», or whichever of the two exists. */
function registryLine(registry: FooterInput["registry"], messages: FooterMessages): string {
  if (!registry) return "";
  return joinedLine([registry.number ? `${messages.registryNumber} ${registry.number}` : null, registry.association]);
}

/** The brand line over the name, the name, the short text. */
function brandColumn({ brand, blurb }: FooterInput, recipes: RecipeMap): Part {
  const nameClass = brand.brandLine ? look.FOOTER_WORDMARK_UNDER_LINE_CLASS : look.FOOTER_WORDMARK_CLASS;
  return box("footer-brand", { className: "min-w-0" }, [
    text("footer-brand-line", brand.brandLine, { className: look.FOOTER_COLUMN_LABEL_CLASS }, recipes, Boolean(brand.brandLine)),
    text("footer-wordmark", brand.wordmark, { className: nameClass }, recipes),
    text("footer-blurb", blurb, { className: look.FOOTER_BLURB_CLASS }, recipes, Boolean(blurb)),
  ], recipes);
}

/** A day's times: its ranges, each whole, separated by «, »; or the closed word. */
function dayTimes(day: ContactFacts["hours"][number], messages: FooterMessages, recipes: RecipeMap): Part {
  const id = `footer-day-${day.day}-times`;
  // A day ticked open but with no hours (a draft in the editor's preview) reads closed, as a saved one does.
  const showsHours = day.open && day.ranges.length > 0;
  if (!showsHours) return box(id, { className: look.FOOTER_DAY_CLOSED_CLASS, tag: "span" }, [words(`${id}-closed`, messages.closed, recipes)], recipes);
  const ranges = day.ranges.map((range, index) =>
    box(`${id}-${index}`, { className: "", tag: "fragment" }, [
      words(`${id}-${index}-comma`, ", ", recipes, index > 0),
      text(`${id}-${index}-range`, formatRange(range), { className: look.FOOTER_RANGE_CLASS, tag: "span" }, recipes),
    ], recipes),
  );
  // The old footer drew the ranges as one mapped list inside the span.
  return box(id, { className: look.FOOTER_DAY_TIMES_CLASS, tag: "span" }, [box(`${id}-ranges`, { className: "", tag: "fragment", onlyChild: false }, ranges, recipes)], recipes);
}

/** The week from Monday, one row per day. */
function hoursColumn({ contact, messages }: FooterInput, recipes: RecipeMap): Part {
  // No hours entered: the column is left out (and the grid has one column fewer, `footerPreset`).
  // Start the week on Monday for display.
  const week = [...contact.hours.slice(1), contact.hours[0]];
  const days = week.map((day) =>
    box(`footer-day-${day.day}`, { className: look.FOOTER_DAY_CLASS, tag: "li" }, [
      text(`footer-day-${day.day}-name`, messages.days[day.day], { className: look.FOOTER_DAY_NAME_CLASS, tag: "span" }, recipes),
      dayTimes(day, messages, recipes),
    ], recipes),
  );
  return box("footer-hours", { className: `${FOOTER_HOURS_COLUMN} min-w-0`, attributes: { "data-footer-hours": "", className: "" } }, [
    label("footer-hours-title", messages.hoursTitle, recipes),
    box("footer-hours-list", { className: look.FOOTER_HOURS_LIST_CLASS, tag: "ul", onlyChild: false }, days, recipes),
  ], recipes, contact.hasHours);
}

/** The call, e-mail and address rows, then the social circles. */
function contactColumn({ contact, email, hasSocialLinks = true, messages, islands }: FooterInput, recipes: RecipeMap): Part {
  const phoneRow = box("footer-phone", { className: FOOTER_PHONE_ROW, tag: "li" }, [
    linkBox("footer-phone-link", phoneHref(contact), [
      glyph("footer-phone-icon", "lucide:phone", islands.phoneIcon, recipes),
      words("footer-phone-number", phoneDisplay(contact), recipes),
    ], recipes),
  ], recipes, contact.phone.trim() !== "");
  const emailRow = box("footer-email", { className: "", tag: "li" }, [
    linkBox("footer-email-link", `mailto:${email ?? ""}`, [
      glyph("footer-email-icon", "lucide:mail", islands.mailIcon, recipes),
      text("footer-email-address", email ?? "", { className: look.FOOTER_EMAIL_CLASS, tag: "span" }, recipes),
    ], recipes),
  ], recipes, Boolean(email));
  const { street, zip, area } = contact.address;
  const hasStreet = street.trim() !== "";
  const hasZip = zip.trim() !== "";
  const hasArea = area.trim() !== "";
  recipes["footer-address-break"] = { className: "", tag: "br" };
  // The break and the space between the zip and the area are drawn only between two parts that exist; an address with
  // none of its three parts leaves the whole row (and its pin) out, as the phone and e-mail rows do.
  const addressRow = box("footer-address", { className: `${look.FOOTER_ADDRESS_CLASS} ${FOOTER_ADDRESS_ROW}`, tag: "li" }, [
    glyph("footer-address-icon", "lucide:map-pin", islands.addressIcon, recipes),
    box("footer-address-lines", { className: "min-w-0", tag: "span" }, [
      words("footer-street", street, recipes),
      { id: "footer-address-break", kind: "divider", ...(hasStreet && (hasZip || hasArea) ? {} : NOT_SHOWN) },
      words("footer-zip", zip, recipes),
      words("footer-zip-space", " ", recipes, hasZip && hasArea),
      words("footer-area", area, recipes),
    ], recipes),
  ], recipes, hasStreet || hasZip || hasArea);
  // With no e-mail and no social row, the rows a contact page hides are all the column has: it hides with them.
  const keepsRowsOfItsOwn = Boolean(email) || hasSocialLinks;
  const columnRule = keepsRowsOfItsOwn ? "" : footerContactColumnRule(contact.phone.trim() !== "", hasStreet || hasZip || hasArea);
  return box("footer-contact", { className: `${columnRule} min-w-0`.trim() }, [
    label("footer-contact-title", messages.contactTitle, recipes),
    box("footer-contact-list", { className: look.FOOTER_CONTACT_LIST_CLASS, tag: "ul" }, [phoneRow, emailRow, addressRow], recipes),
    island("footer-social", islands.social, recipes),
  ], recipes, keepsRowsOfItsOwn || contact.phone.trim() !== "" || hasStreet || hasZip || hasArea);
}

/** The newsletter's title, text and form, when the site has one. */
function newsletterColumn({ newsletter, islands }: FooterInput, recipes: RecipeMap): Part {
  const title = newsletter?.title ?? "";
  const body = newsletter?.body ?? "";
  // An explicit tag: drawn alone (as a tree root) the box would become a <section>, not the <div> it is inside the grid.
  return box("footer-newsletter", { className: "min-w-0", tag: "div" }, [
    label("footer-newsletter-title", title, recipes, Boolean(title)),
    text("footer-newsletter-text", body, { className: look.FOOTER_NEWSLETTER_TEXT_CLASS }, recipes, Boolean(body)),
    box("footer-newsletter-form", { className: look.FOOTER_NEWSLETTER_FORM_CLASS }, [island("footer-newsletter-fields", islands.newsletterForm, recipes)], recipes),
  ], recipes, newsletter !== null);
}

/** The registry, legal identity and «Τελευταία ενημέρωση» lines, when any of them is set. */
function legalLines(input: FooterInput, recipes: RecipeMap): Part {
  const registry = registryLine(input.registry, input.messages);
  const identity = legalIdentityLine(input.legalIdentity, input.messages);
  const updated = input.messages.updated ?? "";
  const lines = box("footer-legal-lines", { className: look.FOOTER_LEGAL_LINES_CLASS }, [
    text("footer-registry", registry, { className: "", attributes: { "data-footer-registry": "" } }, recipes, Boolean(registry)),
    text("footer-legal-identity", identity, { className: "" }, recipes, Boolean(identity)),
    text("footer-updated", updated, { className: "", attributes: { "data-footer-updated": "" } }, recipes, Boolean(updated)),
  ], recipes);
  return box("footer-legal", { className: look.FOOTER_ROW_CLASS }, [lines], recipes, Boolean(registry || identity || updated));
}

/** Links drawn as the site's `Link`, one per page. */
function pageLinks(prefix: string, links: readonly NavLink[], className: string, recipes: RecipeMap): Part[] {
  return links.map((link, index) => text(`${prefix}-${index}`, link.label, { className, tag: "link", attributes: { href: link.href, className: "" } }, recipes));
}

/** The menu's main pages for a visitor without JavaScript (the phone menu cannot open then). */
function noScriptPages({ mainLinks = [], messages }: FooterInput, recipes: RecipeMap): Part {
  const navRecipe: Recipe = { className: look.FOOTER_PAGES_CLASS, tag: "nav", attributes: { className: "", "aria-label": messages.pagesTitle }, onlyChild: false };
  const nav = box("footer-pages", navRecipe, pageLinks("footer-page", mainLinks, look.FOOTER_PAGE_LINK_CLASS, recipes), recipes);
  const row = box("footer-pages-row", { className: look.FOOTER_ROW_CLASS }, [nav], recipes);
  return box("footer-noscript", { className: "", tag: "noscript" }, [row], recipes, mainLinks.length > 0);
}

/** The pages flagged «Και στο υποσέλιδο» as a small link row above the last row; nothing without any. */
function footerPages({ footerLinks = [], messages }: FooterInput, recipes: RecipeMap): Part {
  const navRecipe: Recipe = { className: look.FOOTER_PAGES_CLASS, tag: "nav", attributes: { className: "", "aria-label": messages.linksTitle }, onlyChild: false };
  const nav = box("footer-links", navRecipe, pageLinks("footer-link", footerLinks, look.FOOTER_PAGE_LINK_CLASS, recipes), recipes);
  return box("footer-links-row", { className: look.FOOTER_ROW_CLASS }, [nav], recipes, footerLinks.length > 0);
}

/**
 * The legal pages' links, and after them the link to the other language (UXF2-B6-C) where the site has one. The two
 * share one group, so the last row keeps the items it had: the legal links stay at the row's end on a wide screen
 * instead of moving to its middle. A one-language site gets the legal links alone, as before.
 */
function legalPlace(legalNav: Part, languageLink: ReactNode | undefined, recipes: RecipeMap): Part {
  if (!languageLink) return legalNav;
  const groupRecipe: Recipe = { className: look.FOOTER_LEGAL_ROW_CLASS, onlyChild: false };
  return box("footer-legal-group", groupRecipe, [legalNav, island("footer-language-link", languageLink, recipes)], recipes);
}

/** Copyright, the legal pages, the place. */
function bottomRow({ legalLinks, messages, islands }: FooterInput, recipes: RecipeMap): Part {
  const navRecipe: Recipe = { className: look.FOOTER_LEGAL_ROW_CLASS, tag: "nav", attributes: { className: "", "aria-label": messages.legalTitle }, onlyChild: false };
  const legalNav = box("footer-legal-nav", navRecipe, pageLinks("footer-legal-link", legalLinks, look.FOOTER_LEGAL_PAGE_CLASS, recipes), recipes, legalLinks.length > 0);
  const row = box("footer-bottom-row", { className: look.FOOTER_BOTTOM_CLASS }, [
    island("footer-copyright", islands.copyright, recipes),
    legalPlace(legalNav, islands.languageLink, recipes),
    // Placed only when there is one (a part that is not shown would still be a child of the row).
    ...(islands.cookieSettings ? [island("footer-cookie-settings", islands.cookieSettings, recipes)] : []),
    text("footer-made-in", messages.madeIn ?? "", { className: "" }, recipes, messages.madeIn !== null),
  ], recipes);
  return box("footer-bottom", { className: look.FOOTER_ROW_CLASS }, [row], recipes);
}

/**
 * The footer's columns in one grid, the newsletter column counted only when `withNewsletter` (UXF-39: a page that does
 * not draw it gets the grid of a site without one, not an empty last column). The client gate draws it twice, with and
 * without the column, and keeps the one that fits the page.
 */
export function footerColumnsPreset(input: FooterInput, withNewsletter: boolean): PresetTree {
  const recipes: RecipeMap = {};
  const columnInput = { ...input, newsletter: withNewsletter ? input.newsletter : null };
  // The grid follows the columns drawn: brand and contact, plus the hours column and the newsletter when there are any.
  const gridClass = input.layout === "wordmark" ? look.FOOTER_BIG_COLUMNS_CLASS : footerColumnsGridClass(columnInput);
  const tree = columnsBox(columnInput, recipes, gridClass);
  return { tree, recipes };
}

/** The grid class for the columns the input draws. */
function footerColumnsGridClass(input: FooterInput): string {
  const hasNewsletter = Boolean(input.newsletter);
  if (input.contact.hasHours) return hasNewsletter ? look.FOOTER_GRID_CLASS.fourColumns : look.FOOTER_GRID_CLASS.threeColumns;
  return hasNewsletter ? look.FOOTER_GRID_NO_HOURS_CLASS.threeColumns : look.FOOTER_GRID_NO_HOURS_CLASS.twoColumns;
}

/** The columns box; a tag is given so that the box is the same `div` whether it is the root of its own tree or not. */
function columnsBox(input: FooterInput, recipes: RecipeMap, gridClass: string): Part {
  return box("footer-columns", { className: gridClass, tag: "div" }, [
    // «Μεγάλο όνομα» draws the brand's words elsewhere: its name large at the foot, its short text as the lead line.
    ...(input.layout === "wordmark" ? [] : [brandColumn(input, recipes)]),
    hoursColumn(input, recipes),
    contactColumn(input, recipes),
    newsletterColumn(input, recipes),
  ], recipes);
}

/** The columns, or the client gate that picks the set with or without the newsletter for the page shown. */
function columnsPlace(input: FooterInput, recipes: RecipeMap, gridClass: string): Part {
  return input.islands.columnsGate ? island("footer-columns-gate", input.islands.columnsGate, recipes) : columnsBox(input, recipes, gridClass);
}

/** «Μεγάλο όνομα»'s lead: the short line and a button that calls the office, each only when there is something to show. */
function bigLead({ blurb, contact, messages }: FooterInput, recipes: RecipeMap): Part {
  const children: Part[] = [];
  if (blurb) children.push(text("footer-blurb", blurb, { className: look.FOOTER_BIG_BLURB_CLASS }, recipes));
  if (messages.call && contact.phone.trim() !== "") {
    recipes["footer-call"] = { className: look.FOOTER_BIG_CALL_BUTTON_CLASS, tag: "a" };
    const label = words("footer-call-words", messages.call, recipes);
    children.push({ id: "footer-call", kind: "box", props: { link: { type: "link", href: phoneHref(contact) } }, children: [label] });
  }
  return box("footer-lead", { className: look.FOOTER_BIG_LEAD_CLASS, tag: "div", onlyChild: false }, children, recipes);
}

/** The office's name very large on a soft tint, the footer's last thing. Read aloud too: no brand column names the office. */
function bigName({ brand }: FooterInput, recipes: RecipeMap): Part {
  const name = text("footer-big-name-text", brand.wordmark, { className: look.footerBigNameClass(brand.wordmark) }, recipes);
  return box("footer-big-name", { className: `${look.FOOTER_BIG_NAME_BAND_CLASS} ${softTintClass(0)}`, tag: "div" }, [name], recipes);
}

/** The top of the footer: the columns alone, or «Μεγάλο όνομα»'s lead beside them. */
function footerTop(input: FooterInput, recipes: RecipeMap): Part {
  if (input.layout !== "wordmark") return columnsPlace(input, recipes, footerColumnsGridClass(input));
  const children = [bigLead(input, recipes), columnsPlace(input, recipes, look.FOOTER_BIG_COLUMNS_CLASS)];
  return box("footer-top", { className: look.FOOTER_BIG_TOP_CLASS, tag: "div" }, children, recipes);
}

/** The footer as a part tree: the columns, the legal lines, the no-JavaScript pages, the last row (and, «Μεγάλο όνομα», the name). */
export function footerPreset(input: FooterInput): PresetTree {
  const recipes: RecipeMap = {};
  const tree = box("footer", { className: look.FOOTER_CLASS, tag: "footer" }, [
    footerTop(input, recipes),
    legalLines(input, recipes),
    noScriptPages(input, recipes),
    footerPages(input, recipes),
    bottomRow(input, recipes),
    ...(input.layout === "wordmark" ? [bigName(input, recipes)] : []),
  ], recipes);
  return { tree, recipes };
}
