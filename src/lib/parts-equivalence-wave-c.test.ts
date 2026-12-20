import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { BOOKING_PLACEHOLDER } from "@/app/admin/preview/surface";
import { PREVIEW_SURFACE } from "@/lib/test-fixtures/preview-surface";
import { renderSection } from "@/components/sections";
import { CalBooking } from "@/components/sections/cal-booking";
import { ContactFormSection } from "@/components/sections/contact-form";
import { IntroVideo } from "@/components/sections/intro-video";
import { MapEmbed } from "@/components/sections/map-embed";
import { textProp } from "@/components/sections/registry/props";
import { EditorSurfaceProvider } from "@/components/shared/editor-surface";
import { mapVideoCaptions, mapVideoPosters, mapVideoSources, videoAspectRatio, type VideoCaption, type VideoPoster, type VideoSource } from "@/lib/intro-video";
import { MAP_HEIGHTS, resolveMapHeight } from "@/lib/media-layouts";
import { INTRO_VIDEO_LAYOUTS, resolveIntroVideoLayout } from "@/lib/people-layouts";
import type { Readers } from "@/lib/readers";
import { safeHref } from "@/lib/safe-urls";
import { goldenSections, readersOf, DOCTOR_PATH, LOCALES, type GoldenSection } from "@/lib/test-fixtures/golden-sections";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { CalBookingOracle } from "@/lib/test-fixtures/preset-oracles/cal-booking";
import { ContactFormOracle } from "@/lib/test-fixtures/preset-oracles/contact-form";
import { IntroVideoOracle } from "@/lib/test-fixtures/preset-oracles/intro-video";
import { MapEmbedOracle } from "@/lib/test-fixtures/preset-oracles/map-embed";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

await loadLazyComponents();

/*
 * The phase-3 gate for wave C (plan 42, DESIGN-PHASES-2-5 §3.3): each family below (`// --- <type>`) drawn from its
 * preset tree by the part renderer must be byte for byte what its old markup drew (the frozen oracles
 * of `test-fixtures/preset-oracles/`) — on every golden page that has one (and that markup must be the committed
 * golden's), and over a sweep of the combinations the goldens never draw. Each pair is compared twice: as the goldens
 * render (static markup) and as a page is served (`renderToString`: text separators, and the ids `useId` gives).
 */

const CATALOGUES = { el, en } as const;
const HEADING_LEVELS = ["h1", "h2"] as const;

/** The two ways a section is drawn: as the goldens render it, and as a page is served. */
const RENDERERS = [renderToStaticMarkup, renderToString] as const;

function render(node: ReactNode, locale: Locale, renderer: (node: ReactNode) => string = renderToStaticMarkup): string {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderer(createElement(NextIntlClientProvider, intl, node));
}

/** The preset drawing and the oracle are the same bytes in both render modes. */
function assertSame(drawn: ReactNode, oracle: ReactNode, locale: Locale, where: string): void {
  for (const renderer of RENDERERS) {
    assert.equal(render(drawn, locale, renderer), render(oracle, locale, renderer), `${where} (${renderer.name})`);
  }
}

/**
 * The markup with React's `useId` values made equal: they follow the place in the tree, and a section drawn alone sits
 * elsewhere than on its page (the form's field ids, plan 53 CODE-007).
 */
function withoutReactIds(html: string): string {
  return html.replace(/_R_[0-9a-z]+_/g, "_R_");
}

/**
 * Every golden section of `type`, drawn by the registry (its preset), equals its old markup (`oracle`) and is the
 * committed golden's markup. Returns how many were compared.
 */
function compareGoldenSections(type: string, oracle: (golden: GoldenSection) => ReactNode): number {
  const sections = goldenSections(type);
  for (const golden of sections) {
    const position = golden.as === "h1" ? 0 : 1;
    const drawn = renderSection(golden.section, position, golden.locale, golden.readers);
    assert.ok(render(drawn, golden.locale).length > 0, `${golden.where}: the section draws`);
    assertSame(drawn, oracle(golden), golden.locale, golden.where);
    assert.ok(withoutReactIds(golden.golden).includes(withoutReactIds(render(drawn, golden.locale))), `${golden.where}: the section is the golden's markup`);
  }
  return sections.length;
}

// --- map-embed ------------------------------------------------------------------------------------------------------

test("map-embed: every map of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("map-embed", ({ section, locale, readers }) =>
    createElement(MapEmbedOracle, {
      googleMapsUrl: readers.getPresence().googleMaps,
      coords: readers.getContact().coords,
      addressQuery: readers.getContactFacts(locale).address.full,
      embedUrl: section.props.embedUrl as string | undefined,
      requireConsent: section.props.requireConsent === true,
      height: resolveMapHeight(section.props.height),
    }),
  );
  assert.ok(compared >= 4, `the goldens draw maps (${compared} compared)`);
});

const MAP_EMBEDS = [undefined, "", "https://maps.google.com/maps?cid=100000000000000001&output=embed", "https://evil.example/maps?output=embed"];
/** The site's facts: none, a Business Profile link, coordinates with an address. */
const MAP_FACTS = [
  { googleMapsUrl: null, coords: null, addressQuery: "" },
  { googleMapsUrl: "https://maps.google.com/?cid=100000000000000001", coords: null, addressQuery: "" },
  { googleMapsUrl: null, coords: { lat: 37.9838, lng: 23.7275 }, addressQuery: "Λεωφ. Συγγρού 100, Αθήνα" },
];

test("map-embed: the preset matches the old map over every address, fact, consent mode, height and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const embedUrl of MAP_EMBEDS) {
      for (const facts of MAP_FACTS) {
        for (const requireConsent of [undefined, true, false]) {
          for (const height of [undefined, ...MAP_HEIGHTS]) {
            const props = { ...facts, embedUrl, requireConsent, height };
            assertSame(createElement(MapEmbed, props), createElement(MapEmbedOracle, props), locale, JSON.stringify({ locale, ...props }));
            compared += 1;
          }
        }
      }
    }
  }
  assert.equal(compared, 2 * 4 * 3 * 3 * 4);
});

// --- contact-form ---------------------------------------------------------------------------------------------------

test("contact-form: every form of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("contact-form", ({ section, as, locale, readers }) =>
    createElement(ContactFormOracle, {
      title: textProp(section.props.title),
      intro: textProp(section.props.intro),
      consentText: textProp(section.props.consentText),
      disabledNotice: textProp(section.props.disabledNotice),
      definition: readers.getFormDefinition(textProp(section.props.formId) || "contact"),
      locale,
      turnstileSiteKey: readers.getTurnstileSiteKey(),
      deliveryEnabled: readers.getIntegrations().formDelivery.enabled,
      // The registry hands the form the site's contact lines for the delivery-off state (UXF-09).
      contactEmail: readers.getContact().email,
      contactPhone: readers.getContact().phone,
      as,
    }),
  );
  assert.ok(compared >= 2, `the goldens draw contact forms (${compared} compared)`);
});

const FORM_TEXTS = [undefined, "", " ", "Στείλτε μας μήνυμα"];
const FORM_IDS = ["contact", "missing"];
const CONSENT_TEXTS = [undefined, "", "Συναινώ στην επεξεργασία των στοιχείων μου."];
const DISABLED_NOTICES = [undefined, "Η φόρμα ανοίγει σύντομα."];
/** With delivery on, the form draws the Turnstile box, whose id comes from `useId`: the tree's shape must stay the old one. */
const TURNSTILE_KEYS = [null, "0x4AAAAAAA-test-key"];

/** One drawing of the form section: its props, the site key and delivery. */
interface FormCase {
  title?: string;
  intro?: string;
  formId: string;
  consentText?: string;
  disabledNotice?: string;
  turnstileSiteKey: string | null;
  deliveryEnabled: boolean;
  as: "h1" | "h2";
}

/** One form case drawn both ways: from the preset and by the oracle. */
function compareForm(readers: Readers, locale: Locale, formCase: FormCase): void {
  const { formId, ...props } = formCase;
  const definition = readers.getFormDefinition(formId);
  const sectionProps = { ...props, definition, locale };
  assertSame(createElement(ContactFormSection, sectionProps), createElement(ContactFormOracle, sectionProps), locale, JSON.stringify({ locale, ...formCase }));
}

test("contact-form: the preset matches the old form over every heading, sentence, level, key and language", () => {
  const readers = readersOf(DOCTOR_PATH);
  let compared = 0;
  for (const locale of LOCALES) {
    for (const title of FORM_TEXTS) {
      for (const intro of FORM_TEXTS) {
        for (const as of HEADING_LEVELS) {
          for (const turnstileSiteKey of TURNSTILE_KEYS) {
            compareForm(readers, locale, { title, intro, as, turnstileSiteKey, formId: "contact", deliveryEnabled: true });
            compared += 1;
          }
        }
      }
    }
  }
  assert.equal(compared, 2 * 4 * 4 * 2 * 2);
});

test("contact-form: the preset matches the old form over every form, consent wording, notice, key and delivery", () => {
  const readers = readersOf(DOCTOR_PATH);
  let compared = 0;
  for (const locale of LOCALES) {
    for (const formId of FORM_IDS) {
      for (const consentText of CONSENT_TEXTS) {
        for (const disabledNotice of DISABLED_NOTICES) {
          for (const turnstileSiteKey of TURNSTILE_KEYS) {
            for (const deliveryEnabled of [false, true]) {
              compareForm(readers, locale, { title: "Στείλτε μας μήνυμα", formId, consentText, disabledNotice, turnstileSiteKey, deliveryEnabled, as: "h2" });
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.equal(compared, 2 * 2 * 3 * 2 * 2 * 2);
});

// --- cal-booking ----------------------------------------------------------------------------------------------------

/** Drawn on a public page, or in the editor's preview (the placeholder in place of the widget). */
function onSurface(node: ReactNode, preview: boolean): ReactNode {
  return createElement(EditorSurfaceProvider, { value: preview ? PREVIEW_SURFACE : null }, node);
}

test("cal-booking: every booking section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("cal-booking", ({ readers }) => createElement(CalBookingOracle, { calcom: readers.getIntegrations().calcom }));
  assert.ok(compared >= 2, `the goldens draw booking sections (${compared} compared)`);
});

const CALCOM_ACCOUNTS = [
  { username: "example-clinic", eventType: "first-visit" },
  { username: "example-clinic", eventType: null },
  { username: null, eventType: "first-visit" },
  { username: "", eventType: "" },
  { username: null, eventType: null },
];

test("cal-booking: the preset matches the old section over every account, on the site and in the editor's preview", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const calcom of CALCOM_ACCOUNTS) {
      for (const preview of [false, true]) {
        const drawn = onSurface(createElement(CalBooking, { calcom }), preview);
        assertSame(drawn, onSurface(createElement(CalBookingOracle, { calcom }), preview), locale, JSON.stringify({ locale, calcom, preview }));
        compared += 1;
      }
    }
  }
  assert.equal(compared, 2 * 5 * 2);
  assert.ok(render(onSurface(createElement(CalBooking, { calcom: CALCOM_ACCOUNTS[0] }), true), "el").includes(BOOKING_PLACEHOLDER));
});

// --- intro-video ----------------------------------------------------------------------------------------------------

test("intro-video: every intro video of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("intro-video", ({ section, as, locale, readers }) => {
    const { props } = section;
    return createElement(IntroVideoOracle, {
      layout: resolveIntroVideoLayout(props.layout),
      kicker: textProp(props.kicker),
      title: textProp(props.title),
      intro: textProp(props.intro),
      videoTitle: textProp(props.videoTitle),
      doctorName: readers.getPractice(locale).doctorName,
      sources: mapVideoSources(props.sources, readers.mediaUrl),
      posters: mapVideoPosters(props.posters, readers.mediaUrl),
      captions: mapVideoCaptions(props.captions, readers.mediaUrl),
      aspectRatio: videoAspectRatio(props.width, props.height),
      linkLabel: textProp(props.linkLabel),
      linkHref: safeHref(props.linkHref),
      as,
    });
  });
  assert.ok(compared >= 2, `the goldens draw intro videos (${compared} compared)`);
});

const VIDEO_SOURCES: VideoSource[] = [
  { src: "/images/video/intro-1080.mp4", type: "video/mp4", width: 1920 },
  { src: "/media/video/intro-480.mp4", type: "video/mp4", width: 854 },
];
const VIDEO_POSTERS: VideoPoster[] = [{ src: "/media/video/intro-poster.webp", width: 1280 }];
const VIDEO_CAPTIONS: VideoCaption[] = [
  { src: "/media/video/intro.el.vtt", locale: "el" },
  { src: "/media/video/intro.en.vtt", locale: "en" },
];
const INTRO_KICKERS = [undefined, "", "Γνωρίστε τον ιατρό"];
const INTRO_TITLES = [undefined, "", " ", "Μια εισαγωγή"];
const INTRO_TEXTS = [undefined, "", "Μία παράγραφος.", "Μία παράγραφος.\n\n### Υπότιτλος\n\n- πρώτο\n- δεύτερο"];
/** The button: none, blank, a site page (with and without a language), another site, a phone, an anchor, the home page. */
const INTRO_LINKS: { linkLabel?: string; linkHref?: string }[] = [
  {},
  { linkLabel: "Βιογραφικό" },
  { linkHref: "/about" },
  { linkLabel: " ", linkHref: "/about" },
  { linkLabel: "Βιογραφικό", linkHref: "/about" },
  { linkLabel: "Βιογραφικό", linkHref: "/en/about#cv" },
  { linkLabel: "Αρχική", linkHref: "/el" },
  { linkLabel: "CV", linkHref: "https://cv.example.org/doctor" },
  { linkLabel: "Καλέστε", linkHref: "tel:+302101234567" },
  { linkLabel: "Πιο κάτω", linkHref: "#cv" },
];

/** One intro-video case drawn both ways: from the preset and by the oracle. */
function compareIntroVideo(locale: Locale, props: ComponentProps<typeof IntroVideo>): void {
  assertSame(createElement(IntroVideo, props), createElement(IntroVideoOracle, props), locale, JSON.stringify({ locale, ...props }));
}

test("intro-video: the preset matches the old section over every layout, kicker, title, level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of INTRO_VIDEO_LAYOUTS) {
      for (const kicker of INTRO_KICKERS) {
        for (const title of INTRO_TITLES) {
          for (const as of HEADING_LEVELS) {
            compareIntroVideo(locale, { layout, kicker, title, as, sources: VIDEO_SOURCES });
            compared += 1;
          }
        }
      }
    }
  }
  assert.equal(compared, 2 * 2 * 3 * 4 * 2);
});

test("intro-video: the preset matches the old section over every layout, intro, button, level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of INTRO_VIDEO_LAYOUTS) {
      for (const intro of INTRO_TEXTS) {
        for (const link of INTRO_LINKS) {
          for (const as of HEADING_LEVELS) {
            compareIntroVideo(locale, { layout, title: "Μια εισαγωγή", intro, ...link, as, sources: VIDEO_SOURCES });
            compared += 1;
          }
        }
      }
    }
  }
  assert.equal(compared, 2 * 2 * 4 * 10 * 2);
});

test("intro-video: the preset matches the old section over every video file, poster, caption, name and size", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of INTRO_VIDEO_LAYOUTS) {
      for (const sources of [[], VIDEO_SOURCES.slice(0, 1), VIDEO_SOURCES]) {
        for (const posters of [undefined, VIDEO_POSTERS]) {
          for (const captions of [undefined, VIDEO_CAPTIONS.slice(1), VIDEO_CAPTIONS]) {
            for (const names of [{}, { doctorName: "Δρ. Παράδειγμα" }, { videoTitle: "Ο ιατρός συστήνεται", doctorName: "Δρ. Παράδειγμα" }, { title: "Μια εισαγωγή" }]) {
              for (const aspectRatio of [undefined, "4 / 3"]) {
                compareIntroVideo(locale, { layout, sources, posters, captions, aspectRatio, ...names, as: "h2" });
                compared += 1;
              }
            }
          }
        }
      }
    }
  }
  assert.equal(compared, 2 * 2 * 3 * 2 * 3 * 4 * 2);
});
