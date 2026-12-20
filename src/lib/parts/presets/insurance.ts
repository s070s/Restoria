import { isChipStyle, type InsuranceStyle } from "@/lib/insurance-style";
import type { SectionSizing } from "@/lib/section-size";
import {
  FEES_BOX_CLASS,
  FEES_CAPTION_CLASS,
  FEES_CAPTION_HIDDEN_CLASS,
  FEES_HEAD_PRICE_CLASS,
  FEES_HEAD_ROW_CLASS,
  FEES_HEAD_SERVICE_CLASS,
  FEES_NOTE_CLASS,
  FEES_PRICE_CLASS,
  FEES_ROW_CLASS,
  FEES_SERVICE_CLASS,
  FEES_TABLE_CLASS,
  INSURANCE_SECTION_CLASS,
  INSURANCE_STRIP_BUTTON_CLASS,
  INSURANCE_STRIP_NAMES_CLASS,
  INSURANCE_STRIP_ROW_CLASS,
  INSURANCE_STRIP_SECTION_CLASS,
  INSURANCE_STRIP_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText, wordsPart } from "./inline-parts";
import { chipListBox, outlineLinkButton, sectionHeadingBox, sizeScopeBox, type RecipeMap } from "./shared";

/*
 * `insurance` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the heading over the accepted insurers as
 * chips or a checklist, then the optional fees table, drawn by the part renderer byte for byte like the section's old
 * markup (`parts-equivalence.test.ts` proves it). The `strip` look (RS-UI-S03) is one slim row instead: the title, the
 * names and one button, then the fees table as before.
 */

/** One row of the fees table, already in the visitor's language (`insuranceFees`). */
export interface InsuranceFee {
  service: string;
  price: string;
}

/** What the section reads: the practice's insurers, its props, and its `insurance.*` messages. */
interface InsuranceInput {
  names: readonly string[];
  kicker?: string;
  title?: string;
  style: InsuranceStyle;
  /** 'strip' only: the row's button (RS-UI-S03); both or none. */
  linkLabel?: string;
  linkHref?: string;
  size: SectionSizing | null;
  fees: InsuranceFee[];
  feesTitle?: string;
  feesNote?: string;
  messages: { kicker: string; title: string; feesTitle: string; service: string; price: string };
}

/** A text cell of the fees table. */
function cell(id: string, words: string): Part {
  return { id, kind: "text", props: { role: "paragraph", text: words } };
}

/**
 * The fees table: a caption, a «Υπηρεσία / Τιμή» header row, one row per service, the note under it. When the
 * section's own heading already says the caption (`captionIsHeading`), the caption stays for screen readers only.
 */
function feesBox(input: InsuranceInput, title: string, captionIsHeading: boolean, recipes: RecipeMap): Part {
  const rows: Part[] = input.fees.map((fee, index) => {
    const id = `fees-row-${index}`;
    recipes[id] = { className: FEES_ROW_CLASS, tag: "tr" };
    recipes[`${id}-service`] = { className: FEES_SERVICE_CLASS, tag: "th", scope: "row" };
    recipes[`${id}-price`] = { className: FEES_PRICE_CLASS, tag: "td" };
    return { id, kind: "box", children: [cell(`${id}-service`, fee.service), cell(`${id}-price`, fee.price)] };
  });
  Object.assign(recipes, {
    fees: FEES_BOX_CLASS,
    "fees-table": { className: FEES_TABLE_CLASS, tag: "table" },
    "fees-caption": { className: captionIsHeading ? FEES_CAPTION_HIDDEN_CLASS : FEES_CAPTION_CLASS, tag: "caption" },
    "fees-head": { className: "", tag: "thead" },
    "fees-head-row": { className: FEES_HEAD_ROW_CLASS, tag: "tr" },
    "fees-head-service": { className: FEES_HEAD_SERVICE_CLASS, tag: "th", scope: "col" },
    "fees-head-price": { className: FEES_HEAD_PRICE_CLASS, tag: "th", scope: "col" },
    "fees-body": { className: "", tag: "tbody" },
  });
  const head: Part = {
    id: "fees-head",
    kind: "box",
    children: [{ id: "fees-head-row", kind: "box", children: [cell("fees-head-service", input.messages.service), cell("fees-head-price", input.messages.price)] }],
  };
  const table: Part = { id: "fees-table", kind: "box", children: [cell("fees-caption", title), head, { id: "fees-body", kind: "box", children: rows }] };
  const children: Part[] = [table];
  const note = input.feesNote?.trim();
  if (note) {
    children.push(cell("fees-note", note));
    recipes["fees-note"] = FEES_NOTE_CLASS;
  }
  return { id: "fees", kind: "box", children };
}

/**
 * The strip's row: the title, the insurers as a list of names and the optional button. Names only, never logos: an insurer's
 * logo needs that insurer's permission. On a phone the names scroll sideways, so the list takes the focus and is named by the
 * title (a scrollable region must be reachable by keyboard). The title is drawn at the section's level; the strip has no kicker.
 */
function stripBox(input: InsuranceInput, recipes: RecipeMap): Part {
  const titleWords = input.title || input.messages.title;
  recipes["insurance-strip-title"] = INSURANCE_STRIP_TITLE_CLASS;
  const title: Part = { id: "insurance-strip-title", kind: "text", props: { role: "title", text: titleWords } };
  // A box makes the `<li>`: a text part cannot be one (it would draw a `<p>` straight inside the list).
  const items = input.names.map((name, index) =>
    taggedBox(`insurance-strip-name-${index}`, "li", "", [wordsPart(`insurance-strip-name-${index}-text`, name, recipes)], recipes),
  );
  const names = taggedBox("insurance-strip-names", "ul", INSURANCE_STRIP_NAMES_CLASS, items, recipes);
  recipes["insurance-strip-names"] = { className: INSURANCE_STRIP_NAMES_CLASS, tag: "ul", attributes: { tabIndex: "0", "aria-label": titleWords } };
  const button = outlineLinkButton("insurance-strip-button", input.linkLabel, input.linkHref, INSURANCE_STRIP_BUTTON_CLASS, recipes);
  return taggedBox("insurance-strip", "div", INSURANCE_STRIP_ROW_CLASS, button ? [title, names, button] : [title, names], recipes);
}

/** The strip look with insurers: the row, then the fees table as in the other looks. */
function stripPreset(input: InsuranceInput, tableTitle: string): PresetTree {
  const recipes: RecipeMap = { insurance: INSURANCE_STRIP_SECTION_CLASS };
  const children = [stripBox(input, recipes)];
  if (input.fees.length > 0) children.push(feesBox(input, tableTitle, false, recipes));
  return { tree: { id: "insurance", kind: "box", children }, recipes };
}

/**
 * The section as a part tree, or null with no insurer and no fee (a private-only practice omits it). With fees and no
 * insurer the heading is the fees title alone: an insurance heading over a price list would claim what the practice
 * never confirmed.
 */
export function insurancePreset(input: InsuranceInput): PresetTree | null {
  const { names, fees, messages } = input;
  if (names.length === 0 && fees.length === 0) return null;
  const tableTitle = input.feesTitle?.trim() || messages.feesTitle;
  const feesOnly = names.length === 0;
  // A strip with no names has no row to draw: it takes the fees-only path of the chips.
  if (input.style === "strip" && !feesOnly) return stripPreset(input, tableTitle);
  const heading = feesOnly ? { title: tableTitle } : { kicker: input.kicker || messages.kicker, title: input.title || messages.title };
  const recipes: RecipeMap = { insurance: INSURANCE_SECTION_CLASS };
  const list = chipListBox("insurance-list", names, isChipStyle(input.style) ? input.style : "chips", recipes);
  const children: Part[] = [sectionHeadingBox("insurance-heading", heading, recipes), sizeScopeBox("insurance-size", input.size, list ? [list] : [], recipes)];
  if (fees.length > 0) children.push(feesBox(input, tableTitle, feesOnly, recipes));
  return { tree: { id: "insurance", kind: "box", children }, recipes };
}
