import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry } from "@/components/sections";
import { AboutDoctor } from "@/components/sections/about-doctor";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { IntroVideo } from "@/components/sections/intro-video";
import { Services, type ServiceCard } from "@/components/sections/services";
import { servicesPreset } from "@/lib/parts/presets/services";
import {
  PHOTO_FADE_CLASS,
  PHOTO_FADE_TITLE_CLASS,
  SERVICE_LINK_CLASS,
  SERVICE_TILE_CLASS,
  SERVICES_ALL_BUTTON_CLASS,
  SERVICES_ALL_PLAIN_LINK_CLASS,
  SERVICE_TILE_LINKED_CLASS,
  SERVICE_TILE_MORE_CLASS,
  SERVICE_TILE_PHOTO_CLASS,
  SERVICE_TILE_PHOTO_SIZES,
  SERVICE_TILE_PLAIN_CLASS,
  SERVICE_TILE_PLAIN_TITLE_CLASS,
  SERVICE_ACCORDION_CLASS,
  SERVICE_ACCORDION_IMAGE_SIZES,
  SERVICE_ACCORDION_SUMMARY_CLASS,
  SERVICE_ARROW_CLASS,
  SERVICE_CARD_LINKED_CLASS,
  SERVICE_IMAGE_CLASS,
  SERVICE_IMAGE_LINKED_CLASS,
  SERVICE_IMAGE_WRAP_CLASS,
  SERVICE_PHOTO_CARD_CLASS,
  SERVICE_PHOTO_CARD_LINKED_CLASS,
  SERVICE_ROWS_HIDDEN_CLASS,
  SERVICE_ROWS_ICON_CARD_CLASS,
  SERVICE_ROWS_IMAGE_WRAP_CLASS,
  SERVICE_ROWS_PHOTO_CARD_CLASS,
  SERVICE_ROWS_PHOTO_SIZES,
  SERVICE_ROWS_TEXT_CLASS,
  SERVICE_ROW_CLASS,
  SERVICE_ROW_LINKED_CLASS,
} from "@/lib/parts/recipes";
import { DOCTOR_HERO_LAYOUTS } from "@/lib/doctor-hero";
import { FIELD_SPECS } from "@/lib/field-specs";
import { ABOUT_DOCTOR_LAYOUTS, INTRO_VIDEO_LAYOUTS, resolveAboutLayout, resolveIntroVideoLayout } from "@/lib/people-layouts";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import {
  groupServices,
  hasPhoneRows,
  resolveServicesLayout,
  resolveServicesPhoneLayout,
  SERVICES_LAYOUTS,
  SERVICES_PHONE_LAYOUTS,
  servicesGridClass,
} from "@/lib/services-layout";
import messages from "@/messages/el.json";

await loadLazyComponents();

/*
 * Plan 34 D1: the people sections' layouts (doctor-hero, about-doctor, services, intro-video). The default of
 * each renders today's markup (the goldens and the older pinned tests hold that); this file covers the new
 * layouts, and their 320 px phone safety (DESIGN §7.1: per-package, not in mobile-overflow.test.ts).
 */

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
/** How often a literal string occurs (class strings hold `[`, `/` and `-`, so no RegExp). */
const times = (s: string, literal: string) => s.split(literal).length - 1;
const levels = (s: string) => [...s.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));

/** Reveal server-renders its content invisible (`opacity:0`) until hydration: never around LCP text. */
const HIDDEN_UNTIL_HYDRATED = /opacity:0/;

/** Classes of the element whose opening tag contains `marker` (e.g. `<h1`). */
const classesOf = (html: string, marker: string) => {
  const tag = new RegExp(`${marker}[^>]*class="([^"]*)"`).exec(html);
  assert.ok(tag, `no ${marker} with a class`);
  return tag[1].split(" ");
};

/** Every grid in the markup names a base column (an implicit `auto` column grows to its widest word). */
const gridsWithoutBaseColumn = (html: string) =>
  [...html.matchAll(/class="([^"]*)"/g)]
    .map((m) => m[1].split(" "))
    .filter((classes) => classes.includes("grid") && !classes.some((c) => /^grid-cols-/.test(c)))
    .map((classes) => classes.join(" "));

/** Every translate/scale token sits behind `motion-safe:`. */
const unsafeMotion = (classes: string) => classes.split(" ").filter((t) => /(^|:)-?(translate|scale)-/.test(t) && !t.startsWith("motion-safe:"));

// ---- doctor-hero --------------------------------------------------------------------------------------------------

type HeroProps = ComponentProps<typeof DoctorHero>;
const hero: HeroProps = {
  doctorName: "Δρ. Ιωάννης Παπαδόπουλος",
  specialty: "Ουρολόγος",
  kicker: "Ουρολογική Κλινική",
  trustLine: "Ιδιωτικό ιατρείο.",
  portraitSrc: "content/media/portrait.jpg",
  portraitUrl: "/media/portrait.jpg",
  backgroundSrc: "content/media/clinic.jpg",
  backgroundUrl: "/media/clinic.jpg",
  backgroundPosition: "top",
  bookDoctorAnytimeLabel: "Κλείστε ραντεβού",
  doctorAnytimeUrl: "https://www.doctoranytime.gr/d/x",
  hasCalcom: false,
};
const heroHtml = (over: Partial<HeroProps>) => render(createElement(DoctorHero, { ...hero, ...over }));

test("doctor-hero: an absent layout is the split layout, byte for byte", () => {
  assert.equal(heroHtml({ layout: undefined }), heroHtml({ layout: "split" }));
});

test("doctor-hero full-bleed: the photo fills a 70svh section under a dark gradient, white text bottom-left, no portrait, no Reveal", () => {
  const out = heroHtml({ layout: "full-bleed" });
  assert.ok(out.includes('data-hero-layout="full-bleed"'));
  const section = classesOf(out, "<section");
  for (const c of ["min-h-[70svh]", "items-end", "text-white", "isolate", "overflow-hidden"]) assert.ok(section.includes(c), c);
  assert.ok(out.includes("bg-linear-to-t from-black/70 via-black/30 to-black/10"), "the gradient");
  // Review round 1: on a bright photo the gradient alone left the upper text near 2:1, so the text sits on a
  // dark panel (white over black/55 over a white wall ≈ 5.6:1) and the kicker is white, not gold.
  assert.ok(out.includes('class="max-w-2xl min-w-0 rounded-2xl bg-black/55 p-6 md:p-8"'), "the text panel");
  assert.ok(!out.includes('class="kicker"') && out.includes("tracking-[0.28em] text-white case-labels"), "a white kicker");
  assert.ok(out.includes("/media/clinic.jpg") && out.includes("object-top"), "the photo with its crop position");
  assert.ok(/<img[^>]*fetchPriority="high"/i.test(out) || /<img[^>]*fetchpriority="high"/i.test(out), "the photo is the LCP image");
  assert.ok(!out.includes("portrait.jpg"), "no portrait in this layout");
  assert.ok(!HIDDEN_UNTIL_HYDRATED.test(out), "no Reveal: the name is the LCP text");
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(out.includes("Ουρολογική Κλινική") && out.includes("Κλείστε ραντεβού"), "kicker and booking button");
});

test("doctor-hero full-bleed with Cal.com: the outline DoctorAnytime button sets its own text colour, not the section's white", () => {
  // Review round 2: the outline variant paints `bg-background` with no text colour, so on a light theme the label
  // inherited `text-white` from the section and was white on a white pill.
  const out = heroHtml({ layout: "full-bleed", hasCalcom: true, bookOnlineLabel: "Online ραντεβού", bookDoctorAnytimeSecondaryLabel: "DoctorAnytime" });
  const outline = out.match(/<a[^>]*href="https:\/\/www\.doctoranytime\.gr\/d\/x"[^>]*>/)?.[0] ?? "";
  assert.ok(outline.includes("bg-background"), "the DoctorAnytime button is the outline one");
  assert.ok(/class="[^"]*\btext-foreground\b/.test(outline), "its label has the foreground colour");
});

test("doctor-hero text-only: centred text with no image at all, no Reveal, one h1", () => {
  const out = heroHtml({ layout: "text-only" });
  assert.ok(out.includes('data-hero-layout="text-only"'));
  assert.equal(count(out, /<img[\s>]/g), 0, "no photo, no portrait");
  assert.ok(!HIDDEN_UNTIL_HYDRATED.test(out));
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(classesOf(out, "<section").includes("text-center"));
});

test("doctor-hero new layouts at 320 px: a phone-size h1 step, a breakable name, a shrinkable column", () => {
  for (const layout of ["full-bleed", "text-only"] as const) {
    const out = heroHtml({ layout });
    const h1 = classesOf(out, "<h1");
    for (const c of ["text-4xl", "sm:text-5xl", "break-words"]) assert.ok(h1.includes(c), `${layout}: ${c}`);
    assert.ok(!h1.some((c) => /^text-(5xl|6xl|7xl)$/.test(c)), `${layout}: no big heading from zero`);
    assert.ok(out.includes("min-w-0"), `${layout}: the column can shrink below its widest word`);
    assert.deepEqual(gridsWithoutBaseColumn(out), [], layout);
  }
});

test("doctor-hero: the spec offers exactly the renderer's layouts, split first and default", () => {
  const variant = FIELD_SPECS["doctor-hero"].variant;
  assert.deepEqual(variant?.options.map((o) => o.value), [...DOCTOR_HERO_LAYOUTS]);
  assert.equal(variant?.default, "split");
});

// ---- about-doctor -------------------------------------------------------------------------------------------------

const about = {
  kicker: "Ο ιατρός",
  title: "Λίγα λόγια",
  body: "Κείμενο για τον ιατρό.",
  portraitSrc: "content/media/portrait.jpg",
  portraitUrl: "/media/portrait.jpg",
  portraitAlt: "Πορτρέτο",
};
const aboutHtml = (over: Partial<ComponentProps<typeof AboutDoctor>> = {}) => render(createElement(AboutDoctor, { ...about, ...over }));

test("about-doctor: the defaults (photo-left, surface) are today's markup, byte for byte", () => {
  assert.equal(aboutHtml(), aboutHtml({ layout: "photo-left", tone: "surface" }));
  assert.ok(aboutHtml().startsWith('<section class="bg-surface">'));
  assert.ok(aboutHtml().indexOf("<img") < aboutHtml().indexOf("Λίγα λόγια"), "photo first");
});

test("about-doctor photo-right: the text comes first in the DOM, the same grid; plain tone drops the band", () => {
  const out = aboutHtml({ layout: "photo-right" });
  assert.ok(out.indexOf("Λίγα λόγια") < out.indexOf("<img"), "text before photo, at every width");
  assert.ok(out.includes("lg:grid-cols-2"));
  assert.ok(aboutHtml({ tone: "plain" }).startsWith("<section>"), "plain: no tint class at all");
});

test("about-doctor stacked: a wide 16:9 photo above centred text in a max-w-4xl column", () => {
  const out = aboutHtml({ layout: "stacked" });
  assert.ok(out.includes("max-w-4xl") && out.includes("aspect-[16/9]") && out.includes("text-center"));
  assert.ok(out.indexOf("<img") < out.indexOf("Λίγα λόγια"));
  assert.deepEqual(gridsWithoutBaseColumn(out), []);
  assert.equal(levels(aboutHtml({ layout: "stacked", as: "h1" }))[0], 1, "the heading level still follows `as`");
});

test("about-doctor text-only: centred text with no portrait or frame, and the optional button (plan 71)", () => {
  const out = aboutHtml({ layout: "text-only", portraitSrc: null, portraitUrl: null, kicker: "Γνωρίστε τον ιατρό", linkLabel: "Πλήρες βιογραφικό", linkHref: "/about" });
  assert.ok(out.includes("max-w-3xl") && out.includes("text-center"));
  assert.ok(!out.includes("<img") && !out.includes("aspect-"), "no portrait, no empty frame");
  assert.match(out, /<a [^>]*href="\/el\/about"[^>]*>Πλήρες βιογραφικό<\/a>/);
  assert.ok(out.indexOf("Κείμενο για τον ιατρό.") < out.indexOf("Πλήρες βιογραφικό"), "the button sits under the bio");
});

test("about-doctor: the button needs both a label and a link, in every layout; without them the markup is unchanged (plan 71)", () => {
  for (const layout of ABOUT_DOCTOR_LAYOUTS) {
    const plain = aboutHtml({ layout });
    assert.equal(aboutHtml({ layout, linkLabel: "Βιογραφικό" }), plain, `${layout}: a label alone draws nothing`);
    assert.equal(aboutHtml({ layout, linkHref: "/about" }), plain, `${layout}: a link alone draws nothing`);
    assert.equal(aboutHtml({ layout, linkLabel: "  ", linkHref: "/about" }), plain, `${layout}: a blank label draws nothing`);
    assert.ok(aboutHtml({ layout, linkLabel: "Βιογραφικό", linkHref: "/about" }).includes("Βιογραφικό</a>"), `${layout}: both draw the button`);
  }
});

test("about-doctor: the layout and tone resolve unknown values to the defaults, and the spec says the same", () => {
  for (const value of [undefined, null, "Photo-Left", 3]) assert.equal(resolveAboutLayout(value), "photo-left");
  for (const layout of ABOUT_DOCTOR_LAYOUTS) assert.equal(resolveAboutLayout(layout), layout);
  const spec = FIELD_SPECS["about-doctor"];
  assert.deepEqual(spec.variant?.options.map((o) => o.value), [...ABOUT_DOCTOR_LAYOUTS]);
  assert.equal(spec.variant?.default, "photo-left");
  const tone = spec.fields.find((f) => f.name === "tone");
  assert.ok(tone?.kind === "choice" && tone.default === "surface" && tone.group === "style");
});

// ---- services -----------------------------------------------------------------------------------------------------

const card = (slug: string, name: string, over: Partial<ServiceCard> = {}): ServiceCard => ({
  slug,
  name,
  description: `Περιγραφή ${name}.`,
  duration: null,
  iconSrc: null,
  href: `/services/${slug}`,
  ...over,
});
const PHOTO = { src: "content/media/services/a.jpg", url: "/media/services/a.jpg", width: null, height: null, alt: "Φωτογραφία" };
const servicesHtml = (services: ServiceCard[], over: Partial<ComponentProps<typeof Services>> = {}) =>
  render(createElement(Services, { services, as: "h2", defaultIcon: "/media/services/default.svg", ...over }));

test("services: groupServices keeps one heading-less group when nobody is grouped, else the ungrouped first and groups in order", () => {
  const plain = [{ group: null }, { group: undefined }, { group: "  " }];
  assert.deepEqual(groupServices(plain), [{ heading: null, items: plain }]);
  assert.deepEqual(groupServices([]), [{ heading: null, items: [] }]);
  const a = { id: 1, group: "Θεραπείες" };
  const b = { id: 2, group: "Παθήσεις" };
  const c = { id: 3, group: null };
  const d = { id: 4, group: "Θεραπείες" };
  assert.deepEqual(groupServices([a, b, c, d]), [
    { heading: null, items: [c] },
    { heading: "Θεραπείες", items: [a, d] },
    { heading: "Παθήσεις", items: [b] },
  ]);
});

test("services: a group key nobody set changes nothing — the default markup is today's", () => {
  const list = [card("a", "Α"), card("b", "Β")];
  assert.equal(servicesHtml(list.map((s) => ({ ...s, group: null }))), servicesHtml(list));
  assert.equal(servicesHtml(list, { layout: "icon-cards" }), servicesHtml(list));
});

test("services photo-cards: the 4:3 panel outside a p-6 body, the photo cropped and zoomed only on a linked card", () => {
  const out = servicesHtml([card("a", "Α", { photo: PHOTO }), card("b", "Β", { photo: PHOTO, href: null })], { layout: "photo-cards" });
  assert.equal(times(out, `<div class="${SERVICE_PHOTO_CARD_LINKED_CLASS}">`), 1);
  assert.equal(times(out, `<div class="${SERVICE_PHOTO_CARD_CLASS}">`), 1);
  assert.equal(times(out, `<div class="${SERVICE_IMAGE_WRAP_CLASS}">`), 2);
  assert.ok(/<div class="relative aspect-4\/3[^"]*">.*?<\/div><div class="flex flex-1 flex-col p-6">/.test(out), "the panel, then the p-6 body");
  assert.equal(times(out, `class="${SERVICE_IMAGE_LINKED_CLASS}"`), 1, "the linked card's photo");
  assert.equal(times(out, `class="${SERVICE_IMAGE_CLASS}"`), 1, "the unlinked card's photo is still");
  assert.ok(out.includes('alt="Φωτογραφία"'), "the photo keeps its alt text");
});

test("services photo-cards: without a photo the panel shows the service's icon, else the shared one, never an empty gap", () => {
  const out = servicesHtml([card("a", "Α", { iconSrc: "/media/services/a.svg" }), card("b", "Β")], { layout: "photo-cards" });
  assert.ok(out.includes('src="/media/services/a.svg"') && out.includes('src="/media/services/default.svg"'));
  assert.equal(count(out, /class="size-16"/g), 2);
  const bare = servicesHtml([card("a", "Α")], { layout: "photo-cards", defaultIcon: null });
  assert.equal(times(bare, `<div class="${SERVICE_IMAGE_WRAP_CLASS}"></div>`), 1, "the tinted panel alone keeps the row aligned");
});

test("services: a description with no text leaves no empty card-text paragraph in the photo, icon and accordion looks", () => {
  for (const layout of ["photo-cards", "icon-cards", "accordion"] as const) {
    const out = servicesHtml([card("a", "Α", { description: "  " }), card("b", "Β")], { layout });
    assert.equal(count(out, /<(p|span) class="card-text[^"]*"><\/(p|span)>/g), 0, `${layout}: no empty text element`);
    assert.equal(count(out, /class="card-text[^"]*"/g), 1, `${layout}: only the service with a description draws one`);
  }
});

test("services icons (plan 36 PERF §5.1): never eager, so React preloads none; a photo icon comes from its small variants", () => {
  const photoIcon = { src: "content/media/services/a.jpg", url: "/media/services/a.jpg", width: 3000, height: 2000, alt: "" };
  for (const layout of ["icon-cards", "photo-cards"] as const) {
    const out = servicesHtml(
      [card("a", "Α", { iconSrc: photoIcon.url, icon: photoIcon }), card("b", "Β", { iconSrc: "/media/services/b.svg" }), card("c", "Γ")],
      { layout },
    );
    const images = out.match(/<img[^>]*>/g) ?? [];
    assert.ok(images.length >= 3, `${layout}: the photo icon, the SVG icon and the shared pictogram`);
    for (const image of images) assert.ok(image.includes('loading="lazy"'), `${layout}: lazy, so not preloaded: ${image}`);
    const px = layout === "icon-cards" ? 28 : 64;
    // In icon-cards a photo icon is drawn as the photo card's panel (`photoIcon`), from its card-width variants.
    const photoSizes = layout === "icon-cards" ? "(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw" : `${px}px`;
    assert.ok(out.includes(`sizes="${photoSizes}"`), `${layout}: the photo icon asks for its variants (${photoSizes})`);
    assert.ok(out.includes('type="image/avif"'), `${layout}: AVIF first, like every responsive photo`);
    assert.ok(
      out.includes(`<img src="/media/services/b.svg" alt="" width="${px}" height="${px}" loading="lazy" decoding="async"`),
      `${layout}: an SVG pictogram stays a plain lazy <img> with its drawn size`,
    );
  }
});

test("services compact-list: rows of at least 56 px in one column then two, a chevron only on a linked row, no pictogram", () => {
  const out = servicesHtml([card("a", "Α", { duration: 30 }), card("b", "Β", { href: null })], { layout: "compact-list" });
  assert.ok(out.includes("grid grid-cols-1 gap-3 md:grid-cols-2"));
  assert.equal(times(out, `<div class="${SERVICE_ROW_LINKED_CLASS}">`), 1);
  assert.equal(times(out, `<div class="${SERVICE_ROW_CLASS}">`), 1);
  assert.ok(SERVICE_ROW_CLASS.split(" ").includes("min-h-14"));
  assert.equal(count(out, /<svg[^>]*lucide-chevron-right/g), 1, "one chevron, on the linked row");
  assert.equal(count(out, /<img[\s>]/g), 0, "no pictogram in the list");
  assert.equal(count(out, /<a[\s>]/g), 1, "the whole linked row is one link (stretched)");
  assert.ok(out.includes("30"), "the duration stays");
});

test("services accordion: one <details> per service sharing one name, the heading in the summary, the page text in the panel", () => {
  const out = servicesHtml(
    [card("a", "Άλφα", { photo: PHOTO, body: ["Πρώτη παράγραφος.", "Δεύτερη παράγραφος."], duration: 30 }), card("b", "Βήτα"), card("c", "Γάμμα", { group: "Ομάδα" })],
    { layout: "accordion" },
  );
  const names = [...out.matchAll(/<details name="([^"]+)"/g)].map((m) => m[1]);
  assert.equal(names.length, 3, "one row per service");
  assert.ok(names[0].startsWith("services-") && names.every((n) => n === names[0]), "one shared name, across groups: one open at a time");
  assert.equal(count(out, /<details[^>]*\sopen(=""|[\s>])/g), 0, "every row starts closed");
  assert.equal(times(out, `class="${SERVICE_ACCORDION_CLASS}"`), 3);
  // Exactly one heading per row, inside its summary, at the cards' level (h3 under the section's h2; h4 under a group).
  const summaries = [...out.matchAll(/<summary class="([^"]*)">([\s\S]*?)<\/summary>/g)];
  assert.equal(summaries.length, 3);
  for (const [, cls, inner] of summaries) {
    assert.equal(cls, SERVICE_ACCORDION_SUMMARY_CLASS.replaceAll("&", "&amp;"));
    assert.equal(count(inner, /<h[1-6][\s>]/g), 1, "one heading per row");
    assert.equal(count(inner, /<a[\s>]/g), 0, "the summary itself is the control, no link inside it");
    assert.equal(count(inner, /lucide-chevron-down/g), 1, "a chevron on the right");
  }
  assert.ok(summaries[0][2].includes(">Άλφα</h3>") && summaries[0][2].includes("Περιγραφή Άλφα."), "the name and its description");
  assert.ok(summaries[2][2].includes(">Γάμμα</h4>"), "a grouped row goes one level further down");
  // The panel: the body's paragraphs (not the description), the duration, the photo card and a single tab stop.
  const first = out.slice(out.indexOf("<details"), out.indexOf("</details>"));
  assert.ok(first.includes("<p>Πρώτη παράγραφος.</p><p>Δεύτερη παράγραφος.</p>"));
  assert.equal(times(first, "Περιγραφή Άλφα."), 1, "with a body, the description stays in the summary only");
  assert.ok(first.includes(`sizes="${SERVICE_ACCORDION_IMAGE_SIZES}"`) || first.includes('src="/media/services/a.jpg"'), "the photo");
  assert.ok(first.includes('loading="lazy"'), "the photo loads lazily");
  const links = [...first.matchAll(/<a ([^>]*)>/g)].map((m) => m[1]);
  assert.equal(links.length, 2, "the photo and the text link");
  assert.ok(links[0].includes('tabindex="-1"') && links[0].includes('aria-hidden="true"'), "the photo link is no extra tab stop");
  assert.ok(links[1].includes('aria-label="Μάθετε περισσότερα: Άλφα"'), `the name is in the link's accessible name: ${links[1]}`);
  assert.ok(/href="[^"]*\/services\/a"/.test(links[1]) && /href="[^"]*\/services\/a"/.test(links[0]), "both lead to the service's page");
  assert.ok(!links[1].includes("tabindex"), "the text link is the one tab stop");
  assert.ok(first.includes(">Μάθετε περισσότερα<"), "short visible text, not the service's name again");
  // Without a body the panel shows the description; without a photo it shows the pictogram on the tinted panel.
  const second = out.slice(out.indexOf("<details", out.indexOf("</details>")));
  assert.equal(times(second.slice(0, second.indexOf("</details>")), "Περιγραφή Βήτα."), 2, "summary and panel");
  // The summary's one-line description hides while the row is open, so an open row never shows the text twice.
  for (const [, , inner] of summaries) assert.ok(/<span class="[^"]*group-open:hidden[^"]*">Περιγραφή/.test(inner), "summary description hides when open");
  assert.ok(second.includes('src="/media/services/default.svg"'));
});

test("services accordion: a service without its own page has no link at all; the alt text of its photo stays", () => {
  const out = servicesHtml([card("a", "Άλφα", { href: null, photo: PHOTO })], { layout: "accordion" });
  assert.equal(count(out, /<a[\s>]/g), 0);
  assert.ok(!out.includes("Μάθετε περισσότερα"));
  assert.ok(out.includes('alt="Φωτογραφία"'), "not hidden behind a link, so the photo keeps its description");
  assert.ok(out.includes("<details"));
});

test("services accordion: an open row's border is the accent colour itself, never a see-through tint the palette lacks", () => {
  const openClasses = SERVICE_ACCORDION_CLASS.split(" ").filter((c) => c.startsWith("open:"));
  assert.deepEqual(openClasses, ["open:border-gold"]);
});

test("services accordion: works with a limit and the «all services» link like the other layouts", () => {
  const list = [card("a", "Α"), card("b", "Β"), card("c", "Γ")];
  const out = servicesHtml(list, { layout: "accordion", limit: 2, allServicesHref: "/services" });
  assert.equal(count(out, /<details[\s>]/g), 2);
  assert.ok(out.includes("Όλες οι υπηρεσίες"));
});

test("services: grouped cards get a group heading one level under the section's, and the cards one more; no level is skipped", () => {
  const list = [card("a", "Α", { group: "Θεραπείες" }), card("b", "Β", { group: "Παθήσεις" }), card("c", "Γ")];
  for (const layout of SERVICES_LAYOUTS) {
    // The ungrouped card has no group heading above it, so it stays one level under the section's (no h2 -> h4 jump).
    assert.deepEqual(levels(servicesHtml(list, { layout })), [2, 3, 3, 4, 3, 4], `${layout}: h2, ungrouped h3, then h3 > h4`);
    assert.deepEqual(levels(servicesHtml(list, { layout, as: "h1" })), [1, 2, 2, 3, 2, 3], `${layout} as the page's first section`);
  }
  const out = servicesHtml(list);
  assert.ok(out.indexOf(">Γ<") < out.indexOf(">Θεραπείες<"), "the ungrouped service comes first");
});

test("services: every new transform is motion-safe, and the new layouts' grids name a base column (320 px)", () => {
  for (const cls of [SERVICE_PHOTO_CARD_LINKED_CLASS, SERVICE_IMAGE_LINKED_CLASS, SERVICE_ROW_LINKED_CLASS, SERVICE_ARROW_CLASS]) {
    assert.deepEqual(unsafeMotion(cls), [], cls);
  }
  assert.ok(SERVICE_IMAGE_LINKED_CLASS.split(" ").includes("motion-safe:group-hover:scale-105"));
  for (const layout of ["photo-cards", "compact-list", "accordion"] as const) {
    const out = servicesHtml([card("a", "Παρακολούθησηυπερβολικάμακριάλέξη", { photo: PHOTO, group: "Ομάδα" }), card("b", "Β")], { layout });
    assert.deepEqual(gridsWithoutBaseColumn(out), [], layout);
  }
});

test("services: the layout resolves to icon-cards for anything unknown; the spec offers the same list", () => {
  for (const value of [undefined, null, "carousel", "Photo-Cards"]) assert.equal(resolveServicesLayout(value), "icon-cards");
  const variant = FIELD_SPECS.services.variant;
  assert.deepEqual(variant?.options.map((o) => o.value), [...SERVICES_LAYOUTS]);
  assert.equal(variant?.default, "icon-cards");
});

// The registry reads the layout and passes each service's photo and group from `practice.services[]`.
test("services entry: the layout, the photo (path, URL, alt) and the group come from the document", () => {
  const doc = structuredClone(doctorExample) as Record<string, any>;
  doc.practice.services[0].image = "content/media/services/photo.jpg";
  doc.practice.services[0].imageAlt = { el: "Εξέταση", en: "Exam" };
  doc.practice.services[0].group = { el: "Θεραπείες", en: "Treatments" };
  const readers = createReaders(parseContent(doc), { assertSample: false });
  const entry = (props: Record<string, unknown>) => {
    const node = registry.services({ props, locale: "el", as: "h2", readers });
    assert.ok(isValidElement(node));
    return (node as ReactElement<ComponentProps<typeof Services>>).props;
  };
  const drawn = entry({ layout: "photo-cards" });
  assert.equal(drawn.layout, "photo-cards");
  assert.deepEqual(
    { ...drawn.services[0].photo, width: undefined, height: undefined },
    { src: "content/media/services/photo.jpg", url: readers.mediaUrl("content/media/services/photo.jpg"), alt: "Εξέταση", width: undefined, height: undefined },
  );
  assert.equal(drawn.services[0].group, "Θεραπείες");
  assert.equal(drawn.services[1].group ?? null, null);
  // The accordion's panel text is the service page's body, paragraph by paragraph.
  const pages = readers.getServicePages("el");
  assert.deepEqual(drawn.services[0].body, pages[0].paragraphs);
  assert.equal(entry({ layout: "accordion" }).layout, "accordion");
  assert.equal(entry({ layout: "nope" }).layout, "icon-cards");
  assert.equal(entry({}).phoneLayout, "same");
  assert.equal(entry({ layoutPhone: "rows" }).phoneLayout, "rows");
  assert.equal(entry({ layoutPhone: "Rows" }).phoneLayout, "same");
});

// ---- services «Διάταξη κινητού» (Owner decision O1) -----------------------------------------------------------------

test("services phone layout: unknown is «same»; only the card layouts turn into rows; the spec offers the same list", () => {
  for (const value of [undefined, null, "Rows", "small", 1]) assert.equal(resolveServicesPhoneLayout(value), "same");
  for (const value of SERVICES_PHONE_LAYOUTS) assert.equal(resolveServicesPhoneLayout(value), value);
  assert.ok(hasPhoneRows("icon-cards", "rows") && hasPhoneRows("photo-cards", "rows"));
  for (const layout of ["compact-list", "accordion"] as const) assert.ok(!hasPhoneRows(layout, "rows"), layout);
  for (const layout of SERVICES_LAYOUTS) assert.ok(!hasPhoneRows(layout, "same"), layout);
  const field = FIELD_SPECS.services.fields.find((f) => f.name === "layoutPhone");
  assert.ok(field?.kind === "choice");
  assert.deepEqual(field.options.map((o) => o.value), [...SERVICES_PHONE_LAYOUTS]);
  assert.equal(field.default, "same");
  assert.deepEqual(field.showIf, { variants: ["icon-cards", "photo-cards"] });
});

test("services phone rows grid: one shrinkable column below sm, winning over «Μικρό» two per row; unchanged otherwise", () => {
  const rows = "max-sm:grid-cols-1 max-sm:gap-2.5";
  assert.equal(servicesGridClass("icon-cards", 6, false, true), `grid gap-6 sm:grid-cols-2 lg:grid-cols-3 ${rows}`);
  assert.equal(servicesGridClass("photo-cards", 6, true, true), `grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 ${rows}`);
  assert.ok(servicesGridClass("icon-cards", 1, false, true).endsWith(rows), "a single card is a row too");
  for (const layout of SERVICES_LAYOUTS) {
    assert.equal(servicesGridClass(layout, 6, false, false), servicesGridClass(layout, 6), layout);
    assert.equal(servicesGridClass(layout, 6, true, false), servicesGridClass(layout, 6, true), layout);
  }
  assert.equal(servicesGridClass("compact-list", 6, false, true), servicesGridClass("compact-list", 6), "no cards to turn into rows");
});

test("services phone layout «same» (and every layout without cards) is today's markup, byte for byte", () => {
  const list = [card("a", "Α", { photo: PHOTO, duration: 30 }), card("b", "Β", { iconSrc: "/media/services/b.svg" })];
  for (const layout of SERVICES_LAYOUTS) {
    assert.equal(servicesHtml(list, { layout, phoneLayout: "same" }), servicesHtml(list, { layout }), layout);
  }
  for (const layout of ["compact-list", "accordion"] as const) {
    assert.equal(servicesHtml(list, { layout, phoneLayout: "rows" }), servicesHtml(list, { layout }), layout);
  }
});

test("services phone rows, photo card: a 6rem square photo beside the text, one clamped line, no cue or duration, still one link", () => {
  const out = servicesHtml([card("a", "Α", { photo: { ...PHOTO, width: 1200, height: 900 }, duration: 30 })], {
    layout: "photo-cards",
    phoneLayout: "rows",
  });
  assert.equal(times(out, `<div class="${SERVICE_PHOTO_CARD_LINKED_CLASS} ${SERVICE_ROWS_PHOTO_CARD_CLASS}">`), 1);
  assert.equal(times(out, `<div class="${SERVICE_IMAGE_WRAP_CLASS} ${SERVICE_ROWS_IMAGE_WRAP_CLASS}">`), 1);
  assert.ok(SERVICE_ROWS_IMAGE_WRAP_CLASS.split(" ").includes("max-sm:w-24"), "about 6rem");
  assert.ok(out.includes(`sizes="${SERVICE_ROWS_PHOTO_SIZES}"`), "the phone row asks for a small variant");
  assert.ok(out.includes(`<p class="card-text mt-3 text-base leading-relaxed text-muted-foreground ${SERVICE_ROWS_TEXT_CLASS}">`));
  assert.ok(SERVICE_ROWS_TEXT_CLASS.split(" ").includes("max-sm:line-clamp-1"));
  assert.equal(times(out, SERVICE_ROWS_HIDDEN_CLASS), 2, "the duration and the «learn more» cue are hidden in the row");
  assert.equal(count(out, /<a[\s>]/g), 1, "one stretched link: the whole row is the click target");
  // Every row token waits for a phone, so a tablet and a computer draw the card as before.
  const rowTokens = [SERVICE_ROWS_PHOTO_CARD_CLASS, SERVICE_ROWS_IMAGE_WRAP_CLASS, SERVICE_ROWS_TEXT_CLASS, SERVICE_ROWS_ICON_CARD_CLASS].join(" ");
  assert.deepEqual(rowTokens.split(" ").filter((t) => !t.startsWith("max-sm:")), []);
});

test("services phone rows, icon card: the round icon left of the title and one line; a photo icon becomes the photo row", () => {
  const out = servicesHtml([card("a", "Α", { iconSrc: "/media/services/a.svg" })], { phoneLayout: "rows" });
  assert.equal(times(out, `<div class="${SERVICE_CARD_LINKED_CLASS} ${SERVICE_ROWS_ICON_CARD_CLASS}">`), 1);
  assert.ok(classesOf(out, "<h3").includes("max-sm:col-start-2"), "the title sits right of the icon");
  assert.ok(out.includes(`<p class="card-text mt-3 text-base leading-relaxed text-muted-foreground max-sm:col-start-2 ${SERVICE_ROWS_TEXT_CLASS}">`));
  const photoIcon = { src: "content/media/services/a.jpg", url: "/media/services/a.jpg", width: 3000, height: 2000, alt: "" };
  const photoRow = servicesHtml([card("a", "Α", { iconSrc: photoIcon.url, icon: photoIcon })], { phoneLayout: "rows" });
  assert.equal(times(photoRow, `<div class="${SERVICE_PHOTO_CARD_LINKED_CLASS} ${SERVICE_ROWS_PHOTO_CARD_CLASS}">`), 1);
});

// ---- intro-video --------------------------------------------------------------------------------------------------

const video = { sources: [{ src: "/images/video/a.mp4", type: "video/mp4", width: 1280 }], doctorName: "Ιωάννης" };
const videoHtml = (over: Partial<ComponentProps<typeof IntroVideo>> = {}) => render(createElement(IntroVideo, { ...video, ...over }));

test("intro-video: no intro and the default layout are today's markup; an intro adds its paragraphs under the heading", () => {
  assert.equal(videoHtml({ intro: "" }), videoHtml());
  assert.equal(videoHtml({ layout: "stacked" }), videoHtml());
  const out = videoHtml({ intro: "Πρώτη παράγραφος.\n\nΔεύτερη παράγραφος." });
  assert.equal(count(out, /<p class="mt-4 text-base leading-relaxed text-muted-foreground md:text-lg">/g), 2);
  assert.ok(out.indexOf("Πρώτη παράγραφος.") < out.indexOf("<button"), "the intro sits above the player");
});

test("intro-video split: heading and intro left, player right from lg; one column on a phone that can shrink", () => {
  const out = videoHtml({ layout: "split", intro: "Λίγα λόγια." });
  assert.ok(out.includes("grid grid-cols-1 items-center gap-10 lg:grid-cols-2"));
  assert.equal(count(out, /class="min-w-0"/g), 2, "both columns can shrink below their content");
  assert.ok(out.includes("text-left"), "the heading aligns with its column");
  assert.ok(out.indexOf("Λίγα λόγια.") < out.indexOf("<button"));
  assert.deepEqual(gridsWithoutBaseColumn(out), []);
  assert.equal(videoHtml({ layout: "split", sources: [] }), "", "no usable file: still nothing at all");
});

test("intro-video: the layout resolves to stacked for anything unknown; the spec offers the same list and an intro field", () => {
  for (const value of [undefined, "Split", 1]) assert.equal(resolveIntroVideoLayout(value), "stacked");
  for (const layout of INTRO_VIDEO_LAYOUTS) assert.equal(resolveIntroVideoLayout(layout), layout);
  const spec = FIELD_SPECS["intro-video"];
  assert.deepEqual(spec.variant?.options.map((o) => o.value), [...INTRO_VIDEO_LAYOUTS]);
  const intro = spec.fields.find((f) => f.name === "intro");
  assert.ok(intro?.kind === "text" && intro.localized && intro.multiline === true);
  assert.equal(spec.defaults.intro, undefined, "a new section starts without an intro, so nothing extra is drawn");
});

test("about-doctor: a blank line in the bio starts a new paragraph and a single line break stays one (SECTA-02)", () => {
  const out = aboutHtml({ body: "Πρώτη παράγραφος.\n\nΔεύτερη παράγραφος.\nτρίτη γραμμή" });
  const paragraphs = [...out.matchAll(/<p class="mt-6 ([^"]*)">([^<]*)<\/p>/g)].map((m) => [m[1].includes("whitespace-pre-line"), m[2]]);
  // Only the paragraph that holds a line break keeps it; a plain one has the markup it always had.
  assert.deepEqual(paragraphs, [[false, "Πρώτη παράγραφος."], [true, "Δεύτερη παράγραφος.\nτρίτη γραμμή"]]);
  assert.ok(!aboutHtml({ body: "Μία παράγραφος." }).includes("whitespace-pre-line"));
  // One paragraph per blank-line break, nothing for an empty bio.
  assert.equal(count(aboutHtml({ body: "Μία παράγραφος." }), /<p class="mt-6 /g), 1);
  assert.equal(count(aboutHtml({ body: "" }), /<p class="mt-6 /g), 0);
  assert.equal(count(aboutHtml({ body: undefined }), /<p class="mt-6 /g), 0);
});

// ---- services: the «Φωτογραφίες με τίτλο» tiles (RS-UI-S02) -------------------------------------------------------

const TILE_MESSAGES = { kicker: "Υπηρεσίες", learnMore: "Περισσότερα", fullPage: "Σελίδα", allServices: "Όλες οι υπηρεσίες", duration: (minutes: number) => `${minutes}'`, fullPageLabel: (name: string) => name };
type TileNode = { id: string; kind: string; props?: Record<string, unknown>; children?: TileNode[] };
type TileRecipe = { className: string; level?: string; titleLink?: string; tag?: string; fill?: boolean; sizes?: string; attributes?: Record<string, string> };

const tilePreset = (services: ServiceCard[], over: Partial<Parameters<typeof servicesPreset>[0]> = {}) => {
  const preset = servicesPreset({ services, layout: "photo-tiles", phoneLayout: "same", as: "h2", accordionName: "a", messages: TILE_MESSAGES, ...over });
  assert.ok(preset);
  return preset;
};
const tileNode = (node: TileNode, id: string): TileNode | undefined => (node.id === id ? node : node.children?.map((child) => tileNode(child, id)).find(Boolean));
const tileChildren = (preset: ReturnType<typeof tilePreset>, id: string) => (tileNode(preset.tree as TileNode, id)?.children ?? []).map((child) => child.id);
const tileRecipe = (preset: ReturnType<typeof tilePreset>, id: string): TileRecipe => {
  const recipe = preset.recipes[id];
  return typeof recipe === "string" ? { className: recipe } : (recipe as TileRecipe);
};

test("services photo-tiles: the keyword follows the four present layouts, the default stays the icons, and every count gets the same grid", () => {
  assert.equal(SERVICES_LAYOUTS[4], "photo-tiles");
  assert.equal(resolveServicesLayout(undefined), "icon-cards");
  assert.equal(resolveServicesLayout("photo-tiles"), "photo-tiles");
  for (const count of [1, 2, 3, 6]) {
    for (const small of [false, true]) {
      for (const rows of [false, true]) {
        assert.equal(servicesGridClass("photo-tiles", count, small, rows), "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3", `${count} ${small} ${rows}`);
      }
    }
  }
  assert.ok(!hasPhoneRows("photo-tiles", "rows"), "tiles never become phone rows");
});

test("services photo-tiles: a service with a photo and a page is a linked tile with the photo, the fade, the title and the hidden cue", () => {
  const preset = tilePreset([card("a", "Άλφα", { photo: PHOTO })]);
  const tile = tileRecipe(preset, "services-cards-0");
  assert.equal(tile.className, SERVICE_TILE_LINKED_CLASS);
  assert.equal(tile.titleLink, SERVICE_LINK_CLASS);
  assert.deepEqual(tileChildren(preset, "services-cards-0"), ["services-cards-0-photo", "services-cards-0-fade", "services-cards-0-text"]);
  const photo = tileRecipe(preset, "services-cards-0-photo");
  assert.equal(photo.className, SERVICE_TILE_PHOTO_CLASS);
  assert.equal(photo.fill, true);
  assert.equal(photo.sizes, SERVICE_TILE_PHOTO_SIZES);
  assert.ok(SERVICE_TILE_PHOTO_CLASS.startsWith("-z-10 object-cover"));
  assert.equal(tileRecipe(preset, "services-cards-0-fade").className, PHOTO_FADE_CLASS);
  assert.equal(tileRecipe(preset, "services-cards-0-title").className, PHOTO_FADE_TITLE_CLASS);
  assert.equal(tileRecipe(preset, "services-cards-0-title").level, "h3");
  assert.deepEqual(tileChildren(preset, "services-cards-0-text"), ["services-cards-0-title", "services-cards-0-more"]);
  const cue = tileRecipe(preset, "services-cards-0-more");
  assert.equal(cue.className, SERVICE_TILE_MORE_CLASS);
  assert.deepEqual(cue.attributes, { "aria-hidden": "true" });
  assert.ok(!JSON.stringify(preset.tree).includes("Περιγραφή Άλφα."), "the tile shows the title only");
  const out = servicesHtml([card("a", "Άλφα", { photo: PHOTO })], { layout: "photo-tiles" });
  assert.ok(out.includes("<picture") || out.includes('src="/media/services/a.jpg"'), "the photo is drawn");
  assert.equal(count(out, /<a /g), 1, "one link per tile: the title");
});

test("services photo-tiles: without a photo the tile is tinted with the page's text, and without a page it is no link", () => {
  const preset = tilePreset([card("a", "Άλφα")]);
  assert.equal(tileRecipe(preset, "services-cards-0").className, SERVICE_TILE_PLAIN_CLASS);
  assert.ok(SERVICE_TILE_PLAIN_CLASS.includes("bg-surface") && SERVICE_TILE_PLAIN_CLASS.includes("text-foreground"));
  assert.deepEqual(tileChildren(preset, "services-cards-0"), ["services-cards-0-text"], "no photo, no fade");
  assert.equal(tileRecipe(preset, "services-cards-0-title").className, SERVICE_TILE_PLAIN_TITLE_CLASS);
  const unlinked = tilePreset([card("a", "Άλφα", { photo: PHOTO, href: null })]);
  assert.equal(tileRecipe(unlinked, "services-cards-0").className, SERVICE_TILE_CLASS);
  assert.equal(tileRecipe(unlinked, "services-cards-0").titleLink, undefined);
  assert.deepEqual(tileChildren(unlinked, "services-cards-0-text"), ["services-cards-0-title"], "no page, no cue");
  assert.equal(count(servicesHtml([card("a", "Άλφα", { photo: PHOTO, href: null })], { layout: "photo-tiles" }), /<a /g), 0);
});

test("services photo-tiles: every tile has a set width, so its minimum height cannot widen it past a 320 px phone", () => {
  for (const tileClass of [SERVICE_TILE_LINKED_CLASS, SERVICE_TILE_CLASS, SERVICE_TILE_PLAIN_CLASS]) {
    assert.ok(tileClass.split(" ").includes("w-full"), tileClass);
  }
});

test("services photo-tiles: a shortened list ends with a plain underlined «Όλες οι υπηρεσίες» link, not the outline button", () => {
  const list = [card("a", "Άλφα"), card("b", "Βήτα"), card("c", "Γάμα")];
  const preset = tilePreset(list, { limit: 2, allServicesHref: "/services" });
  assert.deepEqual(tileChildren(preset, "services-all"), ["services-all-link"]);
  const link = tileNode(preset.tree as TileNode, "services-all-link");
  assert.equal(link?.kind, "box");
  const recipe = tileRecipe(preset, "services-all-link") as TileRecipe & { pageLink?: boolean };
  assert.equal(recipe.className, SERVICES_ALL_PLAIN_LINK_CLASS);
  assert.equal(recipe.pageLink, true);
  assert.ok(SERVICES_ALL_PLAIN_LINK_CLASS.includes("underline") && SERVICES_ALL_PLAIN_LINK_CLASS.includes("min-h-11"));
  assert.ok(!JSON.stringify(preset.tree).includes('"look":"outline"'), "no outline button");
  const out = servicesHtml(list, { layout: "photo-tiles", limit: 2, allServicesHref: "/services" });
  assert.match(out, /<a[^>]*class="inline-flex min-h-11[^"]*underline[^"]*"[^>]*href="\/el\/services"[^>]*>Όλες οι υπηρεσίες<\/a>/);

  for (const layout of ["icon-cards", "photo-cards", "compact-list", "accordion"] as const) {
    const other = tilePreset(list, { layout, limit: 2, allServicesHref: "/services" });
    assert.equal(tileNode(other.tree as TileNode, "services-all-link")?.kind, "button", layout);
    assert.equal(tileRecipe(other, "services-all-link").className, SERVICES_ALL_BUTTON_CLASS, layout);
  }
});

test("services photo-tiles: with every service shown there is no link to the full list", () => {
  const list = [card("a", "Άλφα"), card("b", "Βήτα")];
  for (const over of [{}, { limit: 2 }, { limit: 5 }]) {
    const preset = tilePreset(list, { ...over, allServicesHref: "/services" });
    assert.equal(tileNode(preset.tree as TileNode, "services-all"), undefined, JSON.stringify(over));
  }
});

test("services photo-tiles: switching the layout off again draws byte for byte the section that never had it (RS-UI-S02)", () => {
  const readers = createReaders(parseContent(doctorExample), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const draw = (props: Record<string, unknown>) => render(registry.services({ props, locale: "el", as: "h2", readers }));
  for (const never of [{}, { limit: 2, title: "Οι υπηρεσίες" }]) {
    const switched: Record<string, unknown> = { ...never, layout: "photo-tiles" };
    assert.notEqual(draw(switched), draw(never), "the tiles draw something else");
    delete switched.layout;
    assert.equal(draw(switched), draw(never));
  }
});
