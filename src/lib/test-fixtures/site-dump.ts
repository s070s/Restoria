import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { createHash } from "node:crypto";
import { createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Footer } from "@/components/layout/footer";
import { SiteShell } from "@/components/layout/site-shell";
import { SectionRenderer } from "@/components/sections";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * A site's page, drawn two ways for the «a published site does not change» tests (second audit, batch s2-engine-b):
 * - `html`: the whole page (the site's chrome around the page's sections) as static markup;
 * - `tree`: what the server hands the browser as children (the RSC payload's shape): the shell's element tree, with
 *   the two server components that decide most of it (`Footer`, `SectionRenderer`) opened one level, every element as
 *   its type's name, its key and its props, in order, so a Fragment wrapper, an extra `null` child or a split text node
 *   shows.
 *   Limit: a section is opened one level only, so the props of a client component built deeper inside a section's
 *   body (a `Reveal`'s `delay`, say) are seen neither here nor in `html`; a change there needs its own test.
 * The same file runs unchanged on an older revision (a throwaway checkout), whose hashes the tests keep.
 */

type Locale = "el" | "en";

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

function intlProps(locale: Locale) {
  return { locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
}

/** A node under the providers a built page has (router, pathname, messages). */
function underProviders(node: ReactNode, locale: Locale, pathname: string): ReactElement {
  return createElement(
    AppRouterContext.Provider,
    { value: router as never },
    createElement(PathnameContext.Provider, { value: pathname }, createElement(NextIntlClientProvider, intlProps(locale), node)),
  );
}

function typeName(type: unknown): string {
  if (typeof type === "string") return type;
  if (typeof type === "symbol") return type.description ?? "symbol";
  if (typeof type === "function") return type.name || "anonymous";
  const record = type as { displayName?: string; render?: { name?: string }; $$typeof?: symbol } | null;
  return record?.displayName ?? record?.render?.name ?? String(record?.$$typeof?.description);
}

/** A plain, ordered picture of a node: elements by type name, key and props; functions as a marker; `undefined` shown. */
function dump(node: unknown, seen: WeakSet<object> = new WeakSet()): unknown {
  if (node === undefined) return "[undefined]";
  if (typeof node === "function") return "[function]";
  if (typeof node === "symbol") return `[symbol ${node.description}]`;
  if (typeof node === "bigint") return `[bigint ${node}]`;
  if (node === null || typeof node !== "object") return node;
  if (seen.has(node)) return "[cycle]";
  seen.add(node);
  if (Array.isArray(node)) return node.map((entry) => dump(entry, seen));
  if (isValidElement(node)) {
    const element = node as ReactElement<Record<string, unknown>>;
    return { element: typeName(element.type), key: element.key, props: dump(element.props, seen) };
  }
  return Object.fromEntries(Object.entries(node).map(([key, value]) => [key, dump(value, seen)]));
}

/** What a server component returns, got by calling it inside a render (it reads the messages through hooks). */
function opened(component: (props: never) => ReactNode, props: unknown, locale: Locale, pathname: string): ReactNode {
  let result: ReactNode = null;
  function Capture(): null {
    result = (component as (props: unknown) => ReactNode)(props);
    return null;
  }
  renderToStaticMarkup(underProviders(createElement(Capture), locale, pathname));
  return result;
}

/** The year in the copyright and the month in «Τελευταία ενημέρωση» are the clock's: blanked so a hash does not age. */
function steady(text: string): string {
  return text
    .replace(/©\s*\d{4}/g, "© YEAR")
    .replace(/"buildYear":\d{4}/g, '"buildYear":YEAR')
    .replace(/(<p data-footer-updated="">[^:<]+: )[^<]+/g, "$1MONTH YEAR");
}

export interface SiteDump {
  html: string;
  tree: string;
}

/** Page `slug` of the site `raw` in `locale`, drawn by `SiteShell` with its analytics switch `analytics`. */
export async function dumpSitePage(raw: unknown, slug: string, locale: Locale, analytics: boolean): Promise<SiteDump> {
  await loadLazyComponents();
  const readers = createReaders(parseContent(structuredClone(raw)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const page = readers.getPage(slug, locale);
  if (!page) throw new Error(`no page ${slug}`);
  const pathname = slug === "home" ? `/${locale}` : `/${locale}/${slug}`;
  const sectionProps = { sections: page.sections, locale, readers };
  const children = createElement("main", null, createElement(SectionRenderer, sectionProps));
  const shell = SiteShell({ readers, locale, currentPath: slug === "home" ? "/" : `/${slug}`, analytics, children });

  const footerElement = (Array.isArray((shell as ReactElement<{ children?: unknown }>).props.children)
    ? ((shell as ReactElement<{ children: unknown[] }>).props.children as unknown[])
    : []
  ).find((child) => isValidElement(child) && child.type === Footer) as ReactElement<ComponentProps<typeof Footer>> | undefined;
  if (!footerElement) throw new Error("SiteShell draws no footer");

  const tree = {
    shell: dump(SiteShell({ readers, locale, currentPath: slug === "home" ? "/" : `/${slug}`, analytics, children: "[the page]" })),
    footer: dump(opened(Footer as never, footerElement.props, locale, pathname)),
    sections: dump(opened(SectionRenderer as never, sectionProps, locale, pathname)),
  };
  return { html: steady(renderToStaticMarkup(underProviders(shell, locale, pathname))), tree: steady(JSON.stringify(tree)) };
}

/** The fingerprint kept in a test: a SHA-256 of the text. */
export function fingerprint(text: string): string {
  return createHash("sha256").update(text).digest("hex");
}
