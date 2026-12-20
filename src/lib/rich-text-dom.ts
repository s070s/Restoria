/**
 * The editor's rich text field (plan 42 phase 1) and the stored Markdown subset (`rich-text.ts`) meet here:
 * `richHtml` draws blocks as the markup the field edits, and `blocksFromDom` reads that markup — or a pasted
 * page's — back as blocks, keeping only what the subset can say (bold, italic, safe links, lists, one
 * sub-heading level, a note, paragraphs and line breaks). Everything else (styles, classes, images, scripts, tables) is
 * left out and only its words are kept.
 *
 * DOM-free on purpose: `blocksFromDom` walks a minimal node shape (`RichDomNode`) that a real DOM node already
 * has, so a node test can hand it plain objects.
 */
import { safeHref } from "@/lib/safe-urls";
import type { RichBlock, RichInline } from "@/lib/rich-text";

/** The parts of a DOM node the walk reads (`Node`/`Element` have them all). */
export interface RichDomNode {
  nodeType: number;
  nodeName: string;
  nodeValue: string | null;
  childNodes: ArrayLike<RichDomNode>;
  getAttribute?: (name: string) => string | null;
}

const ELEMENT_NODE = 1;
const TEXT_NODE = 3;

/** Elements that end the paragraph they are in (and start a new one after them). */
const BLOCK_TAGS: ReadonlySet<string> = new Set([
  "ADDRESS", "ARTICLE", "ASIDE", "DD", "DIV", "DL", "DT", "FIGCAPTION", "FIGURE", "FOOTER", "FORM",
  "HEADER", "HR", "LI", "MAIN", "NAV", "P", "PRE", "SECTION", "TABLE", "TBODY", "TD", "TH", "THEAD", "TR",
]);
const HEADING_TAGS: ReadonlySet<string> = new Set(["H1", "H2", "H3", "H4", "H5", "H6"]);
/** The note («Πληροφορία») as the field draws it. */
const NOTE_TAGS: ReadonlySet<string> = new Set(["BLOCKQUOTE"]);
const LIST_TAGS: ReadonlySet<string> = new Set(["UL", "OL"]);
/** Elements whose content is never text a reader sees. */
const SKIPPED_TAGS: ReadonlySet<string> = new Set([
  "HEAD", "IFRAME", "NOSCRIPT", "OBJECT", "SCRIPT", "STYLE", "SVG", "TEMPLATE", "TITLE",
]);
const BOLD_TAGS: ReadonlySet<string> = new Set(["B", "STRONG"]);
const ITALIC_TAGS: ReadonlySet<string> = new Set(["I", "EM"]);

/** The formatting around a piece of text while walking. */
interface Marks {
  bold: boolean;
  italic: boolean;
  href: string | null;
}

/** One piece of a paragraph's text with its formatting, before it is grouped into nested runs. */
interface Run extends Marks {
  text: string;
}

const NO_MARKS: Marks = { bold: false, italic: false, href: null };

/** A style's say on a property: true, false, or null when it says nothing (`font-weight: 700` -> true). */
function styleSays(style: string, property: "font-weight" | "font-style"): boolean | null {
  // The property must start a declaration: Word's `mso-bidi-font-weight:normal` is not `font-weight`.
  const match = new RegExp(`(?:^|;)\\s*${property}\\s*:\\s*([a-z0-9]+)`, "i").exec(style);
  if (!match) return null;
  const value = match[1].toLowerCase();
  if (property === "font-style") return value === "italic" || value === "oblique";
  return value === "bold" || value === "bolder" || Number(value) >= 600;
}

/** The marks inside `element`: its tag's, then its inline style's (Google Docs wraps all in `<b style="font-weight:normal">`). */
function marksInside(element: RichDomNode, outer: Marks): Marks {
  const tag = element.nodeName.toUpperCase();
  const style = element.getAttribute?.("style") ?? "";
  const boldStyle = styleSays(style, "font-weight");
  const italicStyle = styleSays(style, "font-style");
  const bold = boldStyle ?? (BOLD_TAGS.has(tag) || outer.bold);
  const italic = italicStyle ?? (ITALIC_TAGS.has(tag) || outer.italic);
  const ownHref = tag === "A" ? (safeHref(element.getAttribute?.("href")) ?? null) : null;
  // A link never sits inside another: the outer one wins.
  return { bold, italic, href: outer.href ?? ownHref };
}

/** Runs grouped into nested inlines, a link outermost, then bold, then italic (the stored text's own order). */
function runsToInlines(runs: readonly Run[], layer = 0): RichInline[] {
  if (layer === 3) {
    const text = runs.map((run) => run.text).join("");
    return text === "" ? [] : [{ kind: "text", text }];
  }
  const keyOf = (run: Run): string | null => {
    if (layer === 0) return run.href;
    if (layer === 1) return run.bold ? "bold" : null;
    return run.italic ? "italic" : null;
  };
  const inlines: RichInline[] = [];
  let start = 0;
  while (start < runs.length) {
    const key = keyOf(runs[start]);
    let end = start + 1;
    while (end < runs.length && keyOf(runs[end]) === key) end += 1;
    const children = runsToInlines(runs.slice(start, end), layer + 1);
    if (key === null) inlines.push(...children);
    else if (layer === 0) inlines.push({ kind: "link", href: key, children });
    else inlines.push({ kind: layer === 1 ? "bold" : "italic", children });
    start = end;
  }
  return inlines;
}

/** The runs without the spaces and line breaks at their two ends. */
function trimmedRuns(runs: readonly Run[]): Run[] {
  const trimmed = runs.map((run) => ({ ...run }));
  while (trimmed.length > 0) {
    trimmed[0].text = trimmed[0].text.replace(/^\s+/, "");
    if (trimmed[0].text !== "") break;
    trimmed.shift();
  }
  while (trimmed.length > 0) {
    const last = trimmed[trimmed.length - 1];
    last.text = last.text.replace(/\s+$/, "");
    if (last.text !== "") break;
    trimmed.pop();
  }
  return trimmed;
}

/** Collects the blocks of one walk: the paragraph being filled, and the blocks already finished. */
class BlockCollector {
  readonly blocks: RichBlock[] = [];
  private runs: Run[] = [];

  addText(text: string, marks: Marks): void {
    // Whitespace is one space, as the page shows it: a source line break is no break (`<br>` is), and the
    // no-break spaces a browser types for a run of spaces are spaces.
    const clean = text.replace(/[\s ]+/g, " ");
    if (clean === "") return;
    this.runs.push({ ...marks, text: clean });
  }

  addLineBreak(marks: Marks): void {
    this.runs.push({ ...marks, text: "\n" });
  }

  endParagraph(): void {
    const runs = trimmedRuns(this.runs);
    this.runs = [];
    if (runs.length > 0) this.blocks.push({ kind: "paragraph", inlines: runsToInlines(runs) });
  }

  addBlock(block: RichBlock): void {
    this.endParagraph();
    this.blocks.push(block);
  }
}

/** One element's inline text, as a list item or a heading has it (inner paragraphs joined by a space). */
function inlineContent(element: RichDomNode, marks: Marks): { inlines: RichInline[]; nested: RichInline[][] } {
  const inner = new BlockCollector();
  walkChildren(element, marks, inner);
  inner.endParagraph();
  const inlines: RichInline[] = [];
  const nested: RichInline[][] = [];
  for (const block of inner.blocks) {
    if (block.kind === "bullets" || block.kind === "numbered") {
      nested.push(...block.items);
      continue;
    }
    if (inlines.length > 0) inlines.push({ kind: "text", text: " " });
    inlines.push(...block.inlines);
  }
  return { inlines, nested };
}

/** The items of a `<ul>`/`<ol>`; a list nested in an item adds its items after it (the subset has one level). */
function listItems(list: RichDomNode, marks: Marks): RichInline[][] {
  const items: RichInline[][] = [];
  for (const child of Array.from(list.childNodes)) {
    if (child.nodeType === TEXT_NODE) {
      const text = (child.nodeValue ?? "").trim();
      if (text !== "") items.push([{ kind: "text", text }]);
      continue;
    }
    if (child.nodeType !== ELEMENT_NODE) continue;
    const tag = child.nodeName.toUpperCase();
    if (LIST_TAGS.has(tag)) {
      items.push(...listItems(child, marks));
      continue;
    }
    const { inlines, nested } = inlineContent(child, marksInside(child, marks));
    items.push(inlines, ...nested);
  }
  return items;
}

function listStart(list: RichDomNode): number {
  const start = Number(list.getAttribute?.("start") ?? "1");
  return Number.isInteger(start) && start > 0 ? start : 1;
}

function walkElement(element: RichDomNode, marks: Marks, collector: BlockCollector): void {
  const tag = element.nodeName.toUpperCase();
  if (SKIPPED_TAGS.has(tag)) return;
  if (tag === "BR") {
    collector.addLineBreak(marks);
    return;
  }
  const inside = marksInside(element, marks);
  if (LIST_TAGS.has(tag)) {
    const items = listItems(element, inside);
    collector.addBlock(tag === "OL" ? { kind: "numbered", start: listStart(element), items } : { kind: "bullets", items });
    return;
  }
  if (NOTE_TAGS.has(tag)) {
    // A note is one run of text: a list pasted inside it keeps only its words.
    const { inlines, nested } = inlineContent(element, inside);
    const words = nested.flatMap((item) => [{ kind: "text" as const, text: " " }, ...item]);
    collector.addBlock({ kind: "note", inlines: [...inlines, ...words] });
    return;
  }
  if (HEADING_TAGS.has(tag)) {
    // A heading's own weight is the heading's look, not a bold.
    const { inlines } = inlineContent(element, { ...inside, bold: false });
    collector.addBlock({ kind: "subheading", inlines });
    return;
  }
  const isBlock = BLOCK_TAGS.has(tag);
  if (isBlock) collector.endParagraph();
  walkChildren(element, inside, collector);
  if (isBlock) collector.endParagraph();
}

function walkChildren(parent: RichDomNode, marks: Marks, collector: BlockCollector): void {
  for (const child of Array.from(parent.childNodes)) {
    if (child.nodeType === TEXT_NODE) collector.addText(child.nodeValue ?? "", marks);
    else if (child.nodeType === ELEMENT_NODE) walkElement(child, marks, collector);
  }
}

/** The blocks an element's content says, in the stored subset (see the module note). */
export function blocksFromDom(root: RichDomNode): RichBlock[] {
  const collector = new BlockCollector();
  walkChildren(root, NO_MARKS, collector);
  collector.endParagraph();
  return collector.blocks;
}

// --- drawing blocks as the field's markup ------------------------------------------------------------------

const HTML_ESCAPES: Readonly<Record<string, string>> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" };

function escapeHtml(text: string): string {
  return text.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character]);
}

/** Runs as markup: every text escaped, every link already `safeHref`-checked (and checked again here). */
export function richInlineHtml(inlines: readonly RichInline[]): string {
  return inlines
    .map((inline) => {
      if (inline.kind === "text") return escapeHtml(inline.text).replace(/\n/g, "<br>");
      const inner = richInlineHtml(inline.children);
      if (inline.kind === "bold") return `<strong>${inner}</strong>`;
      if (inline.kind === "italic") return `<em>${inner}</em>`;
      const href = safeHref(inline.href);
      return href === undefined ? inner : `<a href="${escapeHtml(href)}">${inner}</a>`;
    })
    .join("");
}

function itemsHtml(items: readonly RichInline[][]): string {
  return items.map((item) => `<li>${richInlineHtml(item)}</li>`).join("");
}

/** Blocks as the markup the editor's field shows (and a paste inserts). An empty text is one empty paragraph. */
export function richHtml(blocks: readonly RichBlock[]): string {
  if (blocks.length === 0) return "<p><br></p>";
  return blocks
    .map((block) => {
      switch (block.kind) {
        case "paragraph":
          return `<p>${richInlineHtml(block.inlines)}</p>`;
        case "note":
          return `<blockquote>${richInlineHtml(block.inlines)}</blockquote>`;
        case "subheading":
          return `<h3>${richInlineHtml(block.inlines)}</h3>`;
        case "bullets":
          return `<ul>${itemsHtml(block.items)}</ul>`;
        case "numbered":
          return `<ol${block.start === 1 ? "" : ` start="${block.start}"`}>${itemsHtml(block.items)}</ol>`;
      }
    })
    .join("");
}
