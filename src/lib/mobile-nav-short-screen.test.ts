import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { AppRouterContext } from "next/dist/shared/lib/app-router-context.shared-runtime";
import { PathnameContext } from "next/dist/shared/lib/hooks-client-context.shared-runtime";
import { MobileNavPanel, SHORT_SCREEN_LIST_CLASS, SHORT_SCREEN_SHEET_CLASS } from "@/components/layout/mobile-nav";
import { Sheet } from "@/components/ui/sheet";
import el from "@/messages/el.json";

/**
 * AUD-10-a-007: on a screen under 34rem tall the phone menu's sheet scrolls as one and its link list is no longer a
 * squeezed scroll area, so every link and the booking button stay reachable; taller screens keep the pinned footer.
 * Radix's Portal renders nothing on the server, so the sheet's own class is checked through its exported constant
 * and the list's class in the rendered panel (same approach as mobile-header.test.ts).
 */

const SHORT = "[@media(max-height:34rem)]";
const router = { push() {}, replace() {}, refresh() {}, back() {}, forward() {}, prefetch() {} };

const renderPanel = (): string => {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const panel = createElement(MobileNavPanel, {
    items: [{ type: "link", label: "Αρχική", href: "/", slug: "home" }],
    pathname: "/about",
    brand: { wordmark: "Ανδρέας Δειγματιάς", name: "Ανδρέας Δειγματιάς", brandLine: "Ουρολόγος" },
    logoUrl: "/media/logo.svg",
    cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true },
  });
  return renderToStaticMarkup(
    createElement(
      AppRouterContext.Provider,
      { value: router as never },
      createElement(PathnameContext.Provider, { value: "/el/about" }, createElement(NextIntlClientProvider, intl, createElement(Sheet, { open: true }, panel))),
    ),
  );
};

test("short screens: the sheet scrolls as one and the link list stops being a squeezed scroll area", () => {
  assert.equal(SHORT_SCREEN_SHEET_CLASS, `${SHORT}:overflow-y-auto`);
  const nav = renderPanel().match(/<nav [^>]*>/)?.[0] ?? "";
  assert.ok(nav.includes(`${SHORT}:flex-none`) && nav.includes(`${SHORT}:overflow-visible`), "the list does not shrink or scroll on its own under 34rem");
  assert.equal(SHORT_SCREEN_LIST_CLASS, `${SHORT}:flex-none ${SHORT}:overflow-visible`);
});

test("taller screens keep today's list: a flex-1 scroll area above the pinned footer", () => {
  const nav = renderPanel().match(/<nav [^>]*>/)?.[0] ?? "";
  assert.ok(nav.includes("min-h-0 flex-1 overflow-y-auto"), "the unconditional classes are unchanged");
});
