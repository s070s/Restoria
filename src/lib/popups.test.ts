import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorJson from "../../content/examples/doctor.content.json";
import { FreeformSection } from "@/components/sections/freeform";
import { SectionRenderer } from "@/components/sections";
import { openFromAddress } from "@/components/shared/popup-links";
import { freeformEffectClasses } from "@/lib/freeform-values";
import { popupDomId, popupHref, popupIdFromHash, popupName, POPUP_ID_PREFIX } from "@/lib/popup-ids";
import { pagePopups, popupTargets } from "@/lib/popups";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { Locale } from "@/lib/types";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";
import { sourceText } from "./test-fixtures/spec-harness";

/* Audit 38 FREE-1 (pop-ups drawn as dialogs) and FREE-2 (hover / entrance / scroll effects). */

const button = (id: string, modalBlockId: string | null, label: unknown = "Κράτηση") => ({
  id,
  type: "button",
  props: { label, href: "/contact" },
  layout: {},
  modalBlockId,
});
const freeform = (...elements: unknown[]) => ({ type: "freeform", props: { elements } });

test("popup ids: #modal-<block id>, the one convention the button, the dialog and the opener share", () => {
  assert.equal(POPUP_ID_PREFIX, "modal-");
  assert.equal(popupDomId("booking"), "modal-booking");
  assert.equal(popupHref("booking"), "#modal-booking");
});

test("popupTargets: the blocks a freeform section's buttons open, in order; other sections open none", () => {
  assert.deepEqual(popupTargets(freeform(button("a", "one"), button("b", null), button("c", "two"))), ["one", "two"]);
  assert.deepEqual(popupTargets({ type: "prose", props: { elements: [button("a", "one")] } }), []);
  assert.deepEqual(popupTargets({ type: "freeform", props: {} }), []);
});

test("pagePopups: each named block once, in the page's language, a pop-up's own pop-ups too, a missing one skipped", () => {
  const blocks = {
    one: { type: "prose", props: { body: { el: "Ένα", en: "One" } } },
    two: freeform(button("x", "one"), button("y", "three")),
    three: { type: "prose", props: { body: "Τρία" } },
  };
  const popups = pagePopups(blocks, [freeform(button("a", "two"), button("b", "one"), button("c", "gone"))], "en");
  assert.deepEqual(
    popups.map((popup) => popup.id),
    ["two", "one", "three"],
  );
  assert.equal(popups[1]?.section.props.body, "One");
  assert.deepEqual(pagePopups(blocks, [{ type: "prose", props: {} }], "el"), []);
});

function siteWithPopup() {
  const doc = structuredClone(doctorJson) as unknown as {
    pages: { slug: string; sections: unknown[] }[];
    blocks?: Record<string, unknown>;
  };
  doc.blocks = {
    ...(doc.blocks ?? {}),
    popup: { type: "prose", props: { body: { el: "Περιεχόμενο αναδυόμενου", en: "Popup content" } }, hidden: true },
  };
  const home = doc.pages.find((page) => page.slug === "home")!;
  home.sections.push(freeform(button("el-1", "popup", { el: "Κράτηση", en: "Booking" })));
  return createReaders(parseContent(doc), { assertSample: false });
}

function renderPage(readers: ReturnType<typeof createReaders>, locale: Locale): string {
  const sections = readers.getPage("home", locale)!.sections;
  const intl = { locale, messages: locale === "el" ? elMessages : enMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections, locale, readers })));
}

test("pagePopups: a pop-up opened from inside a placed component, or by an instance's changed target (plan 53 CODE-006)", () => {
  const tree = (...children: unknown[]) => ({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children } } });
  const popupButton = (id: string, block: string) => ({ id, kind: "button", props: { label: { el: "Άνοιγμα", en: "Open" }, target: { type: "popup", block } } });
  const blocks = {
    promo: { type: "prose", props: { body: "Προσφορά" } },
    news: { type: "prose", props: { body: "Νέα" } },
    card: tree(popupButton("go", "promo")),
    loop: tree({ id: "self", kind: "use", props: { component: "loop" } }),
  };
  const placed = tree({ id: "card-1", kind: "use", props: { component: "card" } });
  assert.deepEqual(pagePopups(blocks, [placed], "el").map((popup) => popup.id), ["promo"]);
  const changed = tree({ id: "card-1", kind: "use", props: { component: "card", overrides: { go: { target: { type: "popup", block: "news" } } } } });
  assert.deepEqual(pagePopups(blocks, [changed], "el").map((popup) => popup.id), ["news"]);
  assert.deepEqual(pagePopups(blocks, [tree({ id: "l", kind: "use", props: { component: "loop" } })], "el"), [], "a component placing itself stops");
});

test("a page with a pop-up button draws the hidden block once as a closed dialog with a close button", () => {
  const readers = siteWithPopup();
  for (const locale of ["el", "en"] as const) {
    const html = renderPage(readers, locale);
    assert.equal(html.split('<dialog id="modal-popup"').length - 1, 1, locale);
    assert.ok(html.includes('href="#modal-popup"'), "the button points at it");
    assert.ok(!/<dialog[^>]*\sopen/.test(html), "closed until a click opens it");
    assert.ok(html.includes("data-popup-close"), "a close button");
    assert.ok(html.includes(locale === "el" ? 'aria-label="Κλείσιμο"' : 'aria-label="Close"'), locale);
    assert.ok(html.includes(locale === "el" ? "Περιεχόμενο αναδυόμενου" : "Popup content"), `${locale}: the block in the page's language`);
    assert.ok(html.includes(locale === "el" ? ">Κράτηση<" : ">Booking<"), `${locale}: the button's own label`);
  }
});

test("a page without a pop-up button draws no dialog at all (its markup is what it was)", () => {
  const readers = createReaders(parseContent(doctorJson), { assertSample: false });
  assert.ok(!renderPage(readers, "el").includes("<dialog"));
});

test("the opener is tiny client code: native showModal, close button, backdrop, focus back on the opener", () => {
  const opener = sourceText("src/components/shared/popup-links.tsx");
  assert.match(opener, /^"use client";/);
  assert.match(opener, /dialog\.showModal\(\)/);
  assert.match(opener, /addEventListener\("close", \(\) => opener\.focus\(\), \{ once: true \}\)/);
  assert.match(opener, /closest\("\[data-popup-close\]"\)/);
  assert.doesNotMatch(opener, /from "@\/lib\/(?!popup-ids)/, "it imports nothing but the id convention");
  // In the editor's preview a click on the button opens it too, and Esc is left to the dialog.
  // The click handler moved from PreviewApp.tsx to canvas-clicks.ts; the frame's own shell stays in PreviewApp.tsx.
  const preview = sourceText("src/app/admin/preview/PreviewApp.tsx");
  const clicks = sourceText("src/app/admin/preview/canvas-clicks.ts");
  assert.match(clicks, /openPopup\(popup, anchor as HTMLElement\)/);
  // ...and selects nothing, so the keyboard stays in the pop-up; Alt+click still selects the button (plan 41).
  assert.match(clicks, /openPopup\(popup, anchor as HTMLElement\);\r?\n\s+return;/);
  assert.match(clicks, /anchor instanceof HTMLElement && !e\.altKey \? popupForLink\(anchor\) : null/);
  assert.match(preview, /if \(document\.querySelector\("dialog\[open\]"\)\) return true;/);
  assert.match(clicks, /const popupOpen = context\.sitePopupOpen\(\);\s*if \(e\.key === "Escape" && popupOpen\) return;/);
  assert.match(preview, /createKeyHandler\(\{[^}]*sitePopupOpen/, "the frame hands its own pop-up check to the key handler");
  assert.match(preview, /<PopupDialogs popups=\{popups\} locale=\{locale\} readers=\{readers\} \/>/);
});

// --- FREE-2: effects -------------------------------------------------------------------------------------------

test("freeformEffectClasses: a class per chosen hover and entrance effect; none keeps the one old class", () => {
  assert.equal(freeformEffectClasses({ hover: "none", entrance: "none", scroll: "none" }), "freeform-el");
  assert.equal(freeformEffectClasses({ hover: "lift", entrance: "slide-up", scroll: "fade-in" }), "freeform-el ff-hover-lift ff-enter-slide-up");
  assert.equal(freeformEffectClasses({ hover: "glow", entrance: "fade", scroll: "none" }), "freeform-el ff-hover-glow ff-enter-fade");
});

function freeformHtml(animations: Record<string, string>): string {
  const intl = { locale: "el", messages: elMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const section = createElement(FreeformSection, {
    props: { elements: [{ id: "el-1", type: "text", props: { text: "Γεια" }, layout: { animations } }] },
    mediaUrl: () => null,
  });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, section));
}

test("the renderer puts the effect classes on the element's cell; the scroll effect is the site's Reveal", () => {
  assert.ok(/<div data-el="freeform[\w-]+-el-1" class="freeform-el">/.test(freeformHtml({})), "no effect: the markup is what it was, its data-el now carries the section's prefix");
  assert.ok(freeformHtml({ hover: "lift", entrance: "fade" }).includes('class="freeform-el ff-hover-lift ff-enter-fade"'));
  const scroll = freeformHtml({ scroll: "fade-in" });
  // Reveal's server markup is the plain, visible cell (nothing hidden before the scripts run).
  assert.ok(/<div class="freeform-el" data-el="freeform[\w-]+-el-1">/.test(scroll), scroll);
  assert.ok(!scroll.includes("reveal-pending"));
});

test("the effect CSS is in the site's global CSS, and only the glow plays for a visitor who asked for less motion", () => {
  const css = sourceText("src/app/globals.css");
  const motionSafe = css.slice(css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .ff-hover-lift"));
  assert.ok(motionSafe.length > 0, "a motion-safe block");
  for (const rule of [".ff-hover-lift > :hover", ".ff-enter-fade {", ".ff-enter-slide-up {"]) {
    assert.ok(motionSafe.includes(rule), rule);
    assert.equal(css.indexOf(rule), css.indexOf(rule, css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .ff-hover-lift")), `${rule} only inside it`);
  }
  assert.ok(css.indexOf(".ff-hover-glow > :hover") < css.indexOf("@media (prefers-reduced-motion: no-preference) {\n  .ff-hover-lift"));
});

test("popupIdFromHash (ENGINE2-06): the pop-up id of an address, nothing for another hash or a broken one", () => {
  assert.equal(popupIdFromHash("#modal-booking"), "modal-booking");
  assert.equal(popupIdFromHash("#modal-%CE%B1"), "modal-α", "an escaped id is read back");
  assert.equal(popupIdFromHash("#contact"), null);
  assert.equal(popupIdFromHash(""), null);
  assert.equal(popupIdFromHash("#modal-%E0"), null, "a malformed escape opens nothing and does not throw");
  assert.equal(popupIdFromHash("#modal-%"), null);
});

test("popupName (ENGINE2-06): the opener's words, else the pop-up's own heading, else none", () => {
  assert.equal(popupName("  Κράτηση ", "Ραντεβού"), "Κράτηση");
  assert.equal(popupName(null, " Ραντεβού "), "Ραντεβού", "opened from the address: named from its heading");
  assert.equal(popupName("", ""), null);
  assert.equal(popupName(undefined, undefined), null);
});

/** A stub page for `openFromAddress`: the address hash, and the pop-ups `getElementById` can find. */
function withStubPage(hash: string, dialogs: Record<string, unknown>, run: (asked: string[]) => void): void {
  const scope = globalThis as unknown as Record<string, unknown>;
  const asked: string[] = [];
  scope.window = { location: { hash } };
  scope.document = {
    getElementById(id: string) {
      asked.push(id);
      return dialogs[id] ?? null;
    },
  };
  scope.HTMLDialogElement = StubDialog;
  try {
    run(asked);
  } finally {
    delete scope.window;
    delete scope.document;
    delete scope.HTMLDialogElement;
  }
}

class StubDialog {
  open = false;
  readonly attributes = new Map<string, string>();
  constructor(private readonly headingSelectors: string[] = []) {}
  querySelector(selector: string) {
    this.headingSelectors.push(selector);
    return { textContent: " Ραντεβού " };
  }
  setAttribute(name: string, value: string) {
    this.attributes.set(name, value);
  }
  addEventListener() {}
  showModal() {
    this.open = true;
  }
}

test("openFromAddress (ENGINE2-06, real consumer): a malformed #modal- address opens nothing and does not throw", () => {
  withStubPage("#modal-%E0", {}, (asked) => {
    assert.doesNotThrow(() => openFromAddress());
    assert.deepEqual(asked, [], "no pop-up is even looked up");
  });
});

test("openFromAddress: a good address opens its pop-up, named from the first heading of any level", () => {
  const selectors: string[] = [];
  const dialog = new StubDialog(selectors);
  withStubPage("#modal-booking", { "modal-booking": dialog }, () => {
    openFromAddress();
  });
  assert.equal(dialog.open, true);
  assert.equal(dialog.attributes.get("aria-label"), "Ραντεβού");
  assert.deepEqual(selectors, ["h1, h2, h3, h4, h5, h6"]);
});

test("openFromAddress: an address that names no pop-up of the page, or another hash, opens nothing", () => {
  withStubPage("#modal-missing", {}, (asked) => {
    openFromAddress();
    assert.deepEqual(asked, ["modal-missing"]);
  });
  withStubPage("#contact", {}, (asked) => {
    openFromAddress();
    assert.deepEqual(asked, []);
  });
});
