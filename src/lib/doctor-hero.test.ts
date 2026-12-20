import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import el from "../messages/el.json";
import en from "../messages/en.json";
import doctorExample from "../../content/examples/doctor.content.json";
import { registry, renderSection } from "@/components/sections";
import type { ResolvedSection } from "@/lib/content-resolve";
import { FIELD_SPECS } from "@/lib/field-specs";
import { GRAIN_TARGETS, grainStyleSheet } from "@/lib/section-grain";
import { doctorHeroInput } from "@/components/sections/registry/people";
import { DoctorHero } from "@/components/sections/doctor-hero";
import {
  DOCTOR_HERO_LAYOUTS,
  DOCTOR_HERO_BACKDROP_TEXT,
  DOCTOR_HERO_FOCUS_X,
  DOCTOR_HERO_POSITIONS,
  HERO_BLURS,
  HERO_VEIL_DEFAULT,
  HERO_VEIL_MAX,
  HERO_VEIL_MIN,
  HERO_COLOR_FILL_PROP,
  HERO_COLOR_FILLS,
  HERO_COLOR_LAYOUT,
  HERO_COLOR_MAX_BUTTONS,
  HERO_PHOTO_CARDS,
  HERO_PHOTO_CARD_LAYOUTS,
  resolveHeroPhotoCard,
  resolveHeroPhotoCorners,
  HERO_PHOTO_CORNERS,
  HERO_PHOTO_LAYOUT,
  HERO_PHOTO_MAX_BUTTONS,
  HERO_PROMISES_MAX,
  HERO_PROMISES_PROP,
  heroEditorFields,
  heroObjectPosition,
  heroPromises,
  resolveHeroColorFill,
  resolveHeroPortraitSize,
  DOCTOR_HERO_PORTRAIT_SIZES,
  heroPositionClass,
  resolveHeroBackdropText,
  resolveHeroBlur,
  resolveHeroFocusX,
  resolveHeroLayout,
  resolveHeroPosition,
  resolveHeroVeil,
  type DoctorHeroLayout,
  type HeroEditorProp,
} from "@/lib/doctor-hero";
import { ENTER_EFFECTS, HOVER_EFFECTS } from "@/lib/animation/vocabulary";
import { doctorHeroPreset, limitButtons } from "@/lib/parts/presets/doctor-hero";
import {
  HERO_COLOR_BUTTONS_CLASS,
  HERO_COLOR_STRONG_BUTTONS_CLASS,
  HERO_COLOR_CUTOUT_BOX_CLASS,
  HERO_COLOR_CUTOUT_CLASS,
  HERO_COLOR_FRAME_BOX_CLASS,
  HERO_COLOR_GRID_CLASS,
  HERO_COLOR_NAME_CLASS,
  HERO_COLOR_SPECIALTY_CLASS,
  HERO_COLOR_TEXT_CLASS,
  HERO_COLOR_TRUST_CLASS,
  HERO_FULL_BLEED_SCRIM_CLASS,
  HERO_PHOTO_LOW_BOX_CLASS,
  HERO_PHOTO_LOW_FADE_CLASS,
  HERO_PHOTO_LOW_TEXT_CLASS,
  HERO_PROMISES_ICON_TONE_CLASS,
  HERO_PROMISES_ITEM_CLASS,
  HERO_PROMISES_TONE_CLASS,
  HERO_TOP_SPACE,
  heroColorClass,
  heroPhotoLowClass,
  HERO_PHOTO_CARD_CLASS,
  HERO_PHOTO_CARD_CUTOUT_STACK_CLASS,
  HERO_PHOTO_CARD_FRAME_CLASS,
  HERO_PHOTO_CARD_FRAME_STACK_CLASS,
  HERO_PHOTO_CARD_RIGHT_CLASS,
  HERO_PHOTO_CARD_STARS_CLASS,
} from "@/lib/parts/recipes";
import * as heroRecipes from "@/lib/parts/recipes";
import { heroVideoStyleSheet } from "@/lib/hero-video";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";

type Props = ComponentProps<typeof DoctorHero>;
// Fictional doctor and practice: nothing here is a real person's name or number.
const base: Props = {
  layout: "centered",
  doctorName: "Δρ. Ιωάννης Παπαδόπουλος",
  specialty: "Ουρολόγος - Χειρουργός, MSc, MD, PhDc",
  kicker: "Ουρολογική Κλινική",
  trustLine: "Ιδιωτικό ιατρείο στον Νέο Κόσμο.",
  portraitSrc: "content/media/portrait.jpg",
  portraitUrl: "/media/portrait.jpg",
  portraitWidth: 800,
  portraitHeight: 800,
  backgroundSrc: "content/media/clinic.jpg",
  backgroundUrl: "/media/clinic.jpg",
  backgroundWidth: 1672,
  backgroundHeight: 941,
  backgroundVeil: 70,
  logoSrc: "content/media/logo.svg",
  logoUrl: "/media/logo.svg",
  bookDoctorAnytimeLabel: "Κλείστε ραντεβού",
  bookDoctorAnytimeSecondaryLabel: "…στο DoctorAnytime",
  bookOnlineLabel: "Κλείστε ραντεβού online",
  doctorAnytimeUrl: "https://www.doctoranytime.gr/d/x",
  hasCalcom: false,
};
// The booking link opens a new tab and says so in the page's language (UXF-37), so a hero is drawn inside the messages.
const inMessages = (node: ReactNode, locale: "el" | "en" = "el") =>
  createElement(NextIntlClientProvider, { locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>, node);
const html = (over: Partial<Props> = {}) => renderToStaticMarkup(inMessages(createElement(DoctorHero, { ...base, ...over })));
const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
/** A hero with no background photo. */
const NO_BACKGROUND: Partial<Props> = { backgroundSrc: null, backgroundUrl: null, backgroundWidth: null, backgroundHeight: null };

test("the layout list carries the instance-gate marker, and layout resolves to split unless it is exactly one of the keywords", () => {
  // Plan 34 (DESIGN §5.2) extends the list with the full-bleed and text-only layouts; RS-UI-S24 with the colour and photo looks.
  assert.deepEqual([...DOCTOR_HERO_LAYOUTS], ["split", "centered", "full-bleed", "text-only", HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT]);
  assert.equal(HERO_COLOR_LAYOUT, "color-photo");
  assert.equal(HERO_PHOTO_LAYOUT, "photo-low");
  for (const layout of DOCTOR_HERO_LAYOUTS) assert.equal(resolveHeroLayout(layout), layout);
  for (const v of [undefined, null, "", "Centered", "diagonal", 1, {}]) assert.equal(resolveHeroLayout(v), "split");
});

test("the photo card is none unless it is exactly one of the keywords, and only the two newest looks draw it", () => {
  assert.deepEqual([...HERO_PHOTO_CARDS], ["none", "rating", "hours"]);
  assert.equal(resolveHeroPhotoCard("rating"), "rating");
  assert.equal(resolveHeroPhotoCard("hours"), "hours");
  for (const value of [undefined, null, "x", 3]) assert.equal(resolveHeroPhotoCard(value), "none");
  assert.deepEqual([...HERO_PHOTO_CARD_LAYOUTS], [HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT]);
});

test("veil: default, clamp, and the admin NumberField's 0-for-empty", () => {
  assert.equal(resolveHeroVeil(undefined), HERO_VEIL_DEFAULT);
  assert.equal(resolveHeroVeil("60"), HERO_VEIL_DEFAULT);
  assert.equal(resolveHeroVeil(Number.NaN), HERO_VEIL_DEFAULT);
  assert.equal(resolveHeroVeil(Number.POSITIVE_INFINITY), HERO_VEIL_DEFAULT);
  assert.equal(resolveHeroVeil(0), HERO_VEIL_MIN);
  assert.equal(resolveHeroVeil(1000), HERO_VEIL_MAX);
  assert.equal(resolveHeroVeil(62.6), 63);
  assert.equal(resolveHeroVeil(55), 55, "a value inside the band is unchanged");
  assert.deepEqual(
    [HERO_VEIL_MIN, HERO_VEIL_DEFAULT, HERO_VEIL_MAX],
    [50, 70, 95],
    "the measured numbers: re-measure (docs/developer/CONTENT-SCHEMA/) before changing them",
  );
  assert.equal(resolveHeroVeil(0), 50);
  assert.equal(resolveHeroVeil(1000), 95);
});

test("position: keywords only, everything else is centre", () => {
  assert.equal(resolveHeroPosition("top"), "top");
  assert.equal(resolveHeroPosition("bottom"), "bottom");
  for (const v of [undefined, null, "left", "50% 50%", "top; background:url(x)", 3]) assert.equal(resolveHeroPosition(v), "center");
  assert.deepEqual(
    (["top", "center", "bottom"] as const).map((p) => heroPositionClass(p)),
    ["object-top", "object-center", "object-bottom"],
  );
});

test("centered: logo, name and specialty only -- no kicker, no portrait, decorative images", () => {
  const out = html();
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(out.includes('data-hero-layout="centered"'));
  assert.ok(out.includes("Δρ. Ιωάννης Παπαδόπουλος") && out.includes("MSc, MD, PhDc"));
  assert.ok(!out.includes("Ουρολογική Κλινική"), "kicker is not rendered");
  assert.ok(!out.includes("portrait.jpg") && !out.includes("aspect-square"), "portrait is not rendered");
  assert.ok(!/\b(?:uppercase|case-[a-z]+)\b/.test(out), "credentials such as PhDc must keep their case");
  assert.ok(!/italic/.test(out), "the specialty is upright");
  assert.equal(count(out, /<img [^>]*alt=""/g), 2, "background and logo are both decorative");
  assert.ok(out.includes('src="/media/logo.svg"'), "the mark is the logo it was given");
  assert.ok(!out.includes("<header"), "no <header> element (banner landmark, and a `header img` probe)");
});

test("centered: the veil is a --background layer, the photo is eager and high priority, through the variant pipeline", () => {
  const out = html({ backgroundVeil: 62 });
  assert.ok(out.includes('class="absolute inset-0 bg-background" style="opacity:0.62"'));
  // React also hoists a <link rel=preload> for a plain <img> logo, so count the <img> tags themselves.
  // Plan 40 A18: only the photo asks for high priority; the mark above the name loads at once without it.
  assert.equal(count(out, /<img [^>]*fetchPriority="high"/g), 1);
  assert.equal(count(out, /<img [^>]*loading="eager"/g), 2);
  assert.ok(out.includes('sizes="100vw"'));
  assert.ok(out.includes("<picture"), "the background goes through ResponsiveImage, so it has webp variants");
  assert.ok(out.includes("/media-optimized/clinic-1600.webp 1600w"));
  assert.ok(out.indexOf("<picture") < out.indexOf("opacity:0.62"), "photo first, then the veil");
});

test("centered: a header scrim sits over the photo, and the crop position is a class", () => {
  const out = html({ backgroundPosition: "top" });
  assert.ok(out.includes("data-hero-scrim"));
  for (const c of ["bg-linear-to-b", "from-background/75", "from-70%", "to-transparent", "pointer-events-none"]) {
    assert.ok(out.includes(c), c + " (the scrim gradient)");
  }
  assert.ok(out.includes("object-top") && !out.includes("object-center"));
  assert.ok(html().includes("object-center"), "the default crop is the centre");
  assert.ok(!html({ backgroundUrl: null, backgroundSrc: null }).includes("data-hero-scrim"), "no photo, no scrim");
});

test("centered without a background: plain theme background, no veil, still one h1", () => {
  const out = html({ backgroundUrl: null, backgroundSrc: null });
  assert.ok(!out.includes('style="opacity'));
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.equal(count(out, /<img /g), 1, "only the mark");
  const bare = html({ backgroundUrl: null, backgroundSrc: null, logoUrl: null, logoSrc: null });
  assert.equal(count(bare, /<img /g), 0);
  assert.equal(count(bare, /<h1[\s>]/g), 1);
});

/** The first `<img>` tag whose `src` is `src`. */
const imgTag = (out: string, src: string) => out.match(new RegExp(`<img [^>]*src="${src.replace(/[.]/g, "\\.")}"[^>]*>`))?.[0] ?? "";

test("A18: a page has one high-priority image — the hero's photo; the mark loads at once without it", () => {
  const out = html();
  assert.equal(count(out, /<img [^>]*fetchPriority="high"/g), 1);
  assert.ok(imgTag(out, "/media/clinic.jpg").includes('fetchPriority="high"'), "the photo behind the text is the LCP image");
  const mark = imgTag(out, "/media/logo.svg");
  assert.ok(mark.includes('loading="eager"') && !mark.includes("fetchPriority"), "the mark is on the first screen too, but second in line");
  // With no photo the mark is the page's one image, so it takes the priority.
  const bare = html({ backgroundUrl: null, backgroundSrc: null });
  assert.equal(count(bare, /<img [^>]*fetchPriority="high"/g), 1);
  assert.ok(imgTag(bare, "/media/logo.svg").includes('fetchPriority="high"'));
});

test("A18: a hero that does not open the page asks for no priority and loads its images lazily, in every layout with a photo", () => {
  for (const layout of ["centered", "full-bleed"] as const) {
    const first = html({ layout });
    assert.ok(first.includes('fetchPriority="high"'), `${layout}: the hero that opens the page has the priority`);
    const later = html({ layout, as: "h2" });
    assert.ok(!later.includes("fetchPriority"), `${layout}: a hero further down never asks for it`);
    assert.equal(count(later, /<img [^>]*loading="eager"/g), 0, `${layout}: nor loads at once`);
    assert.ok(count(later, /<img [^>]*loading="lazy"/g) >= 1, `${layout}: lazily`);
  }
});

test("UXF3-C14-Y (C4-10): a split hero that opens the page with no background loads its portrait at once, never with priority", () => {
  const portrait = (over: Partial<Props>) => imgTag(html({ layout: "split", ...over }), "/media/portrait.jpg");
  const opening = portrait(NO_BACKGROUND);
  assert.ok(opening.includes('loading="eager"'), "the portrait is the first screen's photo");
  assert.ok(!opening.includes("fetchPriority"), "eager, not the page's priority image");
  assert.ok(portrait({}).includes('loading="lazy"'), "with a background photo nothing changes");
  assert.ok(portrait({ ...NO_BACKGROUND, as: "h2" }).includes('loading="lazy"'), "a hero further down stays lazy");
});

test("centered: the tagline is optional, and never muted-foreground on a photo", () => {
  assert.ok(html().includes("Ιδιωτικό ιατρείο"));
  assert.ok(!html({ trustLine: undefined }).includes("Ιδιωτικό ιατρείο"));
  assert.ok(!html({ specialty: "" }).includes("MSc, MD, PhDc"));
  assert.ok(html().includes("text-foreground/80") && !html().includes("text-muted-foreground"), "the tagline sits on a photo");
});

test("centered, by default: the buttons below sm only, the pre-WP4 look existing sites keep (plan 36 follow-ups)", () => {
  for (const desktopButtons of [undefined, false]) {
    const out = html({ desktopButtons });
    assert.equal(count(out, /<a /g), 1);
    assert.ok(/class="mt-3 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:hidden"><a /.test(out), "the row is hidden from sm up");
    assert.ok(!out.includes("sm:flex-wrap"));
  }
});

test("centered with desktopButtons: the booking button shows at every width (plan 36 WP4, audit I11), never hidden from sm up", () => {
  const out = html({ desktopButtons: true });
  assert.equal(count(out, /<a /g), 1);
  // `hidden` as a whole class, at any breakpoint (`overflow-hidden` is not one).
  assert.ok(!/[\s"](?:[a-z0-9]+:)*hidden[\s"]/.test(out), "no breakpoint hides the buttons, 1440 px included");
  assert.ok(/class="mt-3 mx-auto flex w-fit max-w-full flex-col items-stretch gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-center"><a /.test(out));
  assert.ok(out.includes('target="_blank"') && out.includes("Κλείστε ραντεβού"));
  assert.ok(!/opacity:0(?![.\d])/.test(out), "no Reveal: the LCP text is visible in the static HTML");
  assert.ok(!html({ doctorAnytimeUrl: null, desktopButtons: true }).includes("sm:flex-row"), "no button, no empty wrapper");
});

test("the Call button (plan 36 WP4): drawn with both a phone and a label, last and outlined, in every layout (the photo look draws one button, so only the first)", () => {
  const callHref = "tel:+302100000000";
  const photoLook = html({ layout: HERO_PHOTO_LAYOUT, callHref, callLabel: "Καλέστε μας" });
  assert.equal(count(photoLook, /<a /g), 1);
  assert.ok(photoLook.includes("doctoranytime.gr") && !photoLook.includes(callHref), "the booking button wins the one place");
  for (const layout of DOCTOR_HERO_LAYOUTS.filter((name) => name !== HERO_PHOTO_LAYOUT)) {
    const out = html({ layout, callHref, callLabel: "Καλέστε μας" });
    assert.equal(count(out, /<a /g), 2, layout);
    assert.ok(out.indexOf("doctoranytime.gr") < out.indexOf(callHref), `${layout}: booking first, the phone after it`);
    const callButton = /<a [^>]*href="tel:\+302100000000"[^>]*>/.exec(out)?.[0] ?? "";
    assert.ok(callButton.includes('data-variant="outline"') && callButton.includes("text-foreground"), layout);
    assert.ok(out.includes("lucide-phone") && out.includes("Καλέστε μας"), layout);
    assert.equal(count(html({ layout, callHref: null, callLabel: "Καλέστε μας" }), /<a /g), 1, `${layout}: no phone, no button`);
    assert.equal(count(html({ layout, callHref, callLabel: "" }), /<a /g), 1, `${layout}: no label, no button`);
  }
  const callOnly = html({ doctorAnytimeUrl: null, callHref, callLabel: "Καλέστε μας" });
  assert.equal(count(callOnly, /<a /g), 1, "the Call button alone still gets its row");
});

test("an empty label leaves the button out, in either layout", () => {
  for (const layout of ["centered", "split"] as const) {
    assert.equal(count(html({ layout, bookDoctorAnytimeLabel: "" }), /<a /g), 0);
    assert.equal(count(html({ layout, doctorAnytimeUrl: null }), /<a /g), 0);
  }
});

test("split keeps today's markup: kicker, portrait box, muted trust line, animated, the portrait alt only when given", () => {
  const out = html({ layout: "split", ...NO_BACKGROUND });
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(out.includes('class="kicker"') && out.includes("aspect-square"));
  assert.ok(out.includes("lg:grid-cols-[1.1fr_0.9fr]") && out.includes("text-muted-foreground") && out.includes("italic"));
  assert.ok(!out.includes("data-hero-layout") && !out.includes("data-hero-scrim") && !out.includes("sm:hidden"));
  assert.ok(!/opacity:0(?![.\d])/.test(out), "Reveal keeps the split hero visible in the server HTML (plan 36 WP4)");
  assert.ok(!out.includes("clinic"), "no background: no photo");
  assert.ok(/<img [^>]*alt=""/.test(out), "no portraitAlt: the portrait stays decorative, as before");
  assert.ok(html({ layout: "split", ...NO_BACKGROUND, portraitAlt: "Πορτραίτο" }).includes('alt="Πορτραίτο"'));
  assert.equal(html({ layout: undefined, ...NO_BACKGROUND }), out, "an omitted layout is the split layout");
});

test("split: the DOM order is the phone order (kicker, name, specialty, portrait, buttons, trust line) and from md the grid puts the blocks back in the left column", () => {
  for (const portraitSize of [undefined, "large"] as const) {
    const out = html({ layout: "split", ...NO_BACKGROUND, hasCalcom: true, callHref: "tel:+302100000000", callLabel: "Καλέστε μας", portraitSize });
    const at = (needle: string) => {
      const index = out.indexOf(needle);
      assert.ok(index >= 0, needle);
      return index;
    };
    const order = [at(">Ουρολογική Κλινική<"), at("<h1"), at(">Ουρολόγος - Χειρουργός"), at("/media/portrait.jpg"), at(">Κλείστε ραντεβού online<"), at(">…στο DoctorAnytime<"), at(">Καλέστε μας<"), at(">Ιδιωτικό ιατρείο")];
    assert.deepEqual([...order].sort((a, b) => a - b), order, "phone order = DOM order (reading and focus)");
    // Phones: no row gap, the portrait carries its own gap above it.
    assert.ok(out.includes("grid-cols-1") && out.includes(" gap-0 ") && out.includes("mt-10 first:mt-0 md:col-start-2 md:row-span-5 md:row-start-1 md:mt-0"), "the portrait's wrapper");
    // md up: head, trust line and buttons are rows 2, 3 and 4 of column 1; the portrait spans all five rows of column 2.
    assert.ok(out.includes("md:col-start-1 md:row-start-4"), "the buttons' box");
    assert.ok(count(out, /md:col-start-1 /g) === 3 && count(out, /md:col-start-2 /g) === 1, "three left blocks, one right");
  }
  // A block with nothing to draw is left out, not drawn empty.
  const bare = html({ layout: "split", ...NO_BACKGROUND, kicker: "", doctorName: "", specialty: "", trustLine: "", doctorAnytimeUrl: null });
  assert.ok(!bare.includes("md:col-start-1"), "no head, trust line or buttons: only the portrait");
});

test("split without a background renders exactly today's markup: no layer, the grid class unchanged, the veil settings ignored", () => {
  const out = html({ layout: "split", ...NO_BACKGROUND });
  assert.equal(html({ layout: "split", ...NO_BACKGROUND, backgroundVeil: 90, backgroundPosition: "top", backgroundFocusX: "right" }), out, "veil, position and focus mean nothing without a photo");
  assert.equal(html({ layout: "split", backgroundUrl: "" }), out, "an empty url is no background");
  for (const part of ["doctor-hero-veil", "doctor-hero-photo", "data-hero-scrim", "bg-background", "opacity:"]) assert.ok(!out.includes(part), part);
  assert.equal(count(out, /<img /g), 1, "the portrait is the only image");
  assert.ok(/<div class="mx-auto grid max-w-6xl /.test(out), "the grid has no `relative` in front of its classes");
  assert.ok(out.includes('class="relative overflow-hidden '), "the section class is unchanged");
});

test("split with a background draws the photo, the veil and the header scrim like centered, under a relative grid", () => {
  const split = html({ layout: "split", backgroundVeil: 83, backgroundPosition: "top" });
  const centered = html({ layout: "centered", backgroundVeil: 83, backgroundPosition: "top" });
  assert.ok(split.includes("/media/clinic.jpg"), "the photo (the stored, possibly blurred, copy)");
  assert.ok(split.includes("opacity:0.83"), "the veil at backgroundVeil %");
  assert.ok(split.includes("object-cover object-top"), "the photo class and position");
  assert.ok(split.includes("data-hero-scrim"), "the header scrim of a hero that opens the page");
  assert.ok(/<div class="relative mx-auto grid max-w-6xl /.test(split), "the text and portrait sit above the layers");
  assert.ok(split.indexOf("opacity:0.83") < split.indexOf("<h1"), "the layers come before the text");
  assert.ok(split.indexOf("opacity:0.83") < split.indexOf("/media/portrait.jpg"), "the portrait is drawn after (above) the layers");
  // The same three layers as centered, byte for byte.
  const layers = (markup: string) => [/<img [^>]*clinic[^>]*>/, /<div [^>]*bg-background[^>]*opacity[^>]*>/, /<div [^>]*data-hero-scrim[^>]*>/].map((re) => re.exec(markup)?.[0]);
  assert.deepEqual(layers(split), layers(centered));
  assert.ok(layers(split).every((layer) => layer !== undefined));
});

test("split with a background and the plain portrait frame: the portrait has no fill and sits above the layers", () => {
  const out = html({ layout: "split", portraitPlain: true });
  assert.ok(out.indexOf("/media/clinic.jpg") < out.indexOf("/media/portrait.jpg"));
  assert.ok(!/aspect-square[^"]*bg-muted/.test(out) && !/bg-muted[^"]*aspect-square/.test(out), "no fill behind the portrait");
});

test("split: the blur variant stored as `background` is the photo drawn, and the veil follows backgroundVeil through doctorHeroInput", () => {
  const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const blurred = "content/media/hero/office-1a2b3c4d-blur-strong.jpg";
  const input = doctorHeroInput({ layout: "split", background: blurred, backgroundSource: "content/media/gallery/office.jpg", backgroundBlur: "strong", backgroundVeil: 83 }, "el", "h1", readers);
  assert.equal(input.backgroundSrc, blurred);
  assert.equal(input.backgroundVeil, 83);
  // The readers resolve the url of a library file; a made-up path has none, so give the preset the url it would get.
  const preset = doctorHeroPreset({ ...input, backgroundUrl: "/media/hero/office-1a2b3c4d-blur-strong.jpg" });
  const tree = JSON.stringify(preset.tree);
  assert.ok(tree.includes("doctor-hero-veil") && tree.includes("doctor-hero-photo"));
  assert.deepEqual((preset.recipes["doctor-hero-veil"] as { style?: unknown }).style, { opacity: 0.83 });
});

test("Cal.com + DoctorAnytime: the on-site button is primary, DoctorAnytime secondary (both layouts)", () => {
  for (const layout of ["centered", "split"] as const) {
    const out = html({ layout, hasCalcom: true });
    assert.equal(count(out, /<a /g), 2, layout);
    assert.ok(out.includes('href="#cal-booking-inline"') && out.includes("…στο DoctorAnytime"), layout);
    assert.ok(out.indexOf("cal-booking-inline") < out.indexOf("doctoranytime.gr"), layout);
  }
});

test("centered keeps a 320 px phone from scrolling sideways: a shrinkable column, wrapping headings, no wide fixed width", () => {
  const out = html();
  assert.ok(/class="[^"]*\bmin-w-0\b[^"]*\bw-full\b[^"]*\bmax-w-4xl\b|class="[^"]*\bmax-w-4xl\b[^"]*\bmin-w-0\b/.test(out), "the column shrinks with the viewport");
  assert.ok(out.includes("[overflow-wrap:break-word]"), "a long name wraps instead of pushing the page sideways");
  // 320 px viewport - 2 x 16 px gutters = 288 px: no fixed width may exceed it.
  for (const m of out.matchAll(/(?:^|[\s:"])(?:min-|max-)?w-\[(\d+)px\]/g)) {
    assert.ok(Number(m[1]) <= 288, `fixed width ${m[0].trim()} would overflow a 320 px phone`);
  }
  for (const cls of ["h-28", "sm:h-36", "md:h-52", "lg:h-[280px]", "w-auto", "max-w-full"]) {
    assert.ok(out.includes(cls), `the mark is sized by height: ${cls}`);
  }
  for (const cls of ["min-h-[26rem]", "sm:min-h-[30rem]", "md:min-h-[36rem]", "lg:min-h-[866px]", "isolate", "overflow-hidden"]) {
    assert.ok(out.includes(cls), `the hero box: ${cls}`);
  }
});

// --- the editor form's field list per layout (p33-34) --------------------------------------------

const BOOK_LABELS = ["bookOnlineLabel", "bookDoctorAnytimeLabel", "bookDoctorAnytimeSecondaryLabel", "callLabel"];

test("the form shows a layout's own props in order: split = text + portrait, centered = the photo controls and no kicker or portrait", () => {
  assert.deepEqual(
    [...heroEditorFields("split")],
    ["kicker", "doctorName", "specialty", "trustLine", "promises", "portrait", "portraitAlt", "portraitSize", "portraitAnimation", "background", "backgroundVeil", "backgroundPosition", "backgroundFocusX", "backdropBehindText", ...BOOK_LABELS],
  );
  assert.deepEqual(
    [...heroEditorFields("centered")],
    ["doctorName", "specialty", "trustLine", "promises", "background", "backgroundVeil", "backgroundPosition", "backgroundFocusX", ...BOOK_LABELS, "desktopButtons"],
  );
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const names = heroEditorFields(layout);
    assert.equal(new Set(names).size, names.length, `${layout}: no prop twice`);
    assert.ok(!names.includes("layout" as HeroEditorProp), `${layout}: the layout choice is not one of its own fields`);
  }
});

test("RS-UI-S24: the colour look's form is the name, the specialty, the trust line, the colour choice and the portrait; the photo look's is the name, the specialty and the photo controls", () => {
  assert.deepEqual([...heroEditorFields(HERO_COLOR_LAYOUT)], ["doctorName", "specialty", "trustLine", "promises", "colorFill", "grain", "portrait", "photoCorners", "portraitAlt", "photoCard", ...BOOK_LABELS]);
  assert.ok(!PRESENT_LAYOUTS.some((layout) => heroEditorFields(layout).includes("photoCorners")), "only the colour look lists the frame corners");
  assert.ok(!heroEditorFields(HERO_PHOTO_LAYOUT).includes("photoCorners"), "the photo look has no frame");
  assert.deepEqual([...heroEditorFields(HERO_PHOTO_LAYOUT)], ["doctorName", "specialty", "promises", "background", "backgroundPosition", "backgroundFocusX", "photoCard", ...BOOK_LABELS]);
  assert.ok(!PRESENT_LAYOUTS.some((layout) => heroEditorFields(layout).includes("photoCard")), "no present form shows the photo card (RS-UI-HERO-CARD)");
  assert.deepEqual([...heroEditorFields("text-only")], ["kicker", "doctorName", "specialty", "trustLine", "promises", ...BOOK_LABELS]);
  assert.deepEqual([...heroEditorFields("full-bleed")], ["kicker", "doctorName", "specialty", "trustLine", "promises", "background", "backgroundPosition", "backgroundFocusX", ...BOOK_LABELS]);
  assert.ok(!PRESENT_LAYOUTS.some((layout) => heroEditorFields(layout).includes(HERO_COLOR_FILL_PROP as HeroEditorProp)), "no present form shows the colour choice");
});

test("RS-UI-S24: the colour choice is strong unless it is exactly 'tint'", () => {
  assert.deepEqual([...HERO_COLOR_FILLS], ["strong", "tint"]);
  assert.equal(HERO_COLOR_FILL_PROP, "colorFill");
  for (const value of HERO_COLOR_FILLS) assert.equal(resolveHeroColorFill(value), value);
  for (const value of [undefined, null, "", "Tint", "soft", 1, {}]) assert.equal(resolveHeroColorFill(value), "strong", JSON.stringify(value));
  assert.equal(resolveHeroLayout(undefined), "split");
  assert.equal(HERO_COLOR_MAX_BUTTONS, 2);
  assert.equal(HERO_PHOTO_MAX_BUTTONS, 1);
});

test("an absent or unknown layout value shows the split form, like the renderer", () => {
  for (const v of [undefined, null, "", "Centered", "diagonal", 1, {}]) {
    assert.deepEqual(heroEditorFields(resolveHeroLayout(v)), heroEditorFields("split"), JSON.stringify(v));
  }
  assert.deepEqual(heroEditorFields(resolveHeroLayout("centered")), heroEditorFields("centered"));
});

/** Each editor prop as a marker that reaches the markup when (and only when) the layout draws the prop. */
const MARKERS: Record<HeroEditorProp, string> = {
  kicker: "MARK-kicker",
  doctorName: "MARK-name",
  specialty: "MARK-specialty",
  trustLine: "MARK-tagline",
  portrait: "MARK-portrait.jpg",
  portraitAlt: "MARK-portrait-alt",
  // The large portrait's grid class (the split layout only).
  portraitSize: "lg:grid-cols-[1fr_1fr]",
  // The portrait's own entrance, on its wrapper (split only).
  portraitAnimation: "data-ra-enter",
  background: "MARK-background.jpg",
  backgroundVeil: "opacity:0.61",
  // The vertical position is a class, the sideways focus an inline style (no new CSS rule on any site).
  backgroundPosition: "object-top",
  backgroundFocusX: "object-position:right top",
  // «Σβήνει πριν το κείμενο»: the photo's own box (split only).
  backdropBehindText: "data-hero-backdrop",
  bookOnlineLabel: "MARK-book-online",
  bookDoctorAnytimeLabel: "MARK-book-anytime",
  bookDoctorAnytimeSecondaryLabel: "MARK-book-anytime-second",
  callLabel: "MARK-call",
  // Only the opted-in centred row wraps and centres its buttons from sm up (the colour row wraps too, AUD-11-e-001, but never centres).
  desktopButtons: "sm:flex-wrap sm:items-center sm:justify-center",
  // The colour look (RS-UI-S24) writes its fill as an attribute on the section.
  colorFill: "data-hero-fill",
  // The ticked points (RS-UI-S25): each one is a line of the list.
  promises: "MARK-promise",
  // The photo card (RS-UI-HERO-CARD), here the rating card's count line.
  photoCard: "MARK-card",
  // The colour look's square frame (only the colour look draws a frame this prop changes).
  photoCorners: "rounded-none",
  // «Υφή» (RS-UI-GRAIN) is drawn by `renderSection`'s wrapper, never by this component.
  grain: "data-section-grain",
};
/** The editor props the hero component does not draw itself. */
const WRAPPER_PROPS: readonly HeroEditorProp[] = ["grain"];

/** The editor props the component draws for `layout`: the markup of a hero with every one of them set, with and without Cal.com (each variant shows different buttons). */
function drawnProps(layout: DoctorHeroLayout): HeroEditorProp[] {
  const all: Props = {
    ...base,
    layout,
    kicker: MARKERS.kicker,
    doctorName: MARKERS.doctorName,
    specialty: MARKERS.specialty,
    trustLine: MARKERS.trustLine,
    portraitSrc: "content/media/MARK-portrait.jpg",
    portraitUrl: "/media/MARK-portrait.jpg",
    portraitAlt: MARKERS.portraitAlt,
    portraitSize: "large",
    portraitAnimation: { enter: { effect: ENTER_EFFECTS[2] } },
    backgroundSrc: "content/media/MARK-background.jpg",
    backgroundUrl: "/media/MARK-background.jpg",
    backgroundVeil: 61,
    backgroundPosition: "top",
    backgroundFocusX: "right",
    backdropBehindText: "clear",
    bookOnlineLabel: MARKERS.bookOnlineLabel,
    bookDoctorAnytimeLabel: MARKERS.bookDoctorAnytimeLabel,
    bookDoctorAnytimeSecondaryLabel: MARKERS.bookDoctorAnytimeSecondaryLabel,
    callLabel: MARKERS.callLabel,
    callHref: "tel:+302100000000",
    desktopButtons: true,
    colorFill: "strong",
    photoSquare: true,
    promises: [MARKERS.promises],
    photoCard: { kind: "rating", average: 4.9, averageText: "4,9", countText: MARKERS.photoCard, starsLabel: "4,9 στα 5" },
  };
  const markup = html({ ...all, hasCalcom: true }) + html({ ...all, hasCalcom: false });
  return (Object.keys(MARKERS) as HeroEditorProp[]).filter((name) => markup.includes(MARKERS[name]));
}

/** The four layouts the renderer drew before RS-UI-S24. */
const PRESENT_LAYOUTS = DOCTOR_HERO_LAYOUTS.filter((layout) => layout !== HERO_COLOR_LAYOUT && layout !== HERO_PHOTO_LAYOUT);
/** The photo look draws one button, so of the four button labels only the first button's two can show (Cal.com's, else DoctorAnytime's); the form still asks for all four, as it does for every layout. */
const PHOTO_LOOK_HIDDEN_LABELS: readonly HeroEditorProp[] = ["bookDoctorAnytimeSecondaryLabel", "callLabel"];

test("the form shows exactly what the component draws: a prop it ignores is hidden, one it draws is editable", () => {
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const listed = heroEditorFields(layout).filter((name) => !WRAPPER_PROPS.includes(name) && (layout !== HERO_PHOTO_LAYOUT || !PHOTO_LOOK_HIDDEN_LABELS.includes(name)));
    assert.deepEqual([...drawnProps(layout)].sort(), [...listed].sort(), layout);
  }
  // Every editor prop belongs to at least one layout's form (so none is unreachable) ...
  const shown = new Set(DOCTOR_HERO_LAYOUTS.flatMap((layout) => heroEditorFields(layout)));
  assert.deepEqual([...shown].sort(), Object.keys(MARKERS).sort());
  // ... and split and centred share the background controls; only split has the kicker and portrait.
  assert.deepEqual(
    (["kicker", "portrait", "portraitAlt", "background", "backgroundVeil", "backgroundPosition", "backgroundFocusX"] as const).map((name) => [
      heroEditorFields("split").includes(name),
      heroEditorFields("centered").includes(name),
    ]),
    [[true, false], [true, false], [true, false], [true, true], [true, true], [true, true], [true, true]],
  );
});

test("portraitSize: absent and \"normal\" draw today's split hero, \"large\" a wider grid, box and sizes (split only), phones unchanged", () => {
  assert.deepEqual([...DOCTOR_HERO_PORTRAIT_SIZES], ["normal", "large"]);
  for (const v of [undefined, null, "", "Large", "huge", 1, {}, "normal"]) assert.equal(resolveHeroPortraitSize(v), "normal", JSON.stringify(v));
  assert.equal(resolveHeroPortraitSize("large"), "large");
  const normal = html({ layout: "split" });
  assert.equal(html({ layout: "split", portraitSize: "normal" }), normal, "normal = absent");
  assert.ok(normal.includes("lg:grid-cols-[1.1fr_0.9fr]") && normal.includes("max-w-sm") && normal.includes("(max-width: 415px) calc(100vw - 32px), (max-width: 767px) 384px, (max-width: 1023px) 38vw, 384px"));
  assert.ok(!normal.includes("lg:max-w-[27.5rem]") && !normal.includes("lg:grid-cols-[1fr_1fr]"));
  const large = html({ layout: "split", portraitSize: "large" });
  assert.ok(large.includes("lg:grid-cols-[1fr_1fr]") && !large.includes("lg:grid-cols-[1.1fr_0.9fr]"));
  assert.ok(large.includes("aspect-square w-full max-w-sm lg:max-w-[27.5rem] overflow-hidden rounded-2xl bg-muted/40"));
  assert.ok(large.includes("(max-width: 415px) calc(100vw - 32px), (max-width: 767px) 384px, (max-width: 1023px) 38vw, 440px") && !large.includes("38vw, 384px"));
  // Only those three strings differ: put the normal ones back and the markup is today's.
  assert.equal(
    large.replace("lg:grid-cols-[1fr_1fr]", "lg:grid-cols-[1.1fr_0.9fr]").replace(" lg:max-w-[27.5rem]", "").replaceAll("38vw, 440px", "38vw, 384px"),
    normal,
  );
  // Phones: the base classes are the same, and no wide fixed width appears (the 320 px overflow check above).
  assert.ok(large.includes("grid-cols-1") && large.includes("w-full"));
  for (const m of large.matchAll(/(?:^|[\s:"])(?:min-|max-)?w-\[(\d+)px\]/g)) assert.ok(Number(m[1]) <= 288, m[0]);
  // The other layouts ignore it.
  for (const layout of ["centered", "full-bleed", "text-only"] as const) {
    assert.equal(html({ layout, portraitSize: "large" }), html({ layout }), layout);
  }
});

test("the split hero centres its text and buttons below md and aligns them left from md; two columns from md", () => {
  for (const portraitSize of [undefined, "large"] as const) {
    const out = html({ layout: "split", hasCalcom: true, portraitSize });
    assert.ok(out.includes("text-center md:col-start-1 md:row-start-2 md:text-left"), "the head box");
    assert.ok(out.includes("text-center md:col-start-1 md:row-start-3 md:text-left"), "the trust line's box");
    assert.ok(out.includes("mx-auto mt-6") && out.includes("md:mx-0"), "the trust line");
    assert.ok(/mx-auto flex w-fit max-w-full flex-col items-stretch [^"]*sm:flex-row [^"]*sm:justify-center md:mx-0 md:justify-start/.test(out), "the button row");
    assert.ok(out.includes("md:grid-cols-[1.15fr_0.85fr] md:grid-rows-[1fr_auto_auto_auto_1fr] md:gap-x-8") && out.includes("lg:gap-x-10"), "tablet: two columns");
    assert.ok(out.includes("md:text-5xl lg:text-6xl"), "the name steps down at tablet width");
    assert.ok(!/items-start/.test(out), "nothing is left-aligned on a phone");
  }
  // Full-bleed keeps its own name size.
  assert.ok(html({ layout: "full-bleed" }).includes("md:text-6xl"));
});

test("the photo position keywords are the list the renderer resolves and styles, in top-centre-bottom order", () => {
  assert.deepEqual([...DOCTOR_HERO_POSITIONS], ["top", "center", "bottom"]);
  for (const position of DOCTOR_HERO_POSITIONS) {
    assert.equal(resolveHeroPosition(position), position);
    assert.ok(heroPositionClass(position).startsWith("object-"));
  }
});

test("the photo's sideways focus: an inline object-position only when a left or right focus is stored; every other hero keeps the three classes and today's markup (DRK1112)", () => {
  assert.deepEqual([...DOCTOR_HERO_FOCUS_X], ["left", "center", "right"]);
  assert.deepEqual(["left", "center", "right", "Left", "", null, undefined, 4].map(resolveHeroFocusX), ["left", "center", "right", "center", "center", "center", "center", "center"]);
  assert.deepEqual(DOCTOR_HERO_POSITIONS.map((position) => heroPositionClass(position)), ["object-top", "object-center", "object-bottom"], "still the three classes: no new rule for any site");
  assert.deepEqual(
    DOCTOR_HERO_POSITIONS.flatMap((position) => DOCTOR_HERO_FOCUS_X.map((focus) => heroObjectPosition(position, focus))),
    ["left top", undefined, "right top", "left center", undefined, "right center", "left bottom", undefined, "right bottom"],
  );
  assert.equal(heroObjectPosition("top", undefined), undefined, "no stored focus: no style");
  const plain = html({ backgroundPosition: "bottom" });
  assert.ok(!plain.includes("object-position"), "a hero without the field draws no inline position");
  assert.equal(html({ backgroundFocusX: "center" }), html(), "a stored centre draws what a hero without the prop draws");
  const left = html({ backgroundPosition: "bottom", backgroundFocusX: "left" });
  assert.ok(left.includes("object-bottom") && left.includes("object-position:left bottom"), "the photo keeps its class and draws the chosen focus inline");
  const full = html({ layout: "full-bleed", backgroundPosition: "top", backgroundFocusX: "right" });
  assert.ok(full.includes("object-position:right top"), "the full-bleed photo too");
});

test("the blur choice: none, soft or strong; any other stored value is none, the photo as it is (DRK1112)", () => {
  assert.deepEqual([...HERO_BLURS], ["none", "soft", "strong"]);
  assert.deepEqual(["none", "soft", "strong", "Soft", "", null, undefined, 1, true].map(resolveHeroBlur), ["none", "soft", "strong", "none", "none", "none", "none", "none", "none"]);
});

// ---- the default centred hero is the pre-WP4 markup (plan 36 follow-ups) ----------------------------------------

/**
 * The operator kept the look of existing sites: a centred hero whose document has no `desktopButtons` key renders,
 * byte for byte, the hero of `doctor-home-<locale>.html` as it was before WP4 (`fa25de9^`). The two files are that
 * hero, cut out of the old goldens; the sample document itself now opts in (`desktopButtons: true`).
 */
test("golden: the doctor example's centred hero without `desktopButtons` is the pre-WP4 markup", () => {
  for (const locale of ["el", "en"] as const) {
    const document = structuredClone(doctorExample) as { pages: Array<{ slug: string; sections: Array<{ type: string; props: Record<string, unknown> }> }> };
    const hero = document.pages.find((page) => page.slug === "home")?.sections.find((section) => section.type === "doctor-hero");
    assert.ok(hero && hero.props.desktopButtons === true, "the sample opts in");
    delete hero.props.desktopButtons;
    const readers = createReaders(parseContent(document), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
    const out = renderToStaticMarkup(inMessages(registry["doctor-hero"]({ props: readers.getPage("home", locale)!.sections[0].props, locale, as: "h1", readers }), locale));
    // Rendered alone, React hoists the hero's image preloads in front of it; on the page they sit in the head.
    const section = out.replace(/^(<link [^>]*>)+/, "");
    const golden = readFileSync(`src/lib/test-fixtures/golden/doctor-hero/centered-default-${locale}.html`, "utf8");
    assert.equal(section, golden, locale);
  }
});

test("a hero that is not the first section is an <h2> with no header space, in every layout (SECTA-03, BUILD-01)", () => {
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const first = html({ layout });
    assert.equal(count(first, /<h1[ >]/g), 1, `${layout}: the first section opens the page with the one <h1>`);
    assert.ok(first.includes("pt-24"), `${layout}: first = the space under the fixed header`);
    assert.equal(html({ layout, as: "h1" }), first, `${layout}: an explicit h1 is the default`);

    const later = html({ layout, as: "h2" });
    assert.equal(count(later, /<h1[ >]/g), 0, `${layout}: no second <h1>`);
    assert.equal(count(later, /<h2[ >]/g), 1, `${layout}: the name is an <h2>`);
    assert.ok(later.includes("Δρ. Ιωάννης Παπαδόπουλος</h2>"), layout);
    assert.ok(!later.includes("pt-24") && !later.includes("md:pt-28"), `${layout}: the header space goes`);
    assert.ok(later.includes("pt-12"), `${layout}: an ordinary section gap instead`);
    assert.ok(!later.includes("data-hero-scrim"), `${layout}: the header scrim only belongs under the header`);
  }
});

test("the registry gives the hero the heading its place on the page decides", () => {
  const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const hero = readers.getPage("home", "el")!.sections.find((section) => section.type === "doctor-hero")!;
  const draw = (as: "h1" | "h2") => renderToStaticMarkup(inMessages(registry["doctor-hero"]({ props: hero.props, locale: "el", as, readers })));
  assert.equal(count(draw("h1"), /<h1[ >]/g), 1);
  assert.equal(count(draw("h2"), /<h1[ >]/g), 0);
  assert.equal(count(draw("h2"), /<h2[ >]/g), 1);
});

// --- the registry hands the colour look its cut-out video (RS-UI-HERO-VIDEO) -------------------------------------------

const VIDEO_PROPS = { layout: HERO_COLOR_LAYOUT, portrait: "content/media/doctor/portrait.svg", portraitVideo: ["content/media/video/clip.webm"] };

test("the registry hands the video's files only to the colour look with its still photo and a playable file", () => {
  const readers = readersOf(() => {});
  const input = (props: Record<string, unknown>) => doctorHeroInput(props, "el", "h1", readers);
  assert.deepEqual(input(VIDEO_PROPS).portraitVideoData, { form: "transparent", webm: { src: "/media/video/clip.webm", type: "video/webm" } });
  for (const props of [
    { ...VIDEO_PROPS, layout: "split" },
    { ...VIDEO_PROPS, layout: HERO_PHOTO_LAYOUT },
    { ...VIDEO_PROPS, portrait: null },
    { ...VIDEO_PROPS, portraitVideo: ["content/media/uploads/clip.webm"] },
    { ...VIDEO_PROPS, portraitVideo: undefined },
  ]) {
    assert.equal("portraitVideoData" in input(props), false, JSON.stringify(props));
  }
});

test("the page waits for the still only: the server draws its <img> and an empty video box, and no <video>", async () => {
  await loadLazyComponents();
  const readers = readersOf(() => {});
  const drawn = (props: Record<string, unknown>) => renderToStaticMarkup(inMessages(createElement(DoctorHero, doctorHeroInput(props, "el", "h1", readers))));
  const moving = drawn(VIDEO_PROPS);
  const still = drawn({ ...VIDEO_PROPS, portraitVideo: undefined });
  assert.match(moving, /<img[^>]*><div data-hero-video-box=""><\/div>/);
  assert.doesNotMatch(moving, /<video/);
  assert.equal(moving.replace('<div data-hero-video-box=""></div>', "").replace(' data-hero-video-frame=""', ""), still);
});

test("only a site that stores a video carries the video stylesheet", () => {
  assert.ok(!readersOf(() => {}).getThemeStyleSheet().includes("data-hero-video"));
  const withVideo = readersOf((content) => {
    const hero = (content.pages[0].sections as { type: string; props: Record<string, unknown> }[]).find((section) => section.type === "doctor-hero")!;
    Object.assign(hero.props, VIDEO_PROPS);
  });
  assert.ok(withVideo.getThemeStyleSheet().includes(heroVideoStyleSheet(true)));
});

// ---- the portrait's own entrance (RS-ANIM-08) ---------------------------------------------------

const PORTRAIT_ENTRANCE = { enter: { effect: ENTER_EFFECTS[2], trigger: "load", duration: 800 } } as const;
/** The `<img>` tags of a markup, with their attributes. */
const imageTags = (markup: string) => markup.match(/<img[^>]*>/g) ?? [];

test("portraitAnimation: the split hero's portrait wrapper (frame and photo) carries the entrance as its own attributes, and nothing else of the hero does; absent = today's markup", () => {
  const plain = html({ layout: "split" });
  assert.equal(html({ layout: "split", portraitAnimation: undefined }), plain, "an undefined key draws what no key draws");
  assert.ok(!plain.includes("data-ra-"), "no key, no attribute");
  const animated = html({ layout: "split", portraitAnimation: PORTRAIT_ENTRANCE });
  const [photo] = imageTags(animated).filter((tag) => tag.includes("portrait"));
  assert.ok(photo, "the portrait is drawn");
  assert.ok(!photo.includes("data-ra-"), "the photo does not move inside its own frame");
  const [wrapper] = animated.match(/<div[^>]*data-ra-enter=[^>]*>/g) ?? [];
  assert.ok(wrapper, "the wrapper of the frame carries the entrance");
  assert.match(wrapper, new RegExp(`data-ra-enter="${ENTER_EFFECTS[2]}"`));
  assert.match(wrapper, /data-ra-enter-on="load"/);
  assert.match(wrapper, /--ra-enter-dur:800ms/);
  assert.ok(animated.indexOf(wrapper) < animated.indexOf(photo), "the frame and the photo come after the wrapper's opening tag, inside it");
  assert.equal(count(animated, /data-ra-enter=/g), 1, "the name, texts and buttons are not animated");
});

test("portraitAnimation: an entrance replaces the level's reveal on the portrait wrapper (a plain div); without one it stays the reveal", () => {
  const tagOf = (portraitAnimation?: typeof PORTRAIT_ENTRANCE) => {
    const recipe = doctorHeroPreset({ ...base, layout: "split", ...(portraitAnimation ? { portraitAnimation } : {}) }).recipes["doctor-hero-portrait-reveal"];
    return typeof recipe === "string" ? undefined : recipe?.tag;
  };
  assert.equal(tagOf(PORTRAIT_ENTRANCE), "div");
  assert.equal(tagOf(), "reveal");
});

test("portraitAnimation: the other layouts ignore it, and the registry hands over only a valid entrance (a hover, a play or a typo is not drawn)", () => {
  for (const layout of ["centered", "full-bleed", "text-only"] as const) {
    assert.equal(html({ layout, portraitAnimation: PORTRAIT_ENTRANCE }), html({ layout }), layout);
  }
  const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  const input = (portraitAnimation?: unknown) => doctorHeroInput({ layout: "split", ...(portraitAnimation === undefined ? {} : { portraitAnimation }) }, "el", "h1", readers);
  assert.equal("portraitAnimation" in input(), false, "no stored key, no input key");
  assert.deepEqual(input(PORTRAIT_ENTRANCE).portraitAnimation, PORTRAIT_ENTRANCE);
  for (const bad of [{ hover: { effect: HOVER_EFFECTS[1] } }, { enter: { effect: ENTER_EFFECTS[2] }, hover: { effect: HOVER_EFFECTS[1] } }, { enter: { effect: "nope" } }, {}, "slide", null]) {
    assert.equal("portraitAnimation" in input(bad), false, JSON.stringify(bad));
  }
});

test("backdropBehindText: absent and \"all\" draw today's split hero byte for byte; \"clear\" puts the photo in its own box in the grid, ending before the text (split with a photo only)", () => {
  assert.deepEqual([...DOCTOR_HERO_BACKDROP_TEXT], ["all", "clear"]);
  for (const value of [undefined, null, "", "Clear", "none", 1, {}, "all"]) assert.equal(resolveHeroBackdropText(value), "all", JSON.stringify(value));
  assert.equal(resolveHeroBackdropText("clear"), "clear");
  const today = html({ layout: "split" });
  assert.equal(html({ layout: "split", backdropBehindText: "all" }), today, "all = absent");
  assert.ok(!today.includes("data-hero-backdrop"));
  // The prop is read into the input only when chosen (a site that never chose one serialises as before).
  const readers = createReaders(parseContent(doctorExample), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => 0 });
  const input = (value?: unknown) => doctorHeroInput({ layout: "split", ...(value === undefined ? {} : { backdropBehindText: value }) }, "el", "h1", readers);
  assert.equal("backdropBehindText" in input(), false);
  assert.equal("backdropBehindText" in input("all"), false);
  assert.equal("backdropBehindText" in input("typo"), false);
  assert.equal(input("clear").backdropBehindText, "clear");
  // «Σβήνει πριν το κείμενο»: the photo, veil and scrim are inside one decorative box that is the grid's last child, the grid is isolated so the box sits under the text.
  const clear = html({ layout: "split", backdropBehindText: "clear" });
  const grid = clear.match(/<div class="relative isolate mx-auto grid[^"]*">([\s\S]*)<\/div><\/section>/)?.[1] ?? "";
  assert.ok(grid, "the grid is relative and isolate");
  const backdropAt = grid.indexOf("data-hero-backdrop");
  assert.ok(backdropAt > grid.indexOf("Ιδιωτικό ιατρείο"), "the box comes after the text blocks (a first child would break the portrait's first:mt-0)");
  assert.match(grid.slice(grid.lastIndexOf("<div", backdropAt), grid.indexOf(">", backdropAt)), /class="pointer-events-none absolute -z-10 [^"]*-top-24 md:-top-28"/);
  assert.ok(grid.slice(grid.lastIndexOf("<div", backdropAt), grid.indexOf(">", backdropAt)).includes('aria-hidden="true"'), "decorative");
  assert.ok(grid.slice(backdropAt).includes("clinic.jpg") && grid.slice(backdropAt).includes("opacity:0.7"), "the photo and the veil are inside the box");
  assert.ok(!clear.slice(0, clear.indexOf("relative isolate")).includes("clinic.jpg"), "the photo is no longer a child of the section");
  // Below md the blocks name their rows (head 1, portrait 2, buttons 3, bio 4) and the bio keeps its 5rem gap; from md the placement is the hero's own.
  for (const classes of ["row-start-1 text-center md:col-start-1 md:row-start-2", "row-start-2 mt-10 first:mt-0 md:col-start-2 md:row-span-5 md:row-start-1", "row-start-3 md:col-start-1 md:row-start-4", "row-start-4 text-center md:col-start-1 md:row-start-3", "mt-20 max-w-lg", "md:mt-6"]) {
    assert.ok(clear.includes(classes), classes);
  }
  // Other layouts and a hero without a photo ignore the prop.
  for (const layout of ["centered", "full-bleed", "text-only"] as const) assert.equal(html({ layout, backdropBehindText: "clear" }), html({ layout }), layout);
  assert.equal(html({ layout: "split", ...NO_BACKGROUND, backdropBehindText: "clear" }), html({ layout: "split", ...NO_BACKGROUND }), "no photo, nothing to end");
});

test("backdropBehindText clear with no bio: the box ends at the section's own bottom padding (-bottom-12) and fades over 3rem, not below it (the photo is not cut off on a phone)", () => {
  const boxOf = (over: Partial<Props>) => {
    const markup = html({ layout: "split", backdropBehindText: "clear", ...over });
    const at = markup.indexOf("data-hero-backdrop=");
    return markup.slice(markup.lastIndexOf("<div", at), markup.indexOf(">", at));
  };
  const withBio = boxOf({});
  assert.ok(withBio.includes(" -bottom-20 ") && !withBio.includes("-bottom-12") && !withBio.includes("data-hero-backdrop-no-bio"), "with a bio the box ends 5rem under the buttons, the bio's margin");
  for (const noBio of [{ trustLine: undefined }, { trustLine: "" }]) {
    const box = boxOf(noBio);
    assert.ok(box.includes(" -bottom-12 ") && !box.includes("-bottom-20") && box.includes("data-hero-backdrop-no-bio"), JSON.stringify(noBio));
    assert.ok(box.includes("md:-bottom-14"), "from md the box still ends at the section's md padding");
  }
});

// --- the colour look «Χρώμα και φωτογραφία» (RS-UI-S24) ---------------------------------------------------------------

type PartNode = { id: string; children?: PartNode[] };
type ColorRecipe = { className: string; level?: string; attributes?: Record<string, string | boolean>; picture?: { fill?: boolean; eager?: boolean; priority?: boolean } };

/** The ids of a part tree, depth first. */
const idsOf = (part: PartNode): string[] => [part.id, ...(part.children ?? []).flatMap(idsOf)];
const colorPreset = (over: Partial<Props> = {}) => doctorHeroPreset({ ...base, layout: HERO_COLOR_LAYOUT, hasCalcom: false, ...over });
/** A part's recipe as an object (a plain class string is its class). */
const colorRecipe = (preset: ReturnType<typeof doctorHeroPreset>, id: string): ColorRecipe => {
  const recipe = preset.recipes[id];
  return typeof recipe === "string" ? { className: recipe } : (recipe as ColorRecipe);
};
const childIds = (preset: ReturnType<typeof doctorHeroPreset>, id: string) => {
  const find = (part: PartNode): PartNode | undefined => (part.id === id ? part : part.children?.map(find).find(Boolean));
  return (find(preset.tree as PartNode)?.children ?? []).map((child) => child.id);
};

test("the colour look's root: its recipe class and attributes follow the fill (strong unless it is 'tint') and the heading level", () => {
  for (const fill of [undefined, "strong", "tint"] as const) {
    for (const as of ["h1", "h2"] as const) {
      const preset = colorPreset({ colorFill: fill, as });
      const resolved = fill ?? "strong";
      const root = colorRecipe(preset, "doctor-hero");
      assert.equal(root.className, heroColorClass(HERO_TOP_SPACE[as], resolved));
      const ink = resolved === "strong" ? { "data-hero-ink": "light" } : {};
      assert.deepEqual(root.attributes, { "data-hero-layout": "color-photo", "data-hero-fill": resolved, ...ink });
    }
  }
  // RS-UI-HDR-OVER: only the colour that carries white text asks for light header text.
  assert.ok(html({ layout: HERO_COLOR_LAYOUT, as: "h1" }).includes('data-hero-ink="light"'));
  for (const props of [{ layout: HERO_COLOR_LAYOUT, colorFill: "tint" }, { layout: HERO_PHOTO_LAYOUT }, { layout: "full-bleed" }, { layout: "split" }] as const) {
    assert.ok(!html(props).includes("data-hero-ink"), JSON.stringify(props));
  }
  assert.ok(heroColorClass(HERO_TOP_SPACE.h1, "strong").includes("bg-[color:var(--site-strong,#262626)] text-white"));
  assert.ok(heroColorClass(HERO_TOP_SPACE.h1, "tint").includes("bg-[color:var(--tone-tint,var(--surface))] text-foreground"));
  assert.ok(heroColorClass(HERO_TOP_SPACE.h1, "strong").includes("pt-24 md:pt-28"));
  assert.ok(heroColorClass(HERO_TOP_SPACE.h2, "strong").includes("pt-12 md:pt-14"), "a hero that is not first has no header space");
});

test("the colour look: the text comes first, then the photo; the text holds the name, the specialty, the short text and the buttons", () => {
  const preset = colorPreset();
  assert.deepEqual(childIds(preset, "doctor-hero"), ["doctor-hero-grid"]);
  assert.deepEqual(childIds(preset, "doctor-hero-grid"), ["doctor-hero-text", "doctor-hero-photo-box"]);
  assert.deepEqual(childIds(preset, "doctor-hero-text"), ["doctor-hero-name", "doctor-hero-specialty", "doctor-hero-trust", "doctor-hero-buttons"]);
  assert.equal(colorRecipe(preset, "doctor-hero-name").level, "h1");
  assert.equal(colorRecipe(colorPreset({ as: "h2" }), "doctor-hero-name").level, "h2");
  const out = html({ layout: HERO_COLOR_LAYOUT, as: "h1" });
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(out.includes('data-hero-layout="color-photo"') && out.includes('data-hero-fill="strong"'));
  assert.ok(out.indexOf("Δρ. Ιωάννης Παπαδόπουλος") < out.indexOf("/media/portrait.jpg"), "the text first on a phone");
  assert.ok(html({ layout: HERO_COLOR_LAYOUT, colorFill: "tint" }).includes('data-hero-fill="tint"'));
});

test("the colour look's text colours follow the fill", () => {
  for (const fill of ["strong", "tint"] as const) {
    const preset = colorPreset({ colorFill: fill });
    assert.equal(colorRecipe(preset, "doctor-hero-specialty").className, HERO_COLOR_SPECIALTY_CLASS[fill]);
    assert.equal(colorRecipe(preset, "doctor-hero-trust").className, HERO_COLOR_TRUST_CLASS[fill]);
  }
  assert.ok(HERO_COLOR_SPECIALTY_CLASS.strong.includes("text-white") && !HERO_COLOR_SPECIALTY_CLASS.tint.includes("text-white"));
  assert.ok(HERO_COLOR_TRUST_CLASS.strong.includes("text-white") && HERO_COLOR_TRUST_CLASS.tint.includes("text-muted-foreground"));
});

/** A booking row with all three buttons labelled (the shape `limitButtons` takes). */
function bookingFacts(): NonNullable<Parameters<typeof limitButtons>[0]> {
  return {
    calcomLabel: "Online",
    calcomHref: "#cal-booking-inline",
    doctorAnytimeLabel: "DoctorAnytime",
    doctorAnytimeVariant: "outline",
    doctorAnytimeUrl: "https://www.doctoranytime.gr/d/x",
    callLabel: "Καλέστε",
    callHref: "tel:+302100000000",
  };
}

test("the colour look draws at most two buttons, in the order Cal.com, DoctorAnytime, call", () => {
  const all = { hasCalcom: true, callHref: "tel:+302100000000", callLabel: "Καλέστε μας" };
  assert.deepEqual(childIds(colorPreset(all), "doctor-hero-buttons"), ["doctor-hero-buttons-book", "doctor-hero-buttons-doctoranytime"]);
  const noCalcom = { hasCalcom: false, callHref: "tel:+302100000000", callLabel: "Καλέστε μας" };
  assert.deepEqual(childIds(colorPreset(noCalcom), "doctor-hero-buttons"), ["doctor-hero-buttons-doctoranytime", "doctor-hero-buttons-call"]);
  assert.ok(!idsOf(colorPreset({ doctorAnytimeUrl: null, bookOnlineLabel: "", callLabel: "" }).tree as PartNode).includes("doctor-hero-buttons"), "no button, no row");
  assert.equal(limitButtons(null, 2), null);
  const three = bookingFacts();
  assert.deepEqual(limitButtons(three, 2), { ...three, callLabel: "" });
  assert.deepEqual(limitButtons(three, 1), { ...three, doctorAnytimeLabel: "", callLabel: "" });
  assert.deepEqual(limitButtons({ ...three, calcomLabel: "" }, 2), { ...three, calcomLabel: "" });
  assert.equal(limitButtons({ ...three, calcomLabel: "", doctorAnytimeLabel: "", callLabel: "" }, 1), null);
});

test("the colour look's photo: a cut-out stands on the lower edge, any other photo fills a rounded frame, no portrait draws no photo box", () => {
  const cutout = colorPreset({ portraitFree: true });
  assert.equal(colorRecipe(cutout, "doctor-hero-photo-box").className, HERO_COLOR_CUTOUT_BOX_CLASS);
  assert.equal(colorRecipe(cutout, "doctor-hero-portrait").className, HERO_COLOR_CUTOUT_CLASS);
  assert.ok(HERO_COLOR_CUTOUT_CLASS.includes("object-contain") && HERO_COLOR_CUTOUT_CLASS.includes("object-bottom"));
  assert.equal(colorRecipe(cutout, "doctor-hero-portrait").picture?.fill, false);
  const framed = colorPreset({});
  assert.equal(colorRecipe(framed, "doctor-hero-photo-box").className, HERO_COLOR_FRAME_BOX_CLASS);
  assert.ok(HERO_COLOR_FRAME_BOX_CLASS.includes("rounded-3xl") && HERO_COLOR_FRAME_BOX_CLASS.includes("relative"));
  assert.equal(colorRecipe(framed, "doctor-hero-portrait").className, "object-cover");
  assert.equal(colorRecipe(framed, "doctor-hero-portrait").picture?.fill, true);
  for (const preset of [cutout, framed]) {
    assert.equal(colorRecipe(preset, "doctor-hero-portrait").picture?.priority, undefined, "never the priority image");
    assert.equal(colorRecipe(preset, "doctor-hero-portrait").picture?.eager, true, "it loads at once when the hero opens the page");
  }
  assert.equal(colorRecipe(colorPreset({ as: "h2" }), "doctor-hero-portrait").picture?.eager, false);
  const none = colorPreset({ portraitUrl: null, portraitSrc: null });
  assert.deepEqual(childIds(none, "doctor-hero-grid"), ["doctor-hero-text"]);
  assert.ok(!idsOf(none.tree as PartNode).includes("doctor-hero-photo-box"));
});

test("the colour look keeps a 320 px phone from scrolling sideways: a shrinkable text column, wrapping name, no fixed width", () => {
  assert.ok(HERO_COLOR_TEXT_CLASS.includes("min-w-0") && HERO_COLOR_NAME_CLASS.includes("break-words"));
  assert.ok(HERO_COLOR_GRID_CLASS.includes("grid-cols-1") && HERO_COLOR_GRID_CLASS.includes("md:grid-cols-[1.1fr_0.9fr]"));
  assert.ok(HERO_COLOR_BUTTONS_CLASS.includes("flex-col"));
  // AUD-11-e-001: from sm the buttons wrap instead of running under the photo; the strong row inherits it.
  assert.ok(HERO_COLOR_BUTTONS_CLASS.includes("sm:flex-row") && HERO_COLOR_BUTTONS_CLASS.includes("sm:flex-wrap"));
  assert.ok(HERO_COLOR_STRONG_BUTTONS_CLASS.includes("sm:flex-row") && HERO_COLOR_STRONG_BUTTONS_CLASS.includes("sm:flex-wrap"));
  // On the strong colour the filled button, which can be that very colour, keeps a white edge; the tint field adds none.
  const buttonsOf = (colorFill: "strong" | "tint") => colorRecipe(colorPreset({ colorFill, hasCalcom: true }), "doctor-hero-buttons").className;
  assert.ok(buttonsOf("strong").includes("[&_.bg-primary]:border-white/80"));
  assert.equal(buttonsOf("tint"), HERO_COLOR_BUTTONS_CLASS);
  // AUD-12-d-003: the focus ring is white on the strong colour (the gold ring vanished on it); the tint row keeps the gold one.
  assert.ok(HERO_COLOR_STRONG_BUTTONS_CLASS.includes("[&_.site-button:focus-visible]:outline-white"));
  assert.ok(!HERO_COLOR_BUTTONS_CLASS.includes("outline-white"));
  assert.ok(!/(^| )w-\[\d/.test(`${HERO_COLOR_GRID_CLASS} ${HERO_COLOR_TEXT_CLASS} ${HERO_COLOR_FRAME_BOX_CLASS}`));
  assert.ok(!HERO_COLOR_CUTOUT_CLASS.includes("-z-") && !HERO_COLOR_FRAME_BOX_CLASS.includes("-z-"), "no negative z-index on the photo");
});

// --- the photo look «Φωτογραφία, κείμενο κάτω αριστερά» (RS-UI-S24) -------------------------------------------------------

test("the photo look draws a name with a very long word smaller, and every other name as before", () => {
  const classOf = (doctorName: string) => colorRecipe(photoPreset({ doctorName }), "doctor-hero-name").className;
  for (const name of ["Δρ. Ιωάννης Παπαδόπουλος", "Αναστασία Παπαδοπούλου-Κωνσταντινίδη"]) {
    assert.equal(classOf(name), heroRecipes.HERO_NAME_CLASS, name);
  }
  const long = classOf("Δρ. Ιωάννης Παπαδημητρακόπουλος");
  assert.notEqual(long, heroRecipes.HERO_NAME_CLASS);
  assert.ok(long.includes("sm:text-5xl") && !long.includes("md:text-6xl"), "never the largest size: the column is 42rem wide");
});

const photoPreset = (over: Partial<Props> = {}) => doctorHeroPreset({ ...base, layout: HERO_PHOTO_LAYOUT, hasCalcom: false, ...over });

test("the photo look's root: its recipe, then the photo and fade, the header scrim (opening the page only) and the text box", () => {
  for (const as of ["h1", "h2"] as const) {
    const preset = photoPreset({ as });
    const root = colorRecipe(preset, "doctor-hero");
    assert.equal(root.className, heroPhotoLowClass(HERO_TOP_SPACE[as]));
    assert.deepEqual(root.attributes, { "data-hero-layout": "photo-low" });
    const expected = as === "h1" ? ["doctor-hero-background", "doctor-hero-scrim", "doctor-hero-box"] : ["doctor-hero-background", "doctor-hero-box"];
    assert.deepEqual(childIds(preset, "doctor-hero"), expected, as);
    assert.deepEqual(childIds(preset, "doctor-hero-background"), ["doctor-hero-photo", "doctor-hero-fade"]);
  }
  const preset = photoPreset();
  assert.equal(colorRecipe(preset, "doctor-hero-fade").className, HERO_PHOTO_LOW_FADE_CLASS);
  assert.deepEqual(colorRecipe(preset, "doctor-hero-fade").attributes, { "aria-hidden": "true" });
  assert.equal(colorRecipe(preset, "doctor-hero-scrim").className, HERO_FULL_BLEED_SCRIM_CLASS, "the same header scrim as the full-bleed look");
  assert.equal(colorRecipe(preset, "doctor-hero-photo").picture?.priority, true, "the photo that opens the page is its priority image");
  assert.equal(colorRecipe(photoPreset({ as: "h2" }), "doctor-hero-photo").picture?.priority, false);
  assert.ok(HERO_PHOTO_LOW_FADE_CLASS.includes("from-black/60") && HERO_PHOTO_LOW_FADE_CLASS.includes("bg-linear-to-t"), "a fixed dark fade, whatever the palette");
  assert.ok(heroPhotoLowClass(HERO_TOP_SPACE.h1).includes("min-h-[85svh]") && heroPhotoLowClass(HERO_TOP_SPACE.h1).includes("items-end"));
});

test("the photo look's photo follows the position and the sideways focus, like the full-bleed look", () => {
  const preset = photoPreset({ backgroundPosition: "top", backgroundFocusX: "right" });
  assert.ok(colorRecipe(preset, "doctor-hero-photo").className.includes("object-top"));
  const html = renderToStaticMarkup(inMessages(createElement(DoctorHero, { ...base, layout: HERO_PHOTO_LAYOUT, backgroundPosition: "top", backgroundFocusX: "right" })));
  assert.ok(html.includes("object-position:right top"));
});

test("the photo look's text box holds the name, the specialty and at most one button; no kicker, no trust line", () => {
  const preset = photoPreset({ hasCalcom: true, callHref: "tel:+302100000000", callLabel: "Καλέστε μας" });
  assert.deepEqual(childIds(preset, "doctor-hero-box"), ["doctor-hero-text"]);
  assert.deepEqual(childIds(preset, "doctor-hero-text"), ["doctor-hero-name", "doctor-hero-specialty", "doctor-hero-buttons"]);
  assert.deepEqual(childIds(preset, "doctor-hero-buttons"), ["doctor-hero-buttons-book"], "Cal.com first");
  assert.deepEqual(childIds(photoPreset({ callHref: "tel:+302100000000", callLabel: "Καλέστε μας" }), "doctor-hero-buttons"), ["doctor-hero-buttons-doctoranytime"]);
  assert.deepEqual(childIds(photoPreset({ doctorAnytimeUrl: null, callHref: "tel:+302100000000", callLabel: "Καλέστε μας" }), "doctor-hero-buttons"), ["doctor-hero-buttons-call"]);
  const out = html({ layout: HERO_PHOTO_LAYOUT, hasCalcom: true });
  assert.ok(!out.includes("Ουρολογική Κλινική") && !out.includes("Ιδιωτικό ιατρείο στον Νέο Κόσμο."), "neither the kicker nor the trust line");
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.equal(colorRecipe(preset, "doctor-hero-name").level, "h1");
  assert.equal(colorRecipe(photoPreset({ as: "h2" }), "doctor-hero-name").level, "h2");
  assert.equal(colorRecipe(preset, "doctor-hero-box").className, HERO_PHOTO_LOW_BOX_CLASS);
  assert.equal(colorRecipe(preset, "doctor-hero-text").className, HERO_PHOTO_LOW_TEXT_CLASS);
});

test("the photo look without a photo is the dark band: white text on neutral-900, no photo and no fade", () => {
  const preset = photoPreset(NO_BACKGROUND);
  assert.deepEqual(childIds(preset, "doctor-hero"), ["doctor-hero-scrim", "doctor-hero-box"]);
  assert.ok(!idsOf(preset.tree as PartNode).includes("doctor-hero-photo") && !idsOf(preset.tree as PartNode).includes("doctor-hero-fade"));
  const root = colorRecipe(preset, "doctor-hero").className;
  assert.ok(root.includes("bg-neutral-900") && root.includes("text-white"));
});

// --- the registry hands the colour look its fill (RS-UI-S24) ----------------------------------------------------------

const fillReaders = () => createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });

test("doctorHeroInput: the colour look gets its fill ('tint', else 'strong'), and no other layout gets the key at all", () => {
  const readers = fillReaders();
  assert.equal(doctorHeroInput({ layout: "color-photo", colorFill: "tint" }, "el", "h1", readers).colorFill, "tint");
  assert.equal(doctorHeroInput({ layout: "color-photo" }, "el", "h1", readers).colorFill, "strong");
  assert.equal(doctorHeroInput({ layout: "color-photo", colorFill: "odd" }, "el", "h1", readers).colorFill, "strong");
  for (const layout of ["split", "centered", "full-bleed", "text-only", "photo-low", undefined]) {
    const input = doctorHeroInput({ layout, colorFill: "tint" }, "el", "h1", readers);
    assert.equal("colorFill" in input, false, String(layout));
  }
});

test("doctorHeroInput: a hero that never had a colour fill hands over the same input as before (no new key)", () => {
  const readers = fillReaders();
  for (const layout of ["split", "centered", "full-bleed", "text-only"]) {
    const input = doctorHeroInput({ layout }, "el", "h1", readers);
    assert.ok(!Object.keys(input).includes("colorFill"), layout);
    assert.equal(JSON.stringify(input), JSON.stringify(doctorHeroInput({ layout, colorFill: "tint" }, "el", "h1", readers)), `${layout}: a stray colorFill changes nothing`);
  }
});

test("a colour-look hero from the registry draws its fill, and the fill follows the stored value", () => {
  const readers = fillReaders();
  const draw = (props: Record<string, unknown>) =>
    renderToStaticMarkup(inMessages(createElement(DoctorHero, doctorHeroInput({ doctorName: "Δρ. Ιωάννης", ...props }, "el", "h1", readers))));
  assert.ok(draw({ layout: "color-photo" }).includes('data-hero-fill="strong"'));
  assert.ok(draw({ layout: "color-photo", colorFill: "tint" }).includes('data-hero-fill="tint"'));
  assert.ok(!draw({ layout: "centered", colorFill: "tint" }).includes("data-hero-fill"));
});

test("switching a first screen back: the layout key (and the fill) removed after a new look draws byte for byte the hero that never had them (RS-UI-S24)", () => {
  const readers = fillReaders();
  const draw = (props: Record<string, unknown>) => renderToStaticMarkup(inMessages(createElement(DoctorHero, doctorHeroInput(props, "el", "h1", readers))));
  const never = { doctorName: "Δρ. Ιωάννης", trustLine: "Μία σύντομη πρόταση.", bookOnlineLabel: "Κλείστε ραντεβού online" };
  for (const look of [{ layout: "color-photo", colorFill: "tint" }, { layout: "color-photo" }, { layout: "photo-low" }]) {
    const switched: Record<string, unknown> = { ...never, ...look };
    assert.notEqual(draw(switched), draw(never), `${look.layout} draws something else`);
    for (const key of Object.keys(look)) delete switched[key];
    assert.equal(draw(switched), draw(never), `${look.layout}: switched back`);
  }
});

// --- «Σημεία με τικ» (RS-UI-S25) ----------------------------------------------------------------------------------------

test("heroPromises: the trimmed, non-empty `text` of each row in order, at most five; anything that is not a list is none", () => {
  assert.equal(HERO_PROMISES_PROP, "promises");
  assert.equal(HERO_PROMISES_MAX, 5);
  assert.deepEqual(heroPromises([{ text: " A " }, { text: "" }, { text: "B" }]), ["A", "B"]);
  assert.deepEqual(heroPromises([{ text: "1" }, { text: "2" }, { text: "3" }, { text: "4" }, { text: "5" }, { text: "6" }, { text: "7" }]), ["1", "2", "3", "4", "5"]);
  assert.deepEqual(heroPromises([{ text: "" }, { text: "  " }, { text: "1" }, { text: "2" }, { text: "3" }, { text: "4" }, { text: "5" }, { text: "6" }]), ["1", "2", "3", "4", "5"], "blank rows do not use up a place");
  assert.deepEqual(heroPromises([null, "text", 3, {}, { text: 4 }, { text: null }, { text: "ok" }]), ["ok"]);
  for (const value of [undefined, null, "", "A", 1, {}, { text: "A" }]) assert.deepEqual(heroPromises(value), [], JSON.stringify(value));
});

test("every layout's form lists «Σημεία με τικ»: after the trust line where the layout has it, after the specialty in the photo look; no other entry moved", () => {
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const fields = [...heroEditorFields(layout)];
    assert.equal(fields.filter((name) => name === "promises").length, 1, layout);
    const after = fields.includes("trustLine") ? "trustLine" : "specialty";
    assert.equal(fields[fields.indexOf(after) + 1], "promises", layout);
  }
  assert.equal(heroEditorFields(HERO_PHOTO_LAYOUT).includes("trustLine" as HeroEditorProp), false);
});

// --- «Σημεία με τικ» drawn in every layout (RS-UI-S25) --------------------------------------------------------------------

/** Where each layout's text box (the parent of its button row) is, and the tone key its list takes. */
const PROMISES_LAYOUTS = [
  { layout: "split", box: "doctor-hero-buttons-box", tone: "split" },
  { layout: "centered", box: "doctor-hero-column", tone: "centered", extra: { desktopButtons: true } },
  { layout: "full-bleed", box: "doctor-hero-panel", tone: "full-bleed" },
  { layout: "text-only", box: "doctor-hero-column", tone: "text-only" },
  { layout: HERO_COLOR_LAYOUT, box: "doctor-hero-text", tone: "color-photo" },
  { layout: HERO_PHOTO_LAYOUT, box: "doctor-hero-text", tone: "photo-low" },
] as const;

type PromiseNode = PartNode & { kind?: string; props?: { icon?: string; text?: string } };
const nodeOf = (preset: ReturnType<typeof doctorHeroPreset>, id: string): PromiseNode | undefined => {
  const find = (part: PromiseNode): PromiseNode | undefined => (part.id === id ? part : (part.children as PromiseNode[] | undefined)?.map(find).find(Boolean));
  return find(preset.tree as PromiseNode);
};

test("promises: each layout draws a ul of check-icon lines directly before its buttons; absent or empty is today's tree", () => {
  for (const { layout, box, tone } of PROMISES_LAYOUTS) {
    const options = { layout, hasCalcom: false, callHref: "tel:+302100000000", callLabel: "Καλέστε μας" } as const;
    const withPoints = doctorHeroPreset({ ...base, ...options, promises: ["Α", "Β"] });
    const ids = childIds(withPoints, box);
    const promisesAt = ids.indexOf("doctor-hero-promises");
    assert.ok(promisesAt >= 0, `${layout}: the list is in the ${box}`);
    if (layout !== "split") assert.equal(ids[promisesAt + 1], "doctor-hero-buttons", `${layout}: right before the buttons`);
    else assert.deepEqual(ids, ["doctor-hero-promises", "doctor-hero-buttons"], "split: the block holds the list, then the buttons");
    const list = nodeOf(withPoints, "doctor-hero-promises");
    assert.deepEqual(list?.children?.map((item) => item.id), ["doctor-hero-promise-0", "doctor-hero-promise-1"], layout);
    for (const [index, words] of ["Α", "Β"].entries()) {
      const item = nodeOf(withPoints, `doctor-hero-promise-${index}`);
      assert.deepEqual(item?.children?.map((part) => part.id), [`doctor-hero-promise-${index}-icon`, `doctor-hero-promise-${index}-text`], layout);
      assert.equal(nodeOf(withPoints, `doctor-hero-promise-${index}-icon`)?.props?.icon, "lucide:check");
      assert.equal(nodeOf(withPoints, `doctor-hero-promise-${index}-text`)?.props?.text, words);
    }
    const listRecipe = colorRecipe(withPoints, "doctor-hero-promises") as ColorRecipe & { tag?: string; role?: string };
    assert.equal(listRecipe.tag, "ul");
    assert.equal(listRecipe.role, "list");
    assert.ok(listRecipe.className.includes(HERO_PROMISES_TONE_CLASS[tone]), `${layout}: the list follows the layout's text colour`);
    assert.ok(colorRecipe(withPoints, "doctor-hero-promise-0-icon").className.includes(HERO_PROMISES_ICON_TONE_CLASS[tone]), layout);
    assert.equal(colorRecipe(withPoints, "doctor-hero-promise-0").className, HERO_PROMISES_ITEM_CLASS);

    const without = doctorHeroPreset({ ...base, ...options });
    for (const empty of [undefined, []] as const) {
      const same = doctorHeroPreset({ ...base, ...options, promises: empty });
      assert.deepEqual(same, without, `${layout}: ${JSON.stringify(empty)} is today's tree`);
    }
    assert.ok(!JSON.stringify(without).includes("doctor-hero-promise"), `${layout}: no list, no part`);
  }
});

test("promises: white text on the dark looks and the strong colour look, the page's own on the others; the colour look follows its fill", () => {
  const dark = ["full-bleed", HERO_PHOTO_LAYOUT, HERO_COLOR_LAYOUT] as const;
  for (const layout of ["split", "centered", "text-only", ...dark] as const) {
    const expected = dark.includes(layout as (typeof dark)[number]) ? "text-white" : "text-foreground";
    assert.equal(HERO_PROMISES_TONE_CLASS[layout], expected, layout);
  }
  assert.equal(HERO_PROMISES_TONE_CLASS["color-tint"], "text-foreground");
  const tint = doctorHeroPreset({ ...base, layout: HERO_COLOR_LAYOUT, colorFill: "tint", promises: ["Α"] });
  assert.ok(colorRecipe(tint, "doctor-hero-promises").className.includes("text-foreground"));
  assert.ok(colorRecipe(tint, "doctor-hero-promise-0-icon").className.includes("text-gold"));
  const strong = doctorHeroPreset({ ...base, layout: HERO_COLOR_LAYOUT, colorFill: "strong", promises: ["Α"] });
  assert.ok(colorRecipe(strong, "doctor-hero-promises").className.includes("text-white"));
  assert.ok(colorRecipe(strong, "doctor-hero-promise-0-icon").className.includes("text-white"));
});

test("promises: the ticks are decorative, the markup is a plain list, and the centred layouts centre the list as a block", () => {
  for (const { layout } of PROMISES_LAYOUTS) {
    const out = html({ layout, promises: ["Ραντεβού την ίδια εβδομάδα", "Σύγχρονος εξοπλισμός"], desktopButtons: true });
    assert.equal(count(out, /<ul[ >]/g), 1, layout);
    assert.equal(count(out, /<li[ >]/g), 2, layout);
    assert.ok(out.includes("Ραντεβού την ίδια εβδομάδα") && /<li[^>]*><svg[^>]*aria-hidden="true"/.test(out), `${layout}: a decorative check before the words`);
    assert.ok(/<ul[^>]*role="list"/.test(out), layout);
    assert.ok(out.indexOf("<ul") < out.indexOf("doctoranytime.gr"), `${layout}: above the buttons`);
    assert.equal(count(out, /<h[1-6][ >]/g), 1, `${layout}: the list is no heading`);
  }
  assert.ok(colorRecipe(doctorHeroPreset({ ...base, layout: "centered", promises: ["Α"] }), "doctor-hero-promises").className.includes("mx-auto w-fit"));
  assert.ok(colorRecipe(doctorHeroPreset({ ...base, layout: "text-only", promises: ["Α"] }), "doctor-hero-promises").className.includes("mx-auto w-fit"));
  assert.ok(colorRecipe(doctorHeroPreset({ ...base, layout: "split", promises: ["Α"] }), "doctor-hero-promises").className.includes("md:mx-0"));
  assert.ok(!colorRecipe(doctorHeroPreset({ ...base, layout: "full-bleed", promises: ["Α"] }), "doctor-hero-promises").className.includes("mx-auto"));
});

test("promises: a split hero with points and no button still draws them", () => {
  const preset = doctorHeroPreset({ ...base, layout: "split", doctorAnytimeUrl: null, bookOnlineLabel: "", promises: ["Α"] });
  assert.deepEqual(childIds(preset, "doctor-hero-buttons-box"), ["doctor-hero-promises"]);
});

// --- the registry hands the ticked points on (RS-UI-S25) ---------------------------------------------------------------

test("doctorHeroInput: the typed points are handed on, in order and at most five; none typed means no key at all", () => {
  const readers = fillReaders();
  const input = (props: Record<string, unknown>) => doctorHeroInput(props, "el", "h1", readers);
  assert.deepEqual(input({ promises: [{ text: "A" }] }).promises, ["A"]);
  assert.deepEqual(input({ promises: [{ text: " A " }, { text: "" }, { text: "B" }] }).promises, ["A", "B"]);
  assert.equal(input({ promises: [1, 2, 3, 4, 5, 6, 7].map((n) => ({ text: String(n) })) }).promises?.length, 5);
  for (const stored of [undefined, [], [{ text: "" }, { text: "  " }, {}], "A", null, { text: "A" }]) {
    const handed = input(stored === undefined ? {} : { promises: stored });
    assert.equal("promises" in handed, false, JSON.stringify(stored));
  }
});

test("doctorHeroInput: a hero with no typed points hands over the same input as before, in every layout", () => {
  const readers = fillReaders();
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const plain = JSON.stringify(doctorHeroInput({ layout }, "el", "h1", readers));
    assert.equal(JSON.stringify(doctorHeroInput({ layout, promises: [] }, "el", "h1", readers)), plain, layout);
    assert.equal(JSON.stringify(doctorHeroInput({ layout, promises: [{ text: " " }] }, "el", "h1", readers)), plain, layout);
  }
});

test("a hero from the registry draws the typed points above its buttons, and none without them", () => {
  const readers = fillReaders();
  const draw = (props: Record<string, unknown>) =>
    renderToStaticMarkup(inMessages(createElement(DoctorHero, doctorHeroInput({ doctorName: "Δρ. Ιωάννης", bookOnlineLabel: "Κλείστε", ...props }, "el", "h1", readers))));
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const withPoints = draw({ layout, promises: [{ text: "Ραντεβού την ίδια εβδομάδα" }] });
    assert.ok(withPoints.includes("<ul") && withPoints.includes("Ραντεβού την ίδια εβδομάδα"), layout);
    assert.ok(!draw({ layout }).includes("<ul"), `${layout}: no points, no list`);
  }
});

test("emptying the ticked points: a hero whose promises were typed and then removed draws byte for byte the hero that never had them (RS-UI-S25)", () => {
  const readers = fillReaders();
  const draw = (props: Record<string, unknown>) => renderToStaticMarkup(inMessages(createElement(DoctorHero, doctorHeroInput(props, "el", "h1", readers))));
  const never = { doctorName: "Δρ. Ιωάννης", trustLine: "Μία σύντομη πρόταση.", bookOnlineLabel: "Κλείστε ραντεβού online" };
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const typed: Record<string, unknown> = { ...never, layout, promises: [{ text: "Ραντεβού την ίδια εβδομάδα" }, { text: "Συνεργασία με όλα τα ταμεία" }] };
    assert.notEqual(draw(typed), draw({ ...never, layout }), `${layout}: the points show`);
    for (const emptied of [[], [{ text: "" }, { text: "  " }]]) {
      assert.equal(draw({ ...typed, promises: emptied }), draw({ ...never, layout }), `${layout}: emptied ${JSON.stringify(emptied)}`);
    }
    const removed = { ...typed };
    delete removed.promises;
    assert.equal(draw(removed), draw({ ...never, layout }), `${layout}: removed`);
  }
});

// --- the photo card of the two newest looks (RS-UI-HERO-CARD) ---------------------------------------------------------

const RATING_CARD = { kind: "rating", average: 4.9, averageText: "4,9", countText: "128 κριτικές Google", starsLabel: "4,9 στα 5" } as const;
const HOURS_CARD = { kind: "hours", hours: [], closures: [], todayLabel: "Σήμερα", closedLabel: "Κλειστά" } as const;

test("the rating card holds the stars with their name, the average and the count, after the photo", () => {
  for (const [layout, holder] of [[HERO_COLOR_LAYOUT, "doctor-hero-photo-stack"], [HERO_PHOTO_LAYOUT, "doctor-hero-box"]] as const) {
    const preset = doctorHeroPreset({ ...base, layout, hasCalcom: false, photoCard: RATING_CARD });
    assert.equal(childIds(preset, holder).at(-1), "doctor-hero-card", layout);
    assert.deepEqual(childIds(preset, "doctor-hero-card"), ["doctor-hero-card-rating", "doctor-hero-card-count"]);
    assert.deepEqual(childIds(preset, "doctor-hero-card-rating"), ["doctor-hero-card-stars", "doctor-hero-card-average"]);
    assert.deepEqual(preset.recipes["doctor-hero-card-stars"], { className: HERO_PHOTO_CARD_STARS_CLASS, stars: 4.9, starsLabel: "4,9 στα 5" });
    const out = html({ layout, photoCard: RATING_CARD });
    assert.ok(out.includes(">4,9<") && out.includes("128 κριτικές Google") && out.includes('aria-label="4,9 στα 5"'), layout);
  }
});

test("the hours card holds one box drawn as today's hours", () => {
  const preset = colorPreset({ photoCard: HOURS_CARD });
  assert.deepEqual(childIds(preset, "doctor-hero-card"), ["doctor-hero-card-hours"]);
  const line = preset.recipes["doctor-hero-card-hours"] as { todayHours?: unknown };
  assert.deepEqual(line.todayHours, { hours: [], closures: [], todayLabel: "Σήμερα", closedLabel: "Κλειστά" });
});

test("the colour look's card shares a stack with the photo, which takes the framed box's lower spacing; without a portrait there is no card", () => {
  const framed = colorPreset({ photoCard: RATING_CARD });
  assert.deepEqual(childIds(framed, "doctor-hero-photo-stack"), ["doctor-hero-photo-box", "doctor-hero-card"]);
  assert.equal(colorRecipe(framed, "doctor-hero-photo-box").className, HERO_PHOTO_CARD_FRAME_CLASS);
  assert.equal(colorRecipe(framed, "doctor-hero-photo-stack").className, HERO_PHOTO_CARD_FRAME_STACK_CLASS);
  assert.equal(colorRecipe(framed, "doctor-hero-card").className, HERO_PHOTO_CARD_CLASS);
  const cutout = colorPreset({ photoCard: RATING_CARD, portraitFree: true });
  assert.equal(colorRecipe(cutout, "doctor-hero-photo-stack").className, HERO_PHOTO_CARD_CUTOUT_STACK_CLASS);
  assert.ok(!idsOf(colorPreset({ photoCard: RATING_CARD, portraitUrl: null }).tree as PartNode).includes("doctor-hero-card"));
  const photoLook = doctorHeroPreset({ ...base, layout: HERO_PHOTO_LAYOUT, photoCard: RATING_CARD });
  assert.equal(colorRecipe(photoLook, "doctor-hero-card").className, HERO_PHOTO_CARD_RIGHT_CLASS);
});

const HERO_VIDEO = { files: { form: "flat", flat: { src: "/media/video/b.mp4", type: "video/mp4" } }, pauseLabel: "Παύση βίντεο", playLabel: "Αναπαραγωγή βίντεο" } as const;

test("the colour look with a video holds the video box after the still in the same photo box; a framed one marks that box (RS-UI-HERO-VIDEO)", () => {
  for (const portraitFree of [true, undefined] as const) {
    for (const photoCard of [undefined, RATING_CARD]) {
      const still = colorPreset({ portraitFree, photoCard });
      const moving = colorPreset({ portraitFree, photoCard, portraitVideo: HERO_VIDEO });
      assert.deepEqual(childIds(moving, "doctor-hero-photo-box"), ["doctor-hero-portrait", "doctor-hero-video"]);
      assert.deepEqual(moving.recipes["doctor-hero-video"], { className: "", tag: "div", cutoutVideo: HERO_VIDEO });
      assert.deepEqual(moving.recipes["doctor-hero-portrait"], still.recipes["doctor-hero-portrait"], "the still keeps its priority and its markup");
      const box = colorRecipe(moving, "doctor-hero-photo-box");
      assert.equal(box.className, colorRecipe(still, "doctor-hero-photo-box").className);
      assert.deepEqual(box.attributes, portraitFree ? undefined : { "data-hero-video-frame": "" });
    }
  }
});

test("the frame corners are rounded unless exactly «square»; a square frame drops every rounded word, a cut-out ignores it", () => {
  assert.deepEqual([...HERO_PHOTO_CORNERS], ["rounded", "square"]);
  assert.equal(resolveHeroPhotoCorners("square"), "square");
  for (const value of [undefined, null, "", "rounded", "Square", "x", 3, true]) assert.equal(resolveHeroPhotoCorners(value), "rounded");
  const square = colorPreset({ photoSquare: true });
  const squareClass = colorRecipe(square, "doctor-hero-photo-box").className;
  assert.equal(squareClass, HERO_COLOR_FRAME_BOX_CLASS.replace("rounded-3xl", "rounded-none"));
  assert.ok(!/rounded-(?!none)/.test(squareClass));
  const squareCard = colorPreset({ photoSquare: true, photoCard: RATING_CARD });
  assert.equal(colorRecipe(squareCard, "doctor-hero-photo-box").className, HERO_PHOTO_CARD_FRAME_CLASS.replace("rounded-3xl", "rounded-none"));
  assert.equal(colorRecipe(squareCard, "doctor-hero-card").className, HERO_PHOTO_CARD_CLASS, "the card keeps its own corners");
  assert.deepEqual(colorPreset({ photoSquare: true, portraitFree: true }), colorPreset({ portraitFree: true }));
  const withVideo = colorRecipe(colorPreset({ photoSquare: true, portraitVideo: HERO_VIDEO }), "doctor-hero-photo-box");
  assert.equal(withVideo.className, squareClass);
  assert.deepEqual(withVideo.attributes, { "data-hero-video-frame": "" });
});

test("the registry hands on photoSquare only for the colour look with «square»", () => {
  const readers = readersOf(() => {});
  assert.equal(doctorHeroInput({ layout: HERO_COLOR_LAYOUT, photoCorners: "square" }, "el", "h1", readers).photoSquare, true);
  for (const props of [{ layout: HERO_COLOR_LAYOUT }, { layout: HERO_COLOR_LAYOUT, photoCorners: "rounded" }, { layout: "split", photoCorners: "square" }]) {
    assert.equal("photoSquare" in doctorHeroInput(props, "el", "h1", readers), false);
  }
});

test("without a still photo, without a video, or in any other layout, the tree has no video", () => {
  assert.deepEqual(colorPreset({ portraitUrl: null, portraitVideo: HERO_VIDEO }), colorPreset({ portraitUrl: null }));
  assert.deepEqual(colorPreset({ portraitVideo: undefined }), colorPreset());
  for (const layout of DOCTOR_HERO_LAYOUTS.filter((name) => name !== HERO_COLOR_LAYOUT)) {
    assert.deepEqual(doctorHeroPreset({ ...base, layout, portraitVideo: HERO_VIDEO }), doctorHeroPreset({ ...base, layout }), layout);
  }
});

test("without a card, and on every present look even with one, the tree is the hero as it was; the card is never a link", () => {
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const plain = doctorHeroPreset({ ...base, layout });
    assert.ok(!idsOf(plain.tree as PartNode).some((id) => id.includes("card") || id.includes("stack")), layout);
    if (HERO_PHOTO_CARD_LAYOUTS.includes(layout)) continue;
    assert.deepEqual(doctorHeroPreset({ ...base, layout, photoCard: RATING_CARD }), plain, layout);
  }
  assert.equal(count(html({ layout: HERO_COLOR_LAYOUT, photoCard: RATING_CARD }), /<a[ >]/g), count(html({ layout: HERO_COLOR_LAYOUT }), /<a[ >]/g));
});

/** Every class word the site's markup sources use, outside the photo card's own constants. */
function wordsShippedWithoutTheCard(): Set<string> {
  const shipped = new Set<string>();
  for (const folder of ["src/lib/parts", "src/components", "src/app/[locale]"]) {
    for (const entry of readdirSync(folder, { recursive: true, withFileTypes: true })) {
      if (!entry.isFile() || !/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) continue;
      for (const line of readFileSync(join(entry.parentPath, entry.name), "utf8").split(/\r?\n/)) {
        if (/\bconst HERO_PHOTO_CARD_\w+\s*=/.test(line)) continue;
        for (const word of line.split(/["'`\s]+/)) shipped.add(word);
      }
    }
  }
  return shipped;
}

test("the photo card's classes are all words the site already ships, so no site gains a stylesheet rule", () => {
  const constants = Object.entries(heroRecipes).filter((entry): entry is [string, string] => entry[0].startsWith("HERO_PHOTO_CARD_") && typeof entry[1] === "string");
  assert.equal(constants.length, 10);
  const shipped = wordsShippedWithoutTheCard();
  for (const [name, value] of constants) {
    for (const word of value.split(/\s+/)) assert.ok(shipped.has(word), `${name}: «${word}»`);
  }
});

// --- the registry hands the photo card its data (RS-UI-HERO-CARD) -----------------------------------------------------

/** The example with `change` applied, as readers. */
function readersOf(change: (content: typeof doctorExample & { rating: Record<string, unknown>; contact: { hours: unknown[] } }) => void) {
  const content = structuredClone(doctorExample) as never;
  change(content);
  return createReaders(parseContent(content), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
}
const withGoogle = (count: number) => readersOf((content) => (content.rating.sources = { google: { average: 4.9, count } }));
const cardHero = (props: Record<string, unknown>, readers: ReturnType<typeof readersOf>, locale: "el" | "en" = "el") =>
  renderToStaticMarkup(inMessages(createElement(DoctorHero, doctorHeroInput({ layout: HERO_PHOTO_LAYOUT, ...props }, locale, "h1", readers)), locale));

test("the rating card shows Google's own figures in the page's language, and nothing without them", () => {
  const readers = withGoogle(128);
  assert.deepEqual(doctorHeroInput({ layout: HERO_PHOTO_LAYOUT, photoCard: "rating" }, "el", "h1", readers).photoCardData, { kind: "rating", average: 4.9, count: 128 });
  const greek = cardHero({ photoCard: "rating" }, readers);
  assert.ok(greek.includes(">4,9<") && greek.includes("128 κριτικές Google"));
  assert.ok(cardHero({ photoCard: "rating" }, readers, "en").includes("128 Google reviews"));
  for (const without of [readersOf((content) => delete content.rating.sources), withGoogle(0)]) {
    assert.equal("photoCardData" in doctorHeroInput({ layout: HERO_PHOTO_LAYOUT, photoCard: "rating" }, "el", "h1", without), false);
    assert.equal(cardHero({ photoCard: "rating" }, without), cardHero({}, without));
  }
});

test("the hours card shows «Σήμερα», and nothing for a site with no hours typed", async () => {
  await loadLazyComponents();
  const out = cardHero({ photoCard: "hours" }, readersOf(() => {}));
  assert.ok(out.includes("<span>Σήμερα</span>") && out.includes('data-hero-hours-text=""'));
  const none = readersOf((content) => (content.contact.hours = []));
  assert.equal("photoCardData" in doctorHeroInput({ layout: HERO_PHOTO_LAYOUT, photoCard: "hours" }, "el", "h1", none), false);
});

test("a present look with a stored photo card draws none, and a hero without the choice gets no key", () => {
  const readers = withGoogle(128);
  for (const layout of DOCTOR_HERO_LAYOUTS.filter((name) => !HERO_PHOTO_CARD_LAYOUTS.includes(name))) {
    assert.equal("photoCardData" in doctorHeroInput({ layout, photoCard: "rating" }, "el", "h1", readers), false, layout);
  }
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    assert.equal("photoCardData" in doctorHeroInput({ layout }, "el", "h1", readers), false, layout);
    assert.equal("photoCardData" in doctorHeroInput({ layout, photoCard: "none" }, "el", "h1", readers), false, layout);
  }
});

// --- «Υφή» on the colour field (RS-UI-GRAIN) ---------------------------------------------------------------------------

test("the hero offers «Υφή» for the colour look only, right after its colour choice", () => {
  for (const layout of DOCTOR_HERO_LAYOUTS) {
    const fields = heroEditorFields(layout);
    const expected = layout === HERO_COLOR_LAYOUT ? fields.indexOf("colorFill") + 1 : -1;
    assert.equal(fields.indexOf("grain"), expected, layout);
  }
});

test("the first screen's «Υφή» help text names its own two colors, strong and soft", () => {
  const grain = FIELD_SPECS["doctor-hero"].fields.find((field) => field.name === "grain");
  assert.ok(grain?.description?.includes("Ισχύει για «Έντονο χρώμα» και «Απαλό χρώμα»."), grain?.description);
});

test("a colour hero with the grain is drawn inside the grain wrapper, and the stylesheet covers its root, black specks kept on the strong colour", () => {
  const target = `section[data-hero-layout="${HERO_COLOR_LAYOUT}"]`;
  assert.ok(GRAIN_TARGETS.includes(target));
  const section = { type: "doctor-hero", props: { layout: HERO_COLOR_LAYOUT, doctorName: "Δρ. Ιωάννης", grain: true } } as unknown as ResolvedSection;
  const markup = renderToStaticMarkup(inMessages(renderSection(section, 0, "el", fillReaders())));
  assert.ok(markup.startsWith('<div data-section-grain=""><section') && markup.includes('data-hero-layout="color-photo"'));
  const sheet = grainStyleSheet(true);
  assert.ok(sheet.includes(target));
  assert.ok(sheet.includes('[data-section-grain]>section[data-hero-fill="strong"]::after{filter:none}'));
});

test("colour look on the strong color: the specialty and the short text are solid white; a faded white falls under 4.5:1 there", () => {
  for (const className of [HERO_COLOR_SPECIALTY_CLASS.strong, HERO_COLOR_TRUST_CLASS.strong]) {
    assert.ok(className.split(" ").includes("text-white"), className);
  }
});

test("the colour look draws a name with a long word smaller, so «Παπαδόπουλος» never loses its last letter to a new line; usual names keep their sizes", () => {
  const nameClass = (doctorName: string) => colorRecipe(colorPreset({ doctorName }), "doctor-hero-name").className;
  assert.equal(nameClass("Δρ. Ανδρέας Δειγματιάς"), HERO_COLOR_NAME_CLASS, "a 10-letter surname: the usual sizes, unchanged");
  assert.equal(nameClass("Δρ. Ιωάννης Παπαδόπουλο"), HERO_COLOR_NAME_CLASS, "11 letters still fit");
  assert.equal(nameClass("Δρ. Μαρία Γεωργίου–Παππά"), HERO_COLOR_NAME_CLASS, "a dash splits the double surname into two short words");
  assert.equal(nameClass("Δρ. Ιωάννης Παπαδόπουλο,"), HERO_COLOR_NAME_CLASS, "a comma is not a letter");
  const long = nameClass("Δρ. Ιωάννης Παπαδόπουλος");
  assert.notEqual(long, HERO_COLOR_NAME_CLASS);
  assert.ok(long.includes("md:text-[length:min(var(--text-6xl),"), long);
  const longest = nameClass("Δρ. Ιωάννης Παπαχριστοδούλου");
  assert.notEqual(longest, long, "16 letters: a smaller size again");
  assert.ok(longest.startsWith("text-[length:min(var(--text-4xl),"), "and on a phone too");
  for (const className of [long, longest]) assert.ok(className.includes("break-words") && className.includes("leading-tight"));
});
