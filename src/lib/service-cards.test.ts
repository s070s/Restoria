import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, isValidElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { Services, type ServiceCard } from "@/components/sections/services";
import { firstServices, photoIcon, serviceCardHeading } from "@/lib/parts/presets/services";
import {
  SERVICE_ARROW_CLASS,
  SERVICE_CARD_CLASS,
  SERVICE_CARD_LINKED_CLASS,
  SERVICE_ICON_CLASS,
  SERVICE_ICON_LINKED_CLASS,
  SERVICE_IMAGE_CLASS,
  SERVICE_IMAGE_LINKED_CLASS,
  SERVICE_LINK_CLASS,
  SERVICE_PHOTO_CARD_CLASS,
  SERVICE_PHOTO_CARD_LINKED_CLASS,
} from "@/lib/parts/recipes";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import messages from "../messages/el.json";

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;

const card = (slug: string, name: string, href: string | null): ServiceCard => ({
  slug, name, description: `Περιγραφή ${name}.`, duration: null, iconSrc: null, href,
});
const LINKED = [card("cystoscopy", "Κυστεοσκόπηση", "/services/cystoscopy"), card("rezum", "Θεραπεία Rezūm", "/services/rezum")];
const PLAIN = LINKED.map((c) => ({ ...c, href: null }));
const html = (services: ServiceCard[], as?: "h1" | "h2") =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(Services, { services, as, defaultIcon: "/media/services/default.svg" })));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const levels = (s: string) => [...s.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));

test("serviceCardHeading: one level below the section heading (h1 -> h2, h2 -> h3, undefined -> h3)", () => {
  assert.equal(serviceCardHeading("h1"), "h2");
  assert.equal(serviceCardHeading("h2"), "h3");
  assert.equal(serviceCardHeading(undefined), "h3");
});

test("no skipped heading level, on a page's first section and after it", () => {
  assert.deepEqual(levels(html(LINKED, "h1")), [1, 2, 2], "a page whose first section is this one: h1 then the cards as h2 (was h1 -> h3, the audit-headings failure)");
  assert.deepEqual(levels(html(LINKED, "h2")), [2, 3, 3], "the home page: h2 then h3");
  assert.deepEqual(levels(html(LINKED)), [2, 3, 3]);
});

test("without an href the card is today's block: same box classes, no link, no arrow", () => {
  const out = html(PLAIN, "h2");
  assert.equal(count(out, /<a[\s>]/g), 0);
  assert.equal(count(out, new RegExp(`<div class="${SERVICE_CARD_CLASS}">`, "g")), 2);
  assert.equal(SERVICE_CARD_CLASS, "m-card flex h-full flex-col rounded-lg border border-border bg-surface p-6", "pinned (a column, so the cue sits at the bottom)");
  assert.ok(!out.includes("Μάθετε περισσότερα") && !out.includes("group relative"));
  assert.ok(out.includes("<h3 ") && out.includes(">Κυστεοσκόπηση</h3>"), "the title is plain text inside the heading");
});

test("with an href the card is ONE link named by the service (stretched ::after), with a hidden learn-more cue", () => {
  const out = html(LINKED, "h2");
  assert.equal(count(out, /<a[\s>]/g), 2, "one link per card");
  assert.ok(out.includes('href="/el/services/cystoscopy"') && out.includes('href="/el/services/rezum"'), "locale-prefixed by the next-intl Link");
  assert.ok(/<h3 [^>]*><a [^>]*>Κυστεοσκόπηση<\/a><\/h3>/.test(out), "the link sits inside the heading and its text is only the name");
  assert.ok(out.includes(`<div class="${SERVICE_CARD_LINKED_CLASS}">`));
  for (const c of ["after:absolute", "after:inset-0", "after:content-['']", "focus-visible:outline-none", "focus-visible:after:outline-2", "focus-visible:after:outline-gold"]) {
    assert.ok(SERVICE_LINK_CLASS.includes(c), c);
  }
  for (const c of ["group", "relative", "hover:border-gold/60"]) assert.ok(SERVICE_CARD_LINKED_CLASS.split(" ").includes(c), c);
  assert.equal(count(out, /<span aria-hidden="true"[^>]*>Μάθετε περισσότερα/g), 2, "the visible cue is hidden from screen readers (the link name is the title)");
});

test("linked card hover/focus response: a 3 px lift, a soft shadow, a border tint, 300 ms ease-out, no motion for reduced-motion visitors", () => {
  const linked = SERVICE_CARD_LINKED_CLASS.split(" ");
  for (const c of [
    "duration-300",
    "ease-out",
    "hover:border-gold/60",
    "hover:shadow-lg",
    "focus-within:border-gold/60",
    "focus-within:shadow-lg",
    "motion-safe:hover:-translate-y-[3px]",
    "motion-safe:focus-within:-translate-y-[3px]",
    "motion-reduce:transition-none",
  ]) {
    assert.ok(linked.includes(c), c);
  }
  // Tailwind 4 writes -translate-y-* to the `translate` property (not `transform`): the transition must list it or the lift snaps.
  assert.ok(linked.some((c) => /^transition-\[.*\btranslate\b.*\]$/.test(c)), "transition-[translate,...]");
  // the unlinked box has no hover affordance, and its badge stays still
  assert.ok(!SERVICE_CARD_CLASS.includes("transition") && !SERVICE_CARD_CLASS.includes("hover:"));
  assert.ok(!SERVICE_ICON_CLASS.includes("scale") && !SERVICE_ICON_CLASS.includes("transition"));
  // every transform (translate / scale) of the card, its badge and the arrow sits behind motion-safe:
  for (const cls of [SERVICE_CARD_LINKED_CLASS, SERVICE_ICON_LINKED_CLASS, SERVICE_ARROW_CLASS]) {
    for (const token of cls.split(" ")) {
      if (/(^|:)-?(translate|scale)-/.test(token)) assert.ok(token.startsWith("motion-safe:"), `${token} moves under reduced motion`);
    }
    assert.ok(cls.split(" ").includes("motion-reduce:transition-none"), "reduced motion: no transition");
  }
  for (const c of ["motion-safe:group-hover:scale-110", "motion-safe:group-focus-within:scale-110"]) {
    assert.ok(SERVICE_ICON_LINKED_CLASS.split(" ").includes(c), c);
  }
  assert.ok(SERVICE_ICON_LINKED_CLASS.startsWith(SERVICE_ICON_CLASS), "the linked badge is the still badge plus the response");
  for (const c of ["motion-safe:group-hover:translate-x-1", "motion-safe:group-focus-within:translate-x-1"]) {
    assert.ok(SERVICE_ARROW_CLASS.split(" ").includes(c), c);
  }
  // and the markup uses them
  const out = html(LINKED, "h2");
  assert.equal(count(out, new RegExp(`<span class="${SERVICE_ICON_LINKED_CLASS}">`, "g")), 2, "the linked cards' badges");
  assert.equal(count(out, new RegExp(`class="[^"]*${SERVICE_ARROW_CLASS}"`, "g")), 2, "the arrows (lucide puts its own classes in front)");
  assert.equal(count(html(PLAIN, "h2"), new RegExp(`<span class="${SERVICE_ICON_CLASS}">`, "g")), 2, "the unlinked cards' badges are still");
});

test("a mixed list links only the cards that have a page", () => {
  const out = html([LINKED[0], PLAIN[1]], "h2");
  assert.equal(count(out, /<a[\s>]/g), 1);
  assert.equal(count(out, /Μάθετε περισσότερα/g), 1);
});

// ---- registry entry: where `href` comes from --------------------------------------------------------------------
// The doctor site has NO /services page (BATCH-SPEC §7): the base document below has none, and the `services` section
// sits on the home page. The hub variants are edits of it.
const doc = structuredClone(doctorExample) as Record<string, any>;
const servicesSection = { type: "services", props: { defaultIcon: "content/media/services/default.svg" } };
doc.pages = [{ slug: "home", enabled: true, sections: [servicesSection] }];
const withHub = (d: Record<string, any>) => { d.pages.push({ slug: "services", enabled: true, sections: [structuredClone(servicesSection)] }); };
const withDisabledHub = (d: Record<string, any>) => { withHub(d); d.pages[d.pages.length - 1].enabled = false; };
doc.practice.services = [
  { slug: "cystoscopy", name: { el: "Κυστεοσκόπηση", en: "Cystoscopy" }, description: { el: "Α", en: "A" }, duration: 30, icon: null },
  { slug: "consultation", name: { el: "Συμβουλή", en: "Consultation" }, description: { el: "Β", en: "B" }, duration: null, icon: null },
];
const readersOf = (mutate?: (d: Record<string, any>) => void) => {
  const d = structuredClone(doc);
  mutate?.(d);
  return createReaders(parseContent(d), { assertSample: false });
};
type Props = { services: ServiceCard[]; as?: string };
function servicesEntry(readers: ReturnType<typeof readersOf>, as: "h1" | "h2" = "h1") {
  const node = registry.services({ props: {}, locale: "el", as, readers });
  assert.ok(isValidElement(node), "a registry entry must return a React element");
  const el = node as ReactElement<Props>;
  assert.equal(el.type, Services);
  return el.props;
}

const HREFS = ["/services/cystoscopy", "/services/consultation"];

test("services entry: every card links to /services/<slug> on a document with NO hub page (the doctor site)", () => {
  const props = servicesEntry(readersOf());
  assert.deepEqual(props.services.map((s) => s.href), HREFS);
  assert.equal(props.as, "h1", "the section still hands its heading level to the component");
});

test("services entry: the links do not depend on the hub page - present, disabled or absent gives the same hrefs", () => {
  for (const [name, edit] of [["hub present", withHub], ["hub disabled", withDisabledHub], ["no hub", undefined]] as const) {
    assert.deepEqual(servicesEntry(readersOf(edit)).services.map((s) => s.href), HREFS, name);
  }
});

test("services entry: the remaining services still link after one is removed; a card is unlinked only when the site has no service pages", () => {
  const one = servicesEntry(readersOf((d) => { d.practice.services.pop(); }));
  assert.deepEqual(one.services.map((s) => s.href), ["/services/cystoscopy"]);
  // getServicePages() is [] for anything that is not a doctor document with services; the entry must then leave every card plain
  const readers = readersOf();
  const noPages = { ...readers, getServicePages: () => [] } as unknown as typeof readers;
  const plain = servicesEntry(noPages);
  assert.deepEqual(plain.services.map((s) => s.href), [null, null]);
  assert.equal(plain.services.length, 2, "the cards themselves are unchanged");
});

// ---- the photo-cards layout (the dr-deigmatias fork's 5cc8b20 card, plan 34 D1) ----------------------------------
// The fork turned its only card into the 4:3 photo card; here that card is the `photo-cards` layout and the icon
// card above stays the default, so the fork's assertions move onto the photo card's own constants.
const PHOTO = { src: "content/media/services/a.jpg", url: "/media/services/a.jpg", width: null, height: null, alt: "" };
const photoHtml = (services: ServiceCard[]) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, intl, createElement(Services, { services, as: "h2", layout: "photo-cards", defaultIcon: "/media/services/default.svg" })),
  );
const times = (s: string, literal: string) => s.split(literal).length - 1;

test("photo cards: the box is the icon card's without its padding, plus overflow-hidden; the linked box keeps the same lift", () => {
  assert.equal(SERVICE_PHOTO_CARD_CLASS, "m-card flex h-full flex-col overflow-hidden rounded-lg border border-border bg-surface", "pinned");
  // The card's own focus ring (SITE-002): `overflow-hidden` clips the title link's `::after` ring.
  const cardFocusRing = " has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-gold";
  assert.equal(SERVICE_PHOTO_CARD_LINKED_CLASS, SERVICE_CARD_LINKED_CLASS.replace("h-full flex-col rounded-lg", "h-full flex-col overflow-hidden rounded-lg").replace(" p-6", "") + cardFocusRing);
  const withPhotos = (cards: ServiceCard[]) => cards.map((c) => ({ ...c, photo: PHOTO }));
  assert.equal(times(photoHtml(withPhotos(PLAIN)), `<div class="${SERVICE_PHOTO_CARD_CLASS}">`), 2);
  assert.equal(times(photoHtml(withPhotos(LINKED)), `<div class="${SERVICE_PHOTO_CARD_LINKED_CLASS}">`), 2);
});

test("photo cards: the photo stays still on an unlinked card and zooms 5 % with the card's group on a linked one, only under motion-safe", () => {
  assert.ok(!SERVICE_IMAGE_CLASS.includes("scale") && !SERVICE_IMAGE_CLASS.includes("transition"));
  for (const token of SERVICE_IMAGE_LINKED_CLASS.split(" ")) {
    if (/(^|:)-?(translate|scale)-/.test(token)) assert.ok(token.startsWith("motion-safe:"), `${token} moves under reduced motion`);
  }
  assert.ok(SERVICE_IMAGE_LINKED_CLASS.split(" ").includes("motion-reduce:transition-none"), "reduced motion: no transition");
  for (const c of ["motion-safe:group-hover:scale-105", "motion-safe:group-focus-within:scale-105"]) {
    assert.ok(SERVICE_IMAGE_LINKED_CLASS.split(" ").includes(c), c);
  }
  assert.ok(SERVICE_IMAGE_LINKED_CLASS.startsWith(SERVICE_IMAGE_CLASS), "the linked photo is the still photo plus the response");
  // and the markup uses them
  assert.equal(times(photoHtml(LINKED.map((c) => ({ ...c, photo: PHOTO }))), `alt="" class="${SERVICE_IMAGE_LINKED_CLASS}"`), 2, "the linked cards' photos");
  assert.equal(times(photoHtml(PLAIN.map((c) => ({ ...c, photo: PHOTO }))), `alt="" class="${SERVICE_IMAGE_CLASS}"`), 2, "the unlinked cards' photos are still");
});

// ---- `limit` and the «all services» link (plan 36 WP4, audit I34) ------------------------------------------------
const MANY = ["a", "b", "c", "d"].map((slug) => card(slug, `Υπηρεσία ${slug}`, `/services/${slug}`));
const limitedHtml = (limit: number | undefined, allServicesHref: string | null) =>
  renderToStaticMarkup(
    createElement(NextIntlClientProvider, intl, createElement(Services, { services: MANY, layout: "compact-list", limit, allServicesHref })),
  );

test("firstServices: the first N in list order; unset or 0 keeps every service", () => {
  assert.deepEqual(firstServices(["a", "b", "c"], 2), ["a", "b"]);
  assert.deepEqual(firstServices(["a", "b", "c"], 5), ["a", "b", "c"]);
  assert.deepEqual(firstServices(["a", "b", "c"], undefined), ["a", "b", "c"]);
  assert.deepEqual(firstServices(["a", "b", "c"], 0), ["a", "b", "c"]);
});

test("services limit: only the first N rows, then one «Όλες οι υπηρεσίες» link to the services page", () => {
  const out = limitedHtml(2, "/services");
  assert.ok(out.includes("Υπηρεσία a") && out.includes("Υπηρεσία b"));
  assert.ok(!out.includes("Υπηρεσία c") && !out.includes("Υπηρεσία d"), "the rest are left out");
  assert.equal(count(out, /Όλες οι υπηρεσίες/g), 1);
  assert.ok(/<a [^>]*href="\/el\/services"[^>]*>Όλες οι υπηρεσίες/.test(out), "a locale-prefixed link to the hub");
  assert.ok(out.lastIndexOf("Υπηρεσία b") < out.indexOf("Όλες οι υπηρεσίες"), "the link closes the list");
});

test("services limit: no link when nothing is left out, or when the site has no services page", () => {
  assert.ok(!limitedHtml(4, "/services").includes("Όλες οι υπηρεσίες"), "a limit as long as the list hides nothing");
  assert.ok(!limitedHtml(undefined, "/services").includes("Όλες οι υπηρεσίες"), "no limit, no link");
  const noHub = limitedHtml(2, null);
  assert.ok(!noHub.includes("Όλες οι υπηρεσίες") && !noHub.includes("Υπηρεσία c"), "still shortened, with nowhere to link");
});

test("services entry: `limit` is read as a count and the hub is the link target only while it is a live page", () => {
  type LimitProps = { limit?: number; allServicesHref?: string | null };
  const entry = (readers: ReturnType<typeof readersOf>, props: Record<string, unknown>) =>
    (registry.services({ props, locale: "el", as: "h2", readers }) as ReactElement<LimitProps>).props;
  assert.equal(entry(readersOf(), { limit: 6 }).limit, 6);
  assert.equal(entry(readersOf(), { limit: "6" }).limit, undefined, "a string is not a count");
  assert.equal(entry(readersOf(), {}).limit, undefined);
  assert.equal(entry(readersOf(withHub), {}).allServicesHref, "/services");
  assert.equal(entry(readersOf(withDisabledHub), {}).allServicesHref, null);
  assert.equal(entry(readersOf(), {}).allServicesHref, null, "the doctor site has no hub");
});

// ---- a photo stored as the icon (dr-deigmatias): the default layout keeps the photo card ---------------------------
const JPG = { src: "content/media/services/rezum.jpg", url: "/media/services/rezum.jpg", width: 1200, height: 900, alt: "Rezum" };

test("photoIcon: only the service's own raster icon with a known size; never an SVG pictogram or the shared default", () => {
  assert.deepEqual(photoIcon({ iconSrc: JPG.url, icon: JPG }), { ...JPG, alt: "" }, "decorative: the title names the service");
  assert.equal(photoIcon({ iconSrc: "/media/services/a.svg", icon: { ...JPG, src: "content/media/services/a.svg", url: "/media/services/a.svg" } }), null);
  assert.equal(photoIcon({ iconSrc: JPG.url, icon: { ...JPG, width: null } }), null, "no size, no responsive photo");
  assert.equal(photoIcon({ iconSrc: null, icon: null }), null);
  assert.equal(photoIcon({ iconSrc: "/media/other.jpg", icon: JPG }), null, "a different file than the one drawn");
});

test("default layout: a photo icon draws the photo card (4:3 panel), an SVG pictogram keeps the round badge", () => {
  const photo = html([{ ...LINKED[0], iconSrc: JPG.url, icon: JPG }], "h2");
  assert.equal(times(photo, `<div class="${SERVICE_PHOTO_CARD_LINKED_CLASS}">`), 1);
  assert.ok(!photo.includes(SERVICE_ICON_LINKED_CLASS), "no 28 px circle");
  const svg = html([{ ...LINKED[0], iconSrc: "/media/services/a.svg" }], "h2");
  assert.equal(times(svg, `<span class="${SERVICE_ICON_LINKED_CLASS}">`), 1);
  assert.ok(!svg.includes(SERVICE_PHOTO_CARD_LINKED_CLASS));
});