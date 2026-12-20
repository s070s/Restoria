import assert from "node:assert/strict";
import { test } from "node:test";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement, isValidElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry, SectionRenderer } from "@/components/sections";
import { MapEmbed } from "@/components/sections/map-embed";
import { MapBox } from "@/components/shared/lazy-iframe";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import messages from "../messages/el.json";

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast (the same recipe as src/lib/cv.test.ts).
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const EMBED = "https://maps.google.com/maps?cid=100000000000000001&output=embed";
// no googleMapsUrl / coords / address, so the src is the section's own embedUrl whichever precedence p17-33 left
const render = (over: Partial<ComponentProps<typeof MapEmbed>> = {}) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, intl, createElement(MapEmbed, { googleMapsUrl: null, coords: null, addressQuery: "", embedUrl: EMBED, ...over })),
  );

test("map-embed: requireConsent true is the click-to-load card and NO iframe in the HTML", () => {
  for (const out of [render({ requireConsent: true })]) {
    assert.ok(out.includes("<button"), "the load button");
    assert.ok(out.includes("Χάρτες Google") && out.includes("μεταφέρονται δεδομένα"), "the card copy");
    assert.ok(!out.includes("<iframe"), "no request reaches Google before the click");
  }
  assert.equal(render(), render({ requireConsent: false }), "leaving the prop out IS the default since plan 41: the same bytes as an explicit false (loads on demand)");
});
const noscriptOf = (html: string) => /<noscript>([\s\S]*?)<\/noscript>/.exec(html)?.[1] ?? "";
const withoutNoscript = (html: string) => html.replace(/<noscript>[\s\S]*?<\/noscript>/g, "");
test("map-embed: requireConsent false is an on-demand map — a named neutral box and a <noscript> iframe, no iframe outside it, no card", () => {
  const out = render({ requireConsent: false });
  // the static HTML: only the box, so nothing is requested from Google until the client mounts the iframe
  const box = withoutNoscript(out);
  assert.ok(!box.includes("<iframe"), "no iframe in the static HTML outside <noscript>");
  assert.ok(box.includes('class="relative h-96 w-full bg-muted/30"'), "the final-size box with a neutral background (no preview picture)");
  assert.ok(box.includes('role="group"') && box.includes('aria-label="Χάρτες Google"'), "the box has the accessible name");
  assert.ok(!/<img|<svg|<picture|url\(/.test(box), "no preview graphic");
  assert.ok(!out.includes("<button") && !out.includes("μεταφέρονται δεδομένα"), "no card");
  // no JavaScript: the noscript iframe is the same embed, same attributes
  const fallback = noscriptOf(out);
  assert.ok(fallback.includes("<iframe"), "the no-JS fallback is the iframe");
  assert.ok(fallback.includes('src="https://maps.google.com/maps?cid=100000000000000001&amp;output=embed"'), "the embed URL is unchanged");
  assert.ok(fallback.includes('loading="lazy"') && fallback.includes('title="Χάρτες Google"') && fallback.includes('class="h-96 w-full"'));
  assert.ok(fallback.includes("no-referrer-when-downgrade"));
  assert.ok(!out.includes("sandbox"), "no sandbox: a wrong token set can break the keyless embed");
  assert.ok(out.includes("h-96"), "the same reserved height as the card: no layout shift");
});
test("map-embed: before the map loads the box shows the address and an «Άνοιγμα στους Χάρτες Google» link; the link stays when the frame fails (UXF-37)", () => {
  const out = render({ requireConsent: false, addressQuery: "Λεωφόρος Παραδείγματος 1, Αθήνα", embedUrl: undefined, coords: { lat: 37.9, lng: 23.7 } });
  const staticHtml = withoutNoscript(out);
  assert.ok(!staticHtml.includes("<iframe"), "still no request to Google before the page has loaded");
  assert.ok(staticHtml.includes("Λεωφόρος Παραδείγματος 1, Αθήνα"), "the placeholder names the address");
  const link = /<a [^>]*href="([^"]*)"[^>]*>(.*?)<\/a>/.exec(staticHtml);
  assert.ok(link, staticHtml);
  assert.ok(link[2].startsWith("Άνοιγμα στους Χάρτες Google") && link[2].includes("(ανοίγει σε νέα καρτέλα)"), link[2]);
  assert.ok(link[1].startsWith("https://maps.google.com/maps?") && !link[1].includes("output=embed"), `a page to open, not the embed: ${link[1]}`);
  // a map the Owner pasted as an embed has no address to open from: no link, never a broken one
  const pasted = render({ requireConsent: false, embedUrl: "https://www.google.com/maps/embed?pb=!1m18" });
  assert.ok(!withoutNoscript(pasted).includes("<a "), "no link without a page to open");
  // the link row comes after the closing tag of the fixed-height box, so it stays whether the iframe loads or Google refuses it
  const boxEnd = staticHtml.indexOf("</div></div><p ");
  assert.ok(boxEnd > staticHtml.indexOf('role="group"') && staticHtml.indexOf("<a ") > boxEnd, "the link is outside the role=group box");
  // the address sits behind the frame: absolute over the whole box, and the frame wrapper is stacked above it
  assert.ok(/<p class="absolute inset-0 [^"]*">Λεωφόρος Παραδείγματος 1, Αθήνα<\/p>/.test(staticHtml), "the placeholder is absolute inset-0");
  assert.ok(out.includes('<div class="relative z-10 h-full"><noscript>'), "the frame is stacked above the address");
  assert.equal(render({ requireConsent: false, embedUrl: undefined, coords: { lat: 37.9, lng: 23.7 }, addressQuery: "Athens" }).includes("Άνοιγμα στους Χάρτες Google"), true);
});
test("map-embed: the address and the link stay once the iframe is in (UXF-37 review M4)", () => {
  const props = { src: EMBED, title: "Χάρτες Google", address: "Λεωφόρος Παραδείγματος 1, Αθήνα", openHref: "https://maps.google.com/maps?cid=1", openLabel: "Άνοιγμα στους Χάρτες Google" };
  const mounted = renderToStaticMarkup(createElement(MapBox, { ...props, mounted: true }));
  assert.ok(mounted.includes("<iframe") && !mounted.includes("<noscript>"), "the frame is in");
  assert.ok(mounted.includes(">Λεωφόρος Παραδείγματος 1, Αθήνα</p>"), "the address is not removed when the frame mounts: a slow or refused frame still leaves it");
  assert.ok(mounted.indexOf("<iframe") > mounted.indexOf("Λεωφόρος"), "the frame is drawn over the address, not instead of it");
  assert.ok(mounted.includes('<div class="relative z-10 h-full"><iframe'), "the frame is stacked above the address");
  assert.ok(mounted.includes(">Άνοιγμα στους Χάρτες Google</a>") || mounted.includes("Άνοιγμα στους Χάρτες Google"), "the link stays");
  assert.ok(!mounted.includes('role="group"'), "once the frame is in, its own title names it");
  const before = renderToStaticMarkup(createElement(MapBox, { ...props, mounted: false }));
  assert.ok(before.includes("Λεωφόρος") && before.includes('role="group"') && before.includes("<noscript>"));
});
test("map-embed: the on-demand box is client code that waits for load and the viewport", () => {
  // renderToStaticMarkup cannot run effects, so the gating is pinned in the source: the window `load` event AND an
  // IntersectionObserver with a 300 px rootMargin, and a fallback without the observer
  const source = readFileSync(resolve(process.cwd(), "src/components/shared/lazy-iframe.tsx"), "utf8");
  assert.ok(source.startsWith('"use client"'));
  assert.ok(source.includes('"load"') && source.includes("readyState"), "waits for the window load event");
  assert.ok(source.includes("IntersectionObserver") && source.includes('rootMargin: "300px 0px"'));
  assert.ok(/typeof IntersectionObserver === "undefined"/.test(source), "mounts after load when there is no observer");
  assert.ok(!/api[_-]?key|maps\/api\/js|google\.maps\./i.test(source), "no Maps JavaScript API, no key: the keyless embed only");
});
test("map-embed: both modes draw the same bordered box, and the map still comes from the same src rule", () => {
  for (const requireConsent of [true, false]) {
    const out = render({ requireConsent });
    assert.ok(out.includes('<section class="mx-auto max-w-6xl px-4 section-y md:px-6"><div class="overflow-hidden rounded-lg border border-border">'), `requireConsent ${requireConsent}`);
    assert.ok(out.includes("h-96"), `h-96 in ${requireConsent ? "card" : "map"} mode`);
  }
  // opted out, the lazy box is the bordered box's first child, with no wrapper of its own that could add a gap or a
  // scrollbar; under it comes the «Άνοιγμα στους Χάρτες Google» row (UXF-37: it replaced «the box is the only child»)
  assert.match(
    render({ requireConsent: false }),
    /^<section class="[^"]*"><div class="overflow-hidden rounded-lg border border-border"><div class="relative h-96 w-full bg-muted\/30" role="group" aria-label="[^"]*"><div class="relative z-10 h-full"><noscript><iframe [^>]*><\/iframe><\/noscript><\/div><\/div><p class="border-t [^"]*"><a [^>]*>Άνοιγμα στους Χάρτες Google<span class="sr-only"> \(ανοίγει σε νέα καρτέλα\)<\/span><\/a><\/p><\/div><\/section>$/,
  );
  // no `embedUrl`: derived from the facts, in the opted-out mode too (a `cid` first, else coordinates)
  const derived = render({ embedUrl: undefined, requireConsent: false, coords: { lat: 37.9, lng: 23.7 }, addressQuery: "Athens" });
  assert.ok(noscriptOf(derived).includes("<iframe") && derived.includes("google.com/maps"), derived);
});
test("map-embed: no map source renders nothing, in either mode", () => {
  assert.equal(render({ embedUrl: undefined }), "");
  assert.equal(render({ embedUrl: undefined, requireConsent: false }), "");
});

const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false });
function requireConsentOf(props: Record<string, unknown>): unknown {
  const node = registry["map-embed"]({ props, locale: "el", as: "h2", readers });
  assert.ok(isValidElement(node), "a registry entry must return a React element");
  const el = node as ReactElement<{ requireConsent: boolean }>;
  assert.equal(el.type, MapEmbed);
  return el.props.requireConsent;
}
test("map-embed registry entry: only a literal boolean true keeps the click-to-load card (plan 41)", () => {
  assert.equal(requireConsentOf({}), false);
  assert.equal(requireConsentOf({ requireConsent: true }), true);
  assert.equal(requireConsentOf({ requireConsent: false }), false);
  for (const v of ["true", 1, null, undefined, "", {}]) assert.equal(requireConsentOf({ requireConsent: v }), false, `${JSON.stringify(v)} loads on demand`);
});

// The flag end to end: from a page's `props.requireConsent` in the document to the HTML the registry renders for it.
const contactHtml = (requireConsent?: unknown) => {
  const doc = structuredClone(doctorExample) as unknown as { pages: { slug: string; sections: { type: string; props: Record<string, unknown> }[] }[] };
  const map = doc.pages.find((p) => p.slug === "contact")?.sections.find((s) => s.type === "map-embed");
  assert.ok(map, "the example's contact page has a map-embed section");
  if (requireConsent !== undefined) map.props.requireConsent = requireConsent;
  const r = createReaders(parseContent(doc), { assertSample: false });
  const page = r.getPage("contact", "el");
  assert.ok(page);
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(SectionRenderer, { sections: page.sections, locale: "el", readers: r })));
};
test("a document's map-embed props.requireConsent reaches the page: true keeps the card, anything else loads the map on demand", () => {
  const dflt = contactHtml();
  assert.ok(!dflt.includes("Φόρτωση χάρτη"), "the default since plan 41: no card");
  assert.ok(noscriptOf(dflt).includes("<iframe") && !withoutNoscript(dflt).includes("<iframe"), "the on-demand box: the iframe only inside <noscript>");
  assert.equal(contactHtml(false), dflt);
  for (const v of ["true", 1, null]) assert.equal(contactHtml(v), dflt, `${JSON.stringify(v)} loads on demand`);
  const card = contactHtml(true);
  assert.ok(card.includes("Φόρτωση χάρτη") && !card.includes("<iframe"), "an explicit true gives the click-to-load card");
});
test("the doctor example never opts out: an instance seeded from it keeps the consent card until its own content says otherwise", () => {
  const sections = (structuredClone(doctorExample) as unknown as { pages: { sections: { type?: string; props?: Record<string, unknown> }[] }[] }).pages.flatMap((p) => p.sections);
  const maps = sections.filter((s) => s.type === "map-embed");
  assert.ok(maps.length > 0, "the example has map-embed sections");
  for (const s of maps) assert.ok(!("requireConsent" in (s.props ?? {})), "an example must not carry the opt-out: it is the operator's decision, recorded in the instance's own content");
});
