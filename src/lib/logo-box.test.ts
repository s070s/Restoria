import assert from "node:assert/strict";
import { test } from "node:test";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import doctorExample from "../../content/examples/doctor.content.json";
import { Navbar } from "@/components/layout/navbar";
import { SiteShell } from "@/components/layout/site-shell";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "../messages/el.json";

/** The header logo reserves its box before it loads: width and height from the file's size (plan 39 A16). */

const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };
const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
  typeof NextIntlClientProvider
>;
const render = (node: ReactNode) =>
  renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el" }, createElement(NextIntlClientProvider, intl, node)),
    ),
  );

/** The first element of `type` in an element tree (function components are not called). */
function findElement(node: ReactNode, type: unknown): ReactElement | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

/** The example site's header as SiteShell builds it, with the logo's size known (as a build records it) or not. */
function headerProps(size: { width: number; height: number } | null) {
  const document = parseContent(structuredClone(doctorExample));
  assert.ok(document.identity.logo, "the example has a logo");
  // A logo no build has measured: the generated media index may already know the example's own logo.
  if (!size) document.identity.logo = "/media/never-measured-logo.svg";
  const mediaIndex = size ? { [document.identity.logo]: size } : {};
  const readers = createReaders(document, { assertSample: false, mediaIndex });
  const tree = SiteShell({ readers, locale: "el", analytics: false, children: null });
  return findElement(tree, Navbar)?.props as ComponentProps<typeof Navbar>;
}

const logoTag = (html: string) => html.match(/<img\b[^>]*class="h-9 w-auto md:h-10"[^>]*>/)?.[0] ?? "";

test("SiteShell hands the header the logo's size, and the logo image carries it as width and height", () => {
  const props = headerProps({ width: 240, height: 80 });
  assert.deepEqual(props.logoSize, { width: 240, height: 80 });
  const tag = logoTag(render(createElement(Navbar, props)));
  assert.match(tag, /width="240"/);
  assert.match(tag, /height="80"/);
});

test("with no known size the logo image is exactly what it was: no width, no height", () => {
  const props = headerProps(null);
  assert.equal(props.logoSize ?? null, null);
  const tag = logoTag(render(createElement(Navbar, props)));
  assert.ok(tag.includes("<img"), "the logo is drawn");
  assert.doesNotMatch(tag, /\swidth=|\sheight=/);
});

test("AUD-02-a-002: the brand link is named «Αρχική» when the wordmark is empty, and carries no aria-label when a name is set", () => {
  const props = headerProps({ width: 240, height: 80 });
  const brandLink = (html: string) => html.match(/<a\b[^>]*href="\/el"[^>]*>/)?.[0] ?? "";
  assert.doesNotMatch(brandLink(render(createElement(Navbar, props))), /aria-label/);
  const emptied = { ...props, brand: { ...props.brand, wordmark: "" } };
  assert.match(brandLink(render(createElement(Navbar, emptied))), /aria-label="Αρχική"/);
});
