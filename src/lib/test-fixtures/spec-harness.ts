import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EditorContext, type EditorContextValue } from "@/app/admin/editor-context";
import { LocaleProvider } from "@/app/admin/locale-context";
import { createReaders } from "@/lib/readers";
import { parseContent, type Content } from "@/lib/schema";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * What the field-spec and editor tests share (`section-editors.test.ts`, `spec-editor.test.ts`,
 * `doctor-specs.test.ts`, `shared-specs.test.ts`, and the tests of the editor's
 * tabs and forms: `pages-tab`, `site-tab`, `data-source-form`, `rating-form`, `site-field-specs`,
 * `redirect-check`, `picker-search`): the walks over a hook-free editor's element tree, the two server renders
 * (an editor form — with the frame's context when it needs one — and a section of the site), the doctor example
 * document, a source file's text, and readers that never depend on the machine. One copy, so a change in how a
 * widget tree is walked or a document is read cannot leave one file behind.
 */

export type Element = ReactElement<Record<string, unknown>>;

/** Every widget `path` (its `editor-labels.el.ts` key) in an element tree: `props.children` only, never a rendered component. */
export function widgetPaths(node: ReactNode, found: string[] = []): string[] {
  if (Array.isArray(node)) {
    node.forEach((child) => widgetPaths(child, found));
    return found;
  }
  if (!isValidElement<{ path?: unknown; children?: ReactNode }>(node)) return found;
  if (typeof node.props.path === "string") found.push(node.props.path);
  widgetPaths(node.props.children, found);
  return found;
}

/** The first element in a tree whose `path` prop is `path` (the widget bound to that label key). */
export function widgetAt(node: ReactNode, path: string): Element | null {
  if (Array.isArray(node)) {
    for (const child of node) {
      const found = widgetAt(child, path);
      if (found) return found;
    }
    return null;
  }
  if (!isValidElement<{ path?: unknown; children?: ReactNode }>(node)) return null;
  if (node.props.path === path) return node as Element;
  return widgetAt(node.props.children, path);
}

/** Every element of a hook-free tree, in document order (`props.children` only, never a rendered component). */
export function elementsOf(node: ReactNode, found: Element[] = []): Element[] {
  if (Array.isArray(node)) {
    node.forEach((child) => elementsOf(child, found));
    return found;
  }
  if (!isValidElement<Record<string, unknown>>(node)) return found;
  found.push(node);
  elementsOf(node.props.children as ReactNode, found);
  return found;
}

/** `LocaleProvider` types `children` as required and `react/no-children-prop` forbids passing it as a prop. */
export const EditorProvider = LocaleProvider as unknown as (props: { children?: ReactNode }) => ReactElement;

/**
 * An editor form (or any admin element) as the server renders it, inside the editor's locale provider — and,
 * with `context`, inside the editor frame's context holding just those values (a tab that calls `useEditor()`).
 */
export function editorHtml(node: ReactNode, context?: Partial<EditorContextValue>): string {
  const inner = context ? createElement(EditorContext.Provider, { value: context as EditorContextValue }, node) : node;
  return renderToStaticMarkup(createElement(EditorProvider, null, inner));
}

/** The document the editor tests read — never the working `content/content.json`, which `use-example` replaces. */
export const DOCTOR_EXAMPLE = "content/examples/doctor.content.json";

/** A document of the repo (path from its root), parsed by the schema. */
export const loadContent = (path: string): Content => parseContent(JSON.parse(readFileSync(resolve(process.cwd(), path), "utf8")));

/** A source file of the repo (path from its root) with LF line ends: for the pins of wiring no node test can press. */
export const sourceText = (path: string): string => readFileSync(resolve(process.cwd(), path), "utf8").replace(/\r\n/g, "\n");

const CATALOGUES = { el, en } as const;

/**
 * A registry element as the site's HTML, under the real message catalogue. With `errors`, a missing message is
 * collected there instead of thrown.
 */
export function siteHtml(node: ReactNode, locale: Locale, errors?: string[]): string {
  // NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
  const intl = {
    locale,
    messages: CATALOGUES[locale],
    timeZone: "Europe/Athens",
    ...(errors ? { onError: (error: Error) => errors.push(error.message) } : {}),
  } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

/** Readers that never consult this machine's generated media dimensions or media index. */
export const fixedReaders = (content: Content) => createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });

/**
 * One element of server-rendered markup, with the query methods the editor's focus resolvers use
 * (`settings-focus.ts`, `data-source.ts`) — so a node test runs the real resolver over the real panel instead of
 * over hand-made stand-ins, which can only answer what their author thought the panel holds.
 */
export interface MarkupNode {
  tag: string;
  attrs: Readonly<Record<string, string>>;
  parent: MarkupNode | null;
  children: MarkupNode[];
  /** The element's text, tags dropped. */
  text: string;
  querySelector(selectors: string): MarkupNode | null;
  querySelectorAll(selectors: string): MarkupNode[];
  /** Whether `other` is this element or inside it. */
  contains(other: MarkupNode | null): boolean;
}

const VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "source", "track", "wbr"]);

const unescapeMarkup = (text: string) =>
  text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

type Test = (node: MarkupNode) => boolean;

/** One compound selector (`input:not([type=hidden])`, `[data-item-index="2"]`, `.list-row`) as a test; anything else throws. */
function compound(selector: string): Test {
  const tests: Test[] = [];
  let rest = selector.trim();
  const take = (pattern: RegExp): RegExpExecArray | null => {
    const match = pattern.exec(rest);
    if (match) rest = rest.slice(match[0].length);
    return match;
  };
  const tag = take(/^[a-zA-Z][\w-]*/);
  if (tag) tests.push((node) => node.tag === tag[0].toLowerCase());
  while (rest !== "") {
    const cls = take(/^\.([\w-]+)/);
    if (cls) {
      tests.push((node) => (node.attrs.class ?? "").split(/\s+/).includes(cls[1]));
      continue;
    }
    const attr = take(/^\[([\w-]+)(?:=(?:"((?:[^"\\]|\\.)*)"|'([^']*)'|([^\]]*)))?\]/);
    if (attr) {
      const [, name, double, single, bare] = attr;
      const value = double !== undefined ? double.replace(/\\(.)/g, "$1") : (single ?? bare);
      tests.push((node) => Object.hasOwn(node.attrs, name) && (value === undefined || node.attrs[name] === value));
      continue;
    }
    const not = take(/^:not\(((?:[^()]|\([^()]*\))*)\)/);
    if (not) {
      const inner = compound(not[1]);
      tests.push((node) => !inner(node));
      continue;
    }
    throw new Error(`parseMarkup: unsupported selector «${selector}»`);
  }
  return (node) => tests.every((test) => test(node));
}

/** Splits a selector list on its top-level commas. */
function selectorList(selectors: string): Test {
  const parts: string[] = [];
  let depth = 0;
  let current = "";
  for (const char of selectors) {
    if (char === "(" || char === "[") depth += 1;
    if (char === ")" || char === "]") depth -= 1;
    if (char === "," && depth === 0) {
      parts.push(current);
      current = "";
    } else {
      current += char;
    }
  }
  parts.push(current);
  const tests = parts.map(compound);
  return (node) => tests.some((test) => test(node));
}

function markupNode(tag: string, attrs: Record<string, string>, parent: MarkupNode | null): MarkupNode {
  const node: MarkupNode = {
    tag,
    attrs,
    parent,
    children: [],
    text: "",
    querySelectorAll(selectors) {
      const test = selectorList(selectors);
      const found: MarkupNode[] = [];
      const walk = (at: MarkupNode) => {
        for (const child of at.children) {
          if (test(child)) found.push(child);
          walk(child);
        }
      };
      walk(node);
      return found;
    },
    querySelector(selectors) {
      return node.querySelectorAll(selectors)[0] ?? null;
    },
    contains(other) {
      for (let at = other; at; at = at.parent) if (at === node) return true;
      return false;
    },
  };
  return node;
}

/**
 * The element tree of `html` as React's server renderer writes it (well-formed, attribute values in double
 * quotes and escaped), under a root that is no element itself. `<style>` and `<script>` blocks are dropped:
 * their text is not markup. The selectors understood are compounds of a tag, `.class`, `[attr]`, `[attr="v"]`
 * and `:not(…)`, in a comma list — what the resolvers ask; a combinator throws rather than answer wrongly.
 */
export function parseMarkup(html: string): MarkupNode {
  const root = markupNode("#root", {}, null);
  const markup = html.replace(/<(style|script)\b[^>]*>[\s\S]*?<\/\1>/g, "").replace(/<!--[\s\S]*?-->/g, "");
  let at = root;
  let last = 0;
  const addText = (text: string) => {
    const plain = unescapeMarkup(text);
    for (let node: MarkupNode | null = at; node; node = node.parent) node.text += plain;
  };
  for (const match of markup.matchAll(/<(\/)?([a-zA-Z][\w-]*)((?:\s+[\w:-]+(?:="[^"]*")?)*)\s*(\/)?>/g)) {
    addText(markup.slice(last, match.index));
    last = match.index + match[0].length;
    const [, closing, name, attrText, selfClosing] = match;
    const tag = name.toLowerCase();
    if (closing) {
      if (at.tag !== tag || !at.parent) throw new Error(`parseMarkup: </${tag}> closes <${at.tag}>`);
      at = at.parent;
      continue;
    }
    const attrs: Record<string, string> = {};
    for (const attr of attrText.matchAll(/([\w:-]+)(?:="([^"]*)")?/g)) attrs[attr[1]] = unescapeMarkup(attr[2] ?? "");
    const node = markupNode(tag, attrs, at);
    at.children.push(node);
    if (!selfClosing && !VOID_TAGS.has(tag)) at = node;
  }
  addText(markup.slice(last));
  if (at !== root) throw new Error(`parseMarkup: <${at.tag}> is never closed`);
  return root;
}
