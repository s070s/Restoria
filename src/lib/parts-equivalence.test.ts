import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup, renderToString } from "react-dom/server";
import { renderSection } from "@/components/sections";
import { pageDrawsMap } from "@/components/sections/registry/blank";
import { presenceForPage } from "@/lib/presence-platforms";
import { Credentials, CREDENTIALS_LAYOUTS, CREDENTIALS_TONE_DEFAULT, resolveCredentialsLayout } from "@/components/sections/credentials";
import { CtaBand } from "@/components/sections/cta-band";
import { Cv } from "@/components/sections/cv";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { Expertise } from "@/components/sections/expertise";
import { FreeformSection } from "@/components/sections/freeform";
import { Insurance, insuranceFees, type InsuranceFee } from "@/components/sections/insurance";
import { Legal } from "@/components/sections/legal";
import { LogoStrip } from "@/components/sections/logo-strip";
import { Newsletter } from "@/components/sections/newsletter";
import { PresenceLinks } from "@/components/sections/presence-links";
import { Prose } from "@/components/sections/prose";
import { Steps } from "@/components/sections/steps";
import { doctorHeroInput } from "@/components/sections/registry/people";
import { legalClauses, rhythmProp, sizeProp, textProp } from "@/components/sections/registry/props";
import { CHIP_LIST_VARIANTS, type ChipListVariant } from "@/components/shared/chip-list";
import type { ResolvedSection } from "@/lib/content-resolve";
import { CV_LAYOUTS, resolveCvLayout } from "@/lib/cv-layout";
import { DOCTOR_HERO_LAYOUTS, HERO_COLOR_LAYOUT, HERO_PHOTO_LAYOUT, heroPromises, resolveHeroLayout } from "@/lib/doctor-hero";
import { resolveKeyword } from "@/lib/keyword";
import { LOGO_STRIP_LAYOUTS, logoStripEntries, resolveLogoStripLayout } from "@/lib/logo-strip";
import { mediaOriginalUrl } from "@/lib/media-optimize";
import { PRESENCE_STYLES, resolvePresenceStyle } from "@/lib/media-layouts";
import { partsData } from "@/lib/parts/section-data";
import { createReaders, type CvEntryResolved, type Practice, type Readers } from "@/lib/readers";
import { parseContent, type Presence } from "@/lib/schema";
import type { SectionSizing } from "@/lib/section-size";
import type { SiteActions } from "@/lib/site-actions";
import { bringEntries, resolveStepsLayout, stepEntries, STEPS_LAYOUTS, type StepEntry, type StepsLayout } from "@/lib/steps";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import { CredentialsOracle } from "@/lib/test-fixtures/preset-oracles/credentials";
import { CtaBandOracle } from "@/lib/test-fixtures/preset-oracles/cta-band";
import { CvOracle } from "@/lib/test-fixtures/preset-oracles/cv";
import { DoctorHeroOracle } from "@/lib/test-fixtures/preset-oracles/doctor-hero";
import { ExpertiseOracle } from "@/lib/test-fixtures/preset-oracles/expertise";
import { FreeformOracle } from "@/lib/test-fixtures/preset-oracles/freeform";
import { InsuranceOracle } from "@/lib/test-fixtures/preset-oracles/insurance";
import { LegalOracle } from "@/lib/test-fixtures/preset-oracles/legal";
import { LogoStripOracle } from "@/lib/test-fixtures/preset-oracles/logo-strip";
import { NewsletterOracle } from "@/lib/test-fixtures/preset-oracles/newsletter";
import { PresenceLinksOracle } from "@/lib/test-fixtures/preset-oracles/presence-links";
import { ProseOracle } from "@/lib/test-fixtures/preset-oracles/prose";
import { StepsOracle } from "@/lib/test-fixtures/preset-oracles/steps";
import { NEWSLETTER_STYLES, resolveNewsletterStyle, resolveProseWidth } from "@/lib/text-variants";
import { resolveTone, SECTION_TONES } from "@/lib/tone";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/*
 * The phase-3 gate (plan 42, DESIGN-PHASES-2-5 §3.3): a section family drawn from its preset tree by the part
 * renderer must be byte for byte what its old markup drew — on every golden page that has one (and that markup must
 * be the committed golden's), and over a sweep of the combinations the goldens never draw. The old markup lives on
 * as a frozen test oracle (`test-fixtures/preset-oracles/`) once the site draws the family from its preset.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "test-fixtures", "golden");
const DOCUMENTS = [
  { name: "doctor", path: join(HERE, "..", "..", "content", "examples", "doctor.content.json") },
  { name: "coverage", path: join(GOLDEN_DIR, "coverage.content.json") },
] as const;
const CATALOGUES = { el, en } as const;
const LOCALES: readonly Locale[] = ["el", "en"];
const HEADING_LEVELS = ["h1", "h2"] as const;
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

function render(node: ReactNode, locale: Locale): string {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

function readersOf(path: string): Readers {
  const content = parseContent(JSON.parse(readFileSync(path, "utf8")));
  return createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
}

/** One drawn section of a golden page: what the registry hands its component, and where it sits. */
interface GoldenSection {
  section: ResolvedSection;
  as: "h1" | "h2";
  locale: Locale;
  readers: Readers;
  where: string;
  golden: string;
  /** UXF2-B6-D (B6-16): another section of the page draws a map, so its profile links leave out «Google Maps». */
  pageHasMap: boolean;
}

/** Every section of `type` on the golden pages, in both languages. */
function goldenSections(type: string): GoldenSection[] {
  const found: GoldenSection[] = [];
  for (const doc of DOCUMENTS) {
    const readers = readersOf(doc.path);
    for (const { slug } of readers.content.pages) {
      for (const locale of LOCALES) {
        const sections = readers.getPage(slug, locale)?.sections ?? [];
        sections.forEach((section, position) => {
          if (section.type !== type) return;
          // A checkout may hold the golden with CRLF line ends (`core.autocrlf`); a style's rules in the markup end in LF.
          const golden = readFileSync(join(GOLDEN_DIR, `${doc.name}-${slug}-${locale}.html`), "utf8").replace(/\r\n/g, "\n");
          found.push({ section, as: position === 0 ? "h1" : "h2", locale, readers, where: `${doc.name}/${slug}/${locale} section ${position}`, golden, pageHasMap: pageDrawsMap(sections, locale, readers) });
        });
      }
    }
  }
  return found;
}

/**
 * A freeform section's `data-el` prefix is its `useId` (ENGINE2-02), which depends on where the section sits in the
 * tree: alone it is not the one it has on the golden page. Compared with the prefix cut out.
 */
// UXF2-B6-D (B6-18): so is the newsletter's label and field pair (`for` / `id` are a `useId`), cut out the same way.
const withoutScope = (html: string) => html.replace(/freeform_R_[A-Za-z0-9]+_-/g, "freeform-").replace(/ (for|id)="_R_[A-Za-z0-9]+_"/g, ' $1="id"');

/**
 * Every golden section of `type`, drawn by the registry (its preset), equals its old markup (`oracle`) and is the
 * committed golden's markup. Returns how many were compared.
 */
function compareGoldenSections(type: string, oracle: (golden: GoldenSection) => ReactNode, only: (golden: GoldenSection) => boolean = () => true): number {
  const sections = goldenSections(type).filter(only);
  for (const golden of sections) {
    const position = golden.as === "h1" ? 0 : 1;
    const drawn = render(renderSection(golden.section, position, golden.locale, golden.readers, false, golden.pageHasMap), golden.locale);
    assert.ok(drawn.length > 0, `${golden.where}: the section draws`);
    assert.equal(drawn, render(oracle(golden), golden.locale), golden.where);
    assert.ok(withoutScope(golden.golden).includes(withoutScope(drawn)), `${golden.where}: the section is the golden's markup`);
  }
  return sections.length;
}

// --- cta-band -------------------------------------------------------------------------------------------------------

test("cta-band: every band of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("cta-band", ({ section, as, locale, readers }) =>
    createElement(CtaBandOracle, {
      title: textProp(section.props.title),
      text: textProp(section.props.text),
      callLabel: textProp(section.props.callLabel),
      bookLabel: textProp(section.props.bookLabel),
      tone: resolveTone(section.props.tone, "surface"),
      actions: readers.getSiteActions(locale),
      as,
    }),
  );
  assert.ok(compared >= 4, `the goldens draw cta-bands (${compared} compared)`);
});

/** Every value one input of the sweep takes (a blank the old band drew stays drawn). */
const CTA_TITLES = [undefined, "", " ", "Κλείστε ραντεβού"];
const CTA_TEXTS = [undefined, " ", "Μία πρόταση.\nΚαι μία δεύτερη γραμμή."];
const CTA_LABELS = [undefined, " ", "Ελάτε"];
const CTA_BOOKS: SiteActions["book"][] = [
  null,
  { href: "https://www.doctoranytime.gr/x", external: true, label: null },
  { href: "/contact", external: false, label: "Ραντεβού" },
  { href: "/el/contact", external: false, label: null },
];
const CTA_CALLS: SiteActions["call"][] = [null, { href: "tel:+302101234567", external: false }];

test("cta-band: the preset matches the old band over every tone, text, label, action, heading level and language", () => {
  const readers = readersOf(DOCUMENTS[1].path);
  let compared = 0;
  for (const locale of LOCALES) {
    const baseData = partsData(readers, locale);
    for (const tone of SECTION_TONES) {
      for (const title of CTA_TITLES) {
        for (const text of CTA_TEXTS) {
          for (const label of CTA_LABELS) {
            for (const book of CTA_BOOKS) {
              for (const call of CTA_CALLS) {
                for (const as of HEADING_LEVELS) {
                  const actions = { book, call };
                  const bandProps = { title, text, bookLabel: label, callLabel: label, tone, as };
                  const old = render(createElement(CtaBandOracle, { ...bandProps, actions }), locale);
                  const drawn = render(createElement(CtaBand, { ...bandProps, data: { ...baseData, actions } }), locale);
                  assert.equal(drawn, old, JSON.stringify({ locale, tone, title, text, label, book, call, as }));
                  compared += 1;
                }
              }
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * SECTION_TONES.length * 4 * 3 * 3 * 4 * 2 * 2);
});

// --- prose ----------------------------------------------------------------------------------------------------------

/** The widths the old section drew; the newer looks have their own tests. */
const ORACLE_PROSE_WIDTHS = ["narrow", "wide"] as const;

test("prose: every prose section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("prose", ({ section, as }) =>
    createElement(ProseOracle, {
      heading: section.props.heading as string | null | undefined,
      body: section.props.body as string,
      as,
      width: resolveProseWidth(section.props.width) as (typeof ORACLE_PROSE_WIDTHS)[number],
    }),
  );
  assert.ok(compared >= 2, `the goldens draw prose sections (${compared} compared)`);
});

/** Every value one input of the sweep takes: unset, blank, plain, untrimmed, and every rich text block. */
const PROSE_HEADINGS: unknown[] = [undefined, null, "", " ", "Ιστορία", 5, 0, true];
const PROSE_BODIES: unknown[] = [
  undefined,
  null,
  5,
  "",
  "  \n\n   ",
  "Μία παράγραφος.",
  "  Πρώτη, με κενά.  \n\nΔεύτερη.\n   \nΤρίτη.\n\n\n\nΤέταρτη  ",
  "### Υπότιτλος\n\n• ένα\n• δύο\n\n3. τρία\n4. τέσσερα\n\nΜε **έντονα**, *πλάγια* και [σύνδεσμο](https://example.com) ή [σελίδα](/contact).",
  "\### όχι υπότιτλος\n\nΓραμμή\nκαι δεύτερη",
];

test("prose: the preset matches the old section over every heading, body, width, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const heading of PROSE_HEADINGS) {
      for (const body of PROSE_BODIES) {
        for (const width of ORACLE_PROSE_WIDTHS) {
          for (const as of HEADING_LEVELS) {
            const proseProps = { heading: heading as string | null | undefined, body: body as string, as, width };
            const old = render(createElement(ProseOracle, proseProps), locale);
            assert.equal(render(createElement(Prose, proseProps), locale), old, JSON.stringify({ locale, heading, body, width, as }));
            compared += 1;
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * PROSE_HEADINGS.length * PROSE_BODIES.length * ORACLE_PROSE_WIDTHS.length * HEADING_LEVELS.length);
});

// --- legal ----------------------------------------------------------------------------------------------------------

test("legal: every legal text of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("legal", ({ section, as }) =>
    createElement(LegalOracle, {
      title: typeof section.props.title === "string" ? section.props.title : "",
      lastUpdated: typeof section.props.lastUpdated === "string" ? section.props.lastUpdated : "",
      sections: legalClauses(section.props.sections),
      as,
    }),
  );
  assert.ok(compared >= 6, `the goldens draw legal texts (${compared} compared)`);
});

/** Every value one input of the sweep takes: blank, plain, several paragraphs and every rich text block. */
const LEGAL_TITLES = ["", " ", "Πολιτική απορρήτου"];
const LEGAL_UPDATES = ["", " ", "Τελευταία ενημέρωση: Ιούλιος 2026"];
const LEGAL_CLAUSE_LISTS: { h: string; p: string }[][] = [
  [],
  [{ h: "", p: "" }],
  [
    { h: "1. Ποιοι είμαστε", p: "Μία παράγραφος.\n\n  Και μία δεύτερη, με κενά.  " },
    { h: " ", p: "### Υπότιτλος\n\n• ένα\n• δύο\n\n1. τρία\n2. τέσσερα" },
    { h: "3. Σύνδεσμοι", p: "Με **έντονα** και [σύνδεσμο](https://example.com).\nΚαι γραμμή." },
    { h: "4. Χωρίς κείμενο", p: "   " },
  ],
];

test("legal: the preset matches the old section over every title, update line, clause list, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const title of LEGAL_TITLES) {
      for (const lastUpdated of LEGAL_UPDATES) {
        for (const sections of LEGAL_CLAUSE_LISTS) {
          for (const as of HEADING_LEVELS) {
            const legalProps = { title, lastUpdated, sections, as };
            const old = render(createElement(LegalOracle, legalProps), locale);
            assert.equal(render(createElement(Legal, legalProps), locale), old, JSON.stringify({ locale, ...legalProps }));
            compared += 1;
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * LEGAL_TITLES.length * LEGAL_UPDATES.length * LEGAL_CLAUSE_LISTS.length * HEADING_LEVELS.length);
});

// --- steps ----------------------------------------------------------------------------------------------------------

test("steps: every steps section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const drawnByTheOracle = ({ section }: GoldenSection) => !["numbered", "photo-cards"].includes(resolveStepsLayout(section.props.layout));
  const compared = compareGoldenSections("steps", ({ section, as }) =>
    createElement(StepsOracle, {
      kicker: textProp(section.props.kicker),
      title: textProp(section.props.title),
      intro: textProp(section.props.intro),
      steps: stepEntries(section.props.items),
      bringTitle: textProp(section.props.bringTitle),
      bring: bringEntries(section.props.bring),
      layout: resolveStepsLayout(section.props.layout) as Exclude<StepsLayout, "numbered" | "photo-cards">,
      tone: resolveTone(section.props.tone, "plain"),
      as,
      size: sizeProp(section.props),
    }),
    drawnByTheOracle,
  );
  assert.ok(compared >= 2, `the goldens draw steps sections (${compared} compared)`);
});

const STEP_LISTS: StepEntry[][] = [
  [],
  [{ title: "Κλείστε ραντεβού", text: "Online ή τηλεφωνικά." }],
  [
    { title: "Ένα", text: "" },
    { title: "", text: "Μόνο κείμενο,\nσε δύο γραμμές." },
    { title: "Τρία", text: "Τρίτο." },
    { title: "Τέσσερα", text: "Τέταρτο." },
    { title: "Πέντε", text: "Πέμπτο." },
  ],
];
const BRING_LISTS: string[][] = [[], ["Ταυτότητα"], ["Ταυτότητα", "Παλιές εξετάσεις", "Λίστα φαρμάκων"]];
/** Heading words, taken in turn (with every list and layout each comes round many times). */
const STEP_HEADINGS: { kicker?: string; title?: string; intro?: string }[] = [
  {},
  { kicker: "Η επίσκεψη", intro: " " },
  { title: "Η πρώτη σας επίσκεψη", intro: "Τι να περιμένετε." },
  { kicker: "Η επίσκεψη", title: "Βήμα βήμα" },
  { kicker: " ", title: " ", intro: "" },
];
const BRING_TITLES = [undefined, "  ", "Μην ξεχάσετε"];
const SIZES: (SectionSizing | null)[] = [null, { size: "large", phone: "large" }, { size: "small", phone: "normal" }];

/** The layouts the old markup drew, the only ones the oracle knows: the newer looks have tests of their own. */
const ORACLE_STEPS_LAYOUTS = ["horizontal", "vertical", "cards"] as const;

test("steps: the preset matches the old section over every layout, tone, size, list, heading, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of ORACLE_STEPS_LAYOUTS) {
      for (const tone of SECTION_TONES) {
        for (const size of SIZES) {
          for (const as of HEADING_LEVELS) {
            for (const steps of STEP_LISTS) {
              for (const bring of BRING_LISTS) {
                const heading = STEP_HEADINGS[compared % STEP_HEADINGS.length];
                const bringTitle = BRING_TITLES[compared % BRING_TITLES.length];
                const stepsProps = { ...heading, steps, bring, bringTitle, layout, tone, as, size };
                const old = render(createElement(StepsOracle, stepsProps), locale);
                assert.equal(render(createElement(Steps, stepsProps), locale), old, JSON.stringify({ locale, ...stepsProps }));
                compared += 1;
              }
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * ORACLE_STEPS_LAYOUTS.length * SECTION_TONES.length * SIZES.length * HEADING_LEVELS.length * STEP_LISTS.length * BRING_LISTS.length);
});

// --- expertise and insurance ----------------------------------------------------------------------------------------

/** A stored `style` prop of the expertise / insurance sections, as the registry reads it. */
function chipStyle(value: unknown): ChipListVariant {
  return resolveKeyword(value, CHIP_LIST_VARIANTS, "chips");
}

test("expertise: every expertise section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("expertise", ({ section, as, locale, readers }) =>
    createElement(ExpertiseOracle, {
      expertise: readers.getPractice(locale).expertise,
      kicker: section.props.kicker as string | undefined,
      title: section.props.title as string | undefined,
      as,
      style: chipStyle(section.props.style),
      size: sizeProp(section.props),
    }),
    // 'portrait' (RS-UI-S13) is newer than the old markup: its golden alone holds it.
    ({ section }) => section.props.style !== "portrait",
  );
  assert.ok(compared >= 2, `the goldens draw expertise sections (${compared} compared)`);
});

test("insurance: every insurance section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("insurance", ({ section, as, locale, readers }) =>
    createElement(InsuranceOracle, {
      insurance: readers.getPractice(locale).insurance,
      kicker: section.props.kicker as string | undefined,
      title: section.props.title as string | undefined,
      as,
      style: chipStyle(section.props.style),
      fees: insuranceFees(section.props.fees),
      feesTitle: textProp(section.props.feesTitle),
      feesNote: textProp(section.props.feesNote),
      size: sizeProp(section.props),
    }),
    // The oracle (the old section) never learns the strip (RS-UI-S03): its golden is held by `golden-sections.test.ts` alone.
    ({ section }) => section.props.style !== "strip",
  );
  assert.ok(compared >= 2, `the goldens draw insurance sections (${compared} compared)`);
});

const NAME_LISTS: string[][] = [[], ["Ουρολογία"], ["Ουρολιθίαση", "Προστάτης", "Ανδρολογία & γονιμότητα", "Πολύ μακρύ όνομα εξειδίκευσης που σπάει"]];
/** Kicker and title, taken in turn. */
const CHIP_HEADINGS: { kicker?: string; title?: string }[] = [{}, { kicker: "Εξειδίκευση" }, { title: "Τι κάνω" }, { kicker: " ", title: "Τι κάνω" }];
const FEE_LISTS: InsuranceFee[][] = [[], [{ service: "Επίσκεψη", price: "50 €" }], [{ service: "Υπέρηχος νεφρών και κύστης με πολύ μακρύ όνομα", price: "" }, { service: "Επίσκεψη", price: "50 €" }]];
const FEE_WORDS: { feesTitle?: string; feesNote?: string }[] = [{}, { feesTitle: " ", feesNote: " " }, { feesTitle: "Τιμές", feesNote: "Οι τιμές περιλαμβάνουν ΦΠΑ." }];

test("expertise: the preset matches the old section over every style, size, list, heading, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const style of CHIP_LIST_VARIANTS) {
      for (const size of SIZES) {
        for (const as of HEADING_LEVELS) {
          for (const expertise of NAME_LISTS) {
            for (const heading of CHIP_HEADINGS) {
              const props = { ...heading, expertise, style, size, as };
              const old = render(createElement(ExpertiseOracle, props), locale);
              assert.equal(render(createElement(Expertise, props), locale), old, JSON.stringify({ locale, ...props }));
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * CHIP_LIST_VARIANTS.length * SIZES.length * HEADING_LEVELS.length * NAME_LISTS.length * CHIP_HEADINGS.length);
});

test("insurance: the preset matches the old section over every style, size, list, fee table, heading, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const style of CHIP_LIST_VARIANTS) {
      for (const size of SIZES) {
        for (const as of HEADING_LEVELS) {
          for (const insurance of NAME_LISTS) {
            for (const fees of FEE_LISTS) {
              for (const feeWords of FEE_WORDS) {
                const heading = CHIP_HEADINGS[compared % CHIP_HEADINGS.length];
                const props = { ...heading, ...feeWords, insurance, fees, style, size, as };
                const old = render(createElement(InsuranceOracle, props), locale);
                assert.equal(render(createElement(Insurance, props), locale), old, JSON.stringify({ locale, ...props }));
                compared += 1;
              }
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * CHIP_LIST_VARIANTS.length * SIZES.length * HEADING_LEVELS.length * NAME_LISTS.length * FEE_LISTS.length * FEE_WORDS.length);
});

// === Wave B: logo-strip, credentials, cv, presence-links, newsletter =================================================

// The newsletter form sits in its own chunk (`next/dynamic`): loaded here, it draws its real markup.
await loadLazyComponents();

/**
 * The markup the site streams (`renderToString`): it also shows where one text ends and the next begins (`<!-- -->`)
 * and every generated id (`useId`), which `renderToStaticMarkup` would hide or not reach.
 */
function renderStreamed(node: ReactNode, locale: Locale): string {
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToString(createElement(NextIntlClientProvider, intl, node));
}

/** The preset and the old markup, both streamed, are the same bytes. */
function assertSameStreamed(drawn: ReactNode, old: ReactNode, locale: Locale, where: unknown): void {
  assert.equal(renderStreamed(drawn, locale), renderStreamed(old, locale), JSON.stringify(where));
}

// --- logo-strip -----------------------------------------------------------------------------------------------------

test("logo-strip: every strip of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("logo-strip", ({ section, as, readers }) =>
    createElement(LogoStripOracle, {
      kicker: textProp(section.props.kicker),
      title: textProp(section.props.title),
      entries: logoStripEntries(section.props.items, readers),
      layout: resolveLogoStripLayout(section.props.layout),
      tone: resolveTone(section.props.tone, "plain"),
      as,
    }),
  );
  assert.ok(compared >= 4, `the goldens draw logo strips (${compared} compared)`);
});

/** The coverage document, with one raster logo of known size (so its `<picture>` and `sizes` are drawn too). */
function readersWithLogoSizes(): Readers {
  const content = parseContent(JSON.parse(readFileSync(DOCUMENTS[1].path, "utf8")));
  const sizes = { "content/media/portrait.png": { width: 800, height: 600 } };
  return createReaders(content, { assertSample: false, generatedMediaDimensions: sizes, mediaIndex: {}, now: () => FIXED_NOW });
}

/** The stored `items` one sweep step reads: none, one, and every kind of entry (named after its link, unlinked…). */
const LOGO_ITEM_LISTS: unknown[] = [
  [],
  [{ logo: "content/media/portrait.png", name: "Ιατρικός Σύλλογος", url: "https://www.example.org" }],
  [
    { logo: "content/media/portrait.png", name: "", url: "https://www.example.org/members" },
    { logo: null, name: "Επιστημονική Εταιρεία", url: "/contact" },
    { logo: null, name: "Νοσοκομείο", url: "/el/contact" },
    { logo: "content/media/logo.svg", name: "Χωρίς σύνδεσμο", url: null },
    { logo: "content/media/logo.svg", name: "Κακός σύνδεσμος", url: "javascript:alert(1)" },
    { logo: null, name: "", url: "https://www.example.org" },
    { logo: "content/media/logo.svg", name: "", url: "/contact" },
  ],
];
const LOGO_HEADINGS: { kicker?: string; title?: string }[] = [{}, { kicker: "Μέλος" }, { title: "Συνεργασίες" }, { kicker: " ", title: " " }, { kicker: "Μέλος", title: "Συνεργασίες" }];

test("logo-strip: the preset matches the old strip over every layout, tone, entry, heading, heading level and language", () => {
  const readers = readersWithLogoSizes();
  let compared = 0;
  let pictures = 0;
  for (const locale of LOCALES) {
    const data = partsData(readers, locale);
    for (const layout of LOGO_STRIP_LAYOUTS) {
      for (const tone of SECTION_TONES) {
        for (const items of LOGO_ITEM_LISTS) {
          for (const heading of LOGO_HEADINGS) {
            for (const as of HEADING_LEVELS) {
              const props = { ...heading, entries: logoStripEntries(items, readers), layout, tone, as };
              const old = createElement(LogoStripOracle, props);
              assertSameStreamed(createElement(LogoStrip, { ...props, data }), old, locale, { locale, layout, tone, items, heading, as });
              if (renderStreamed(old, locale).includes("<picture")) pictures += 1;
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.ok(pictures > 0, "the sweep draws logos with their size variants");
  assert.equal(compared, LOCALES.length * LOGO_STRIP_LAYOUTS.length * SECTION_TONES.length * LOGO_ITEM_LISTS.length * LOGO_HEADINGS.length * HEADING_LEVELS.length);
});

// --- credentials ----------------------------------------------------------------------------------------------------

test("credentials: every credentials section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("credentials", ({ section, as, locale, readers }) => {
    const { credentials, registrationNo, languages } = readers.getPractice(locale);
    return createElement(CredentialsOracle, {
      credentials,
      registrationNo,
      languages,
      kicker: section.props.kicker as string | undefined,
      title: section.props.title as string | undefined,
      registrationNoLabel: section.props.registrationNoLabel as string | undefined,
      languagesLabel: section.props.languagesLabel as string | undefined,
      as,
      layout: resolveCredentialsLayout(section.props.layout),
      tone: resolveTone(section.props.tone, CREDENTIALS_TONE_DEFAULT),
      size: sizeProp(section.props),
    });
  });
  assert.ok(compared >= 2, `the goldens draw credentials sections (${compared} compared)`);
});

const CREDENTIAL_LISTS: Practice["credentials"][] = [
  [],
  [{ title: "Ειδικότητα Ουρολογίας", year: 2010, institution: "ΕΚΠΑ" }],
  [
    { title: "", year: null, institution: "" },
    { title: "Μεταπτυχιακό με πολύ μακρύ τίτλο που αναδιπλώνεται", year: 0, institution: "Πανεπιστήμιο" },
    { title: "Διδακτορικό", year: 2020, institution: "" },
  ],
];
const REGISTRATION_NUMBERS = [null, "", "ΠΙΣ-12345"];
const LANGUAGE_LISTS: string[][] = [[], ["el", "en"], [" ", "Γερμανικά"]];
/** The two labels and the heading words, taken in turn. */
const CREDENTIAL_WORDS: { registrationNoLabel?: string; languagesLabel?: string; kicker?: string; title?: string }[] = [
  {},
  { registrationNoLabel: "Αρ. Μητρώου", languagesLabel: "Γλώσσες", kicker: "Σπουδές" },
  { registrationNoLabel: "", languagesLabel: " ", title: "Τίτλοι" },
  { registrationNoLabel: "Α.Μ.", kicker: " ", title: " " },
];

test("credentials: the preset matches the old section over every layout, tone, size, list, fact, label, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of CREDENTIALS_LAYOUTS) {
      for (const tone of SECTION_TONES) {
        for (const size of SIZES) {
          for (const as of HEADING_LEVELS) {
            for (const credentials of CREDENTIAL_LISTS) {
              for (const registrationNo of REGISTRATION_NUMBERS) {
                for (const languages of LANGUAGE_LISTS) {
                  const words = CREDENTIAL_WORDS[compared % CREDENTIAL_WORDS.length];
                  const props = { ...words, credentials, registrationNo, languages, layout, tone, size, as };
                  assertSameStreamed(createElement(Credentials, props), createElement(CredentialsOracle, props), locale, { locale, ...props });
                  compared += 1;
                }
              }
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * CREDENTIALS_LAYOUTS.length * SECTION_TONES.length * SIZES.length * HEADING_LEVELS.length * CREDENTIAL_LISTS.length * REGISTRATION_NUMBERS.length * LANGUAGE_LISTS.length);
});

// --- cv -------------------------------------------------------------------------------------------------------------

test("cv: every CV of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("cv", ({ section, as, locale, readers }) => {
    const { cv, languages, registrationNo } = readers.getPractice(locale);
    return createElement(CvOracle, {
      cv,
      languages,
      kicker: section.props.kicker as string | undefined,
      title: section.props.title as string | undefined,
      headings: section.props.headings as Partial<Record<string, string>> | undefined,
      registrationNo,
      registrationNoLabel: textProp(section.props.registrationNoLabel),
      as,
      layout: resolveCvLayout(section.props.layout),
      collapse: section.props.collapse === true,
      size: sizeProp(section.props),
    });
  });
  assert.ok(compared >= 2, `the goldens draw CVs (${compared} compared)`);
});

/** `count` entries, every one a little different (a link, no period, no subtitle). */
function cvEntries(prefix: string, count: number): CvEntryResolved[] {
  return Array.from({ length: count }, (_, index) => ({
    title: `${prefix} ${index + 1}`,
    subtitle: index % 3 === 1 ? null : `Φορέας ${index + 1}`,
    period: index % 4 === 2 ? null : `${2000 + index}–${2002 + index}`,
    url: index % 2 === 0 ? `https://doi.org/10.1000/${index}` : null,
  }));
}

const EMPTY_CV: Practice["cv"] = { education: [], experience: [], collaborations: [], memberships: [], publications: [] };
const CV_DOCUMENTS: Practice["cv"][] = [
  EMPTY_CV,
  { ...EMPTY_CV, education: [{ title: "Πτυχίο Ιατρικής", subtitle: "ΕΚΠΑ", period: "1998–2004" }] },
  {
    education: cvEntries("Σπουδές", 2),
    experience: [{ title: "", subtitle: "", period: "", url: null }],
    collaborations: cvEntries("Συνεργασία", 3),
    memberships: cvEntries("Μέλος", 1),
    publications: cvEntries("Δημοσίευση", 9),
  },
];
const CV_HEADINGS: (Partial<Record<string, string>> | undefined)[] = [
  undefined,
  { education: "Σπουδές", experience: "Εμπειρία", publications: "Δημοσιεύσεις", languages: "Γλώσσες" },
  { education: "", collaborations: " ", memberships: "Σύλλογοι", languages: "" },
];
/** The registration line and the heading words, taken in turn. */
const CV_WORDS: { registrationNo?: string | null; registrationNoLabel?: string; kicker?: string; title?: string }[] = [
  {},
  { registrationNo: "ΠΙΣ-12345", registrationNoLabel: "Αρ. Μητρώου Ιατρικού Συλλόγου", kicker: "Βιογραφικό" },
  { registrationNo: " ", registrationNoLabel: "Αρ. Μητρώου", title: "Η πορεία μου" },
  { registrationNo: " ΠΙΣ-1 ", registrationNoLabel: " Α.Μ. ", kicker: " ", title: " " },
  { registrationNo: "ΠΙΣ-1", registrationNoLabel: " " },
];

test("cv: the preset matches the old section over every layout, fold, size, group, heading, line, heading level and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const layout of CV_LAYOUTS) {
      for (const collapse of [false, true]) {
        for (const size of SIZES) {
          for (const as of HEADING_LEVELS) {
            for (const cv of CV_DOCUMENTS) {
              for (const languages of LANGUAGE_LISTS) {
                for (const headings of CV_HEADINGS) {
                  const words = CV_WORDS[compared % CV_WORDS.length];
                  const props = { ...words, cv, languages, headings, layout, collapse, size, as };
                  assertSameStreamed(createElement(Cv, props), createElement(CvOracle, props), locale, { locale, ...props });
                  compared += 1;
                }
              }
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * CV_LAYOUTS.length * 2 * SIZES.length * HEADING_LEVELS.length * CV_DOCUMENTS.length * LANGUAGE_LISTS.length * CV_HEADINGS.length);
});

// --- presence-links -------------------------------------------------------------------------------------------------

test("presence-links: every links row of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("presence-links", ({ section, readers, pageHasMap }) =>
    createElement(PresenceLinksOracle, {
      presence: presenceForPage(readers.getPresence(), pageHasMap),
      vertical: readers.getVertical(),
      title: section.props.title as string | undefined,
      labels: section.props.labels as Partial<Record<string, string>> | undefined,
      rhythm: rhythmProp(section.props.rhythm),
      style: resolvePresenceStyle(section.props.style),
    }),
  );
  assert.ok(compared >= 4, `the goldens draw presence links (${compared} compared)`);
});

/** The profiles one sweep step has: none, one, and all of them (one refused, one with a page path). */
const PRESENCE_SETS: Partial<Presence>[] = [
  {},
  { google: "https://www.google.com/maps/place/x" },
  {
    doctoranytime: "https://www.doctoranytime.gr/giatros/x",
    google: "javascript:alert(1)",
    googleMaps: "https://maps.google.com/?cid=1",
    xrysosOdigos: "/contact",
    vrisko: "https://www.vrisko.gr/x",
  },
];
const PRESENCE_LABELS: (Partial<Record<string, string>> | undefined)[] = [
  undefined,
  { doctoranytime: "Κλείστε ραντεβού", vrisko: "ΈναΠάραΠολύΜακρύΌνομαΧωρίςΚενάΠουΔενΣπάει" },
  { google: "", googleMaps: " " },
];
const PRESENCE_TITLES = [undefined, "", "Βρείτε μας"];

test("presence-links: the preset matches the old section over every style, rhythm, profile, label, title and language", () => {
  const readers = readersOf(DOCUMENTS[0].path);
  let compared = 0;
  for (const locale of LOCALES) {
    for (const style of PRESENCE_STYLES) {
      for (const rhythm of ["classic", "compact"] as const) {
        for (const profiles of PRESENCE_SETS) {
          for (const labels of PRESENCE_LABELS) {
            for (const title of PRESENCE_TITLES) {
              const props = { presence: { ...readers.getPresence(), doctoranytime: null, google: null, googleMaps: null, xrysosOdigos: null, vrisko: null, ...profiles }, vertical: readers.getVertical(), labels, title, rhythm, style };
              assertSameStreamed(createElement(PresenceLinks, props), createElement(PresenceLinksOracle, props), locale, { locale, profiles, labels, title, rhythm, style });
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.equal(compared, LOCALES.length * PRESENCE_STYLES.length * 2 * PRESENCE_SETS.length * PRESENCE_LABELS.length * PRESENCE_TITLES.length);
});

// --- newsletter -----------------------------------------------------------------------------------------------------

test("newsletter: every newsletter section of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("newsletter", ({ section, as, readers }) =>
    createElement(NewsletterOracle, {
      title: (section.props.title ?? section.props.heading) as string | undefined,
      consentText: section.props.consentText as string | undefined,
      successMessage: section.props.successMessage as string | undefined,
      as,
      style: resolveNewsletterStyle(section.props.style),
      turnstileSiteKey: readers.getTurnstileSiteKey(),
    }),
  );
  assert.ok(compared >= 6, `the goldens draw newsletter sections (${compared} compared)`);
});

const NEWSLETTER_TITLES = [undefined, "", " ", "Ενημερωτικό δελτίο"];
const NEWSLETTER_WORDS: { consentText?: string; successMessage?: string }[] = [{}, { consentText: "", successMessage: "" }, { consentText: "Συμφωνώ.", successMessage: "Ευχαριστούμε." }];
/** No Turnstile, and a site key: the check's box then carries a generated id (`useId`), which must not move. */
const TURNSTILE_KEYS = [null, "0x4AAAAAAA-test-key"];

test("newsletter: the preset matches the old section over every style, title, text, Turnstile key, heading level and language", () => {
  let compared = 0;
  let checks = 0;
  for (const locale of LOCALES) {
    for (const style of NEWSLETTER_STYLES) {
      for (const title of NEWSLETTER_TITLES) {
        for (const words of NEWSLETTER_WORDS) {
          for (const turnstileSiteKey of TURNSTILE_KEYS) {
            for (const as of HEADING_LEVELS) {
              const props = { ...words, title, style, turnstileSiteKey, as };
              const old = createElement(NewsletterOracle, props);
              assertSameStreamed(createElement(Newsletter, props), old, locale, { locale, ...props });
              if (turnstileSiteKey && /<div id="[^"]+"><\/div>/.test(renderStreamed(old, locale))) checks += 1;
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.ok(checks > 0, "the sweep draws the Turnstile box with its generated id");
  assert.equal(compared, LOCALES.length * NEWSLETTER_STYLES.length * NEWSLETTER_TITLES.length * NEWSLETTER_WORDS.length * TURNSTILE_KEYS.length * HEADING_LEVELS.length);
});

// --- doctor-hero ----------------------------------------------------------------------------------------------------

/** A hero the oracle (the old section) can draw: one of the present looks, with none of the ticked points of RS-UI-S25 (the new looks and the points have their own goldens). */
const isOracleHero = ({ section }: GoldenSection) =>
  PRESENT_HERO_LAYOUTS.some((layout) => layout === resolveHeroLayout(section.props.layout)) && heroPromises(section.props.promises).length === 0;

test("doctor-hero: every hero of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections(
    "doctor-hero",
    ({ section, as, locale, readers }) => createElement(DoctorHeroOracle, doctorHeroInput(section.props, locale, as, readers)),
    isOracleHero,
  );
  assert.ok(compared >= 2, `the goldens draw heroes (${compared} compared)`);
});

/** The hero's photos: none, pictures without size variants (svg), and photos with them (a raster with its width). */
const HERO_PHOTO_SETS: Partial<ComponentProps<typeof DoctorHero>>[] = [
  {},
  {
    portraitSrc: "content/media/portrait.svg",
    portraitUrl: "/media/portrait.svg",
    portraitAlt: "Ο ιατρός στο ιατρείο του",
    backgroundSrc: "content/media/hero.svg",
    backgroundUrl: "/media/hero.svg",
    logoSrc: "content/media/logo.svg",
    logoUrl: "/media/logo.svg",
    logoWidth: 400,
    logoHeight: 200,
  },
  {
    portraitSrc: "content/media/portrait.jpg",
    portraitUrl: mediaOriginalUrl("content/media/portrait.jpg"),
    portraitWidth: 1200,
    portraitHeight: 1200,
    backgroundSrc: "content/media/hero-bg.jpg",
    backgroundUrl: mediaOriginalUrl("content/media/hero-bg.jpg"),
    backgroundWidth: 2400,
    backgroundHeight: 1600,
    logoSrc: "content/media/logo.png",
    logoUrl: mediaOriginalUrl("content/media/logo.png"),
    logoWidth: 800,
    logoHeight: 400,
  },
];
/** The texts, taken in turn: all of them, none, blanks the old hero still drew, a long surname. */
const HERO_WORDS: Partial<ComponentProps<typeof DoctorHero>>[] = [
  { kicker: "Ουρολόγος", doctorName: "Ιωάννης Παπαδόπουλος", specialty: "Ανδρολόγος", trustLine: "Ραντεβού εντός 48 ωρών." },
  {},
  { kicker: " ", doctorName: " ", specialty: "", trustLine: " " },
  { doctorName: "Ανδρέας Παπαδοπουλοκωνσταντινόπουλος", specialty: "Ουρολόγος – Ανδρολόγος, MSc, MD, PhDc" },
];
/** The button labels, taken in turn: all, none, empty ones, and blanks. */
const HERO_LABELS: Partial<ComponentProps<typeof DoctorHero>>[] = [
  { bookOnlineLabel: "Κλείστε online", bookDoctorAnytimeLabel: "Κλείστε ραντεβού", bookDoctorAnytimeSecondaryLabel: "…στο DoctorAnytime", callLabel: "Καλέστε μας" },
  {},
  { bookOnlineLabel: "", bookDoctorAnytimeLabel: "", bookDoctorAnytimeSecondaryLabel: "", callLabel: "" },
  { bookOnlineLabel: " ", bookDoctorAnytimeSecondaryLabel: "DoctorAnytime", callLabel: " " },
];
/** The veil and the crop, taken in turn. */
const HERO_LOOKS: Partial<ComponentProps<typeof DoctorHero>>[] = [{}, { backgroundVeil: 55, backgroundPosition: "top" }, { backgroundVeil: 95, backgroundPosition: "bottom" }];
/** The Cal.com button's address: the same-page anchor (default), a page path, a page path with its locale. */
const CALCOM_HREFS = [undefined, "/contact#cal-booking-inline", "/el/contact#cal-booking-inline"];
/** The oracle (test-fixtures/preset-oracles/doctor-hero.tsx) never learns the looks of RS-UI-S24; their own tests hold them. */
const PRESENT_HERO_LAYOUTS = DOCTOR_HERO_LAYOUTS.filter((layout) => layout !== HERO_COLOR_LAYOUT && layout !== HERO_PHOTO_LAYOUT);
const HERO_LAYOUTS = [undefined, ...PRESENT_HERO_LAYOUTS];

test("doctor-hero: the preset matches the old section over every layout, photo, booking setup, label, veil and heading level", () => {
  let compared = 0;
  let priorities = 0;
  for (const locale of LOCALES) {
    for (const layout of HERO_LAYOUTS) {
      for (const as of HEADING_LEVELS) {
        for (const photos of HERO_PHOTO_SETS) {
          for (const hasCalcom of [false, true]) {
            for (const doctorAnytimeUrl of [null, "https://www.doctoranytime.gr/d/Ourologos/x"]) {
              for (const callHref of [null, "tel:+302101234567"]) {
                for (const desktopButtons of [false, true]) {
                  const words = HERO_WORDS[compared % HERO_WORDS.length];
                  const labels = HERO_LABELS[Math.floor(compared / 2) % HERO_LABELS.length];
                  const looks = HERO_LOOKS[compared % HERO_LOOKS.length];
                  const calcomHref = CALCOM_HREFS[Math.floor(compared / 3) % CALCOM_HREFS.length];
                  const props = { ...photos, ...words, ...labels, ...looks, layout, as, hasCalcom, doctorAnytimeUrl, callHref, calcomHref, desktopButtons };
                  const old = createElement(DoctorHeroOracle, props);
                  assertSameStreamed(createElement(DoctorHero, props), old, locale, { locale, ...props });
                  if (renderStreamed(old, locale).includes('fetchPriority="high"')) priorities += 1;
                  compared += 1;
                }
              }
            }
          }
        }
      }
    }
  }
  assert.ok(priorities > 0, "the sweep draws a photo at high priority");
  assert.equal(compared, LOCALES.length * HERO_LAYOUTS.length * HEADING_LEVELS.length * HERO_PHOTO_SETS.length * 2 * 2 * 2 * 2);
});

test("doctor-hero: the same, over every label set for each booking setup (the label is the button's switch)", () => {
  let compared = 0;
  for (const layout of PRESENT_HERO_LAYOUTS) {
    for (const labels of HERO_LABELS) {
      for (const hasCalcom of [false, true]) {
        for (const doctorAnytimeUrl of [null, "https://www.doctoranytime.gr/d/Ourologos/x"]) {
          for (const callHref of [null, "tel:+302101234567"]) {
            for (const calcomHref of CALCOM_HREFS) {
              const props = { ...HERO_WORDS[0], ...labels, layout, hasCalcom, doctorAnytimeUrl, callHref, calcomHref };
              assertSameStreamed(createElement(DoctorHero, props), createElement(DoctorHeroOracle, props), "el", props);
              compared += 1;
            }
          }
        }
      }
    }
  }
  assert.equal(compared, PRESENT_HERO_LAYOUTS.length * HERO_LABELS.length * 2 * 2 * 2 * CALCOM_HREFS.length);
});

// --- freeform -------------------------------------------------------------------------------------------------------

test("freeform: every free composition of the golden pages is byte-identical from its preset tree, and is the committed golden's", () => {
  const compared = compareGoldenSections("freeform", ({ section, as, readers }) =>
    createElement(FreeformOracle, { props: section.props, mediaUrl: readers.mediaUrl, mediaDimensions: readers.mediaDimensions, as }),
  );
  assert.ok(compared >= 2, `the goldens draw free compositions (${compared} compared)`);
});

/** A media library of the sweep: `content/media/…` files resolve, one picture has a known size. */
const freeformMediaUrl = (path: unknown) => (typeof path === "string" && path.startsWith("content/media/") ? `/media/${path.slice("content/media/".length)}` : null);
const freeformMediaDimensions = (path: unknown) => (path === "content/media/photo.jpg" ? { width: 1200, height: 800 } : null);

/** Each of the 9 kinds, with the props that make it draw, draw nothing, or fall back. */
const FREEFORM_KIND_PROPS: Record<string, Record<string, unknown>[]> = {
  text: [
    { text: "Ένα κείμενο.\n\nΔεύτερη παράγραφος." },
    { text: "## Υπότιτλος\n\n- ένα\n- δύο\n\n3. τρία\n4. τέσσερα\n\nΓραμμή\nμε αλλαγή" },
    { text: "" },
    { text: 42 },
    {},
  ],
  image: [{ src: "content/media/photo.jpg", alt: "Το ιατρείο" }, { src: "content/media/other.png" }, { src: "https://other.site/x.jpg", alt: "x" }, { src: 7 }, {}],
  button: [
    { label: "Κράτηση", href: "/contact" },
    { label: "Κράτηση", href: "/el/contact" },
    { label: "Κράτηση", href: "/en" },
    { label: "Site", href: "https://example.com/x" },
    { label: "Mail", href: "mailto:a@b.gr" },
    { label: "Τηλ.", href: "tel:+30210" },
    { label: "Άγκυρα", href: "#faq" },
    { label: "Κακό", href: "javascript:alert(1)" },
    { label: "Άλλο", href: "//evil.example" },
    { label: 5, href: "/contact" },
    { label: "Χωρίς σύνδεσμο" },
  ],
  link: [{ label: "Δείτε", href: "/services" }, { label: "Εξωτερικό", href: "https://example.com" }, { label: "Κακό", href: "data:text/html,x" }],
  divider: [{}],
  spacer: [{ height: 64 }, {}, { height: "64" }],
  gallery: [
    { images: ["content/media/a.jpg", { src: "content/media/photo.jpg", alt: "Αίθουσα" }, { src: "https://other.site/b.jpg", alt: "" }, 3, null] },
    { images: ["https://other.site/only.jpg"] },
    { images: [] },
    {},
  ],
  video: [
    { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    { url: "https://vimeo.com/76979871" },
    { url: "http://www.youtube.com/watch?v=dQw4w9WgXcQ" },
    { url: "content/media/clip.mp4" },
    { url: "https://other.site/x.mp4" },
    { url: "clip.mp4" },
    { url: "" },
  ],
  map: [{ embedUrl: "https://www.google.com/maps/embed?pb=!1m18" }, { embedUrl: "https://evil.example/maps" }, { embedUrl: 1 }, {}],
};

/** Per-device placements, taken in turn: none, every device, a hidden phone cell, a reordered tablet. */
const FREEFORM_LAYOUTS: Record<string, unknown>[] = [
  {},
  { desktop: { x: 0, y: 0, w: 6, h: 2 }, tablet: { x: 2, y: 1, w: 8, h: 3 }, mobile: { x: 0, y: 0, w: 12, h: 1 } },
  { desktop: { x: 6, y: 2, w: 6, h: 4, order: 2 }, mobile: { hidden: true } },
  { tablet: { order: 1, hidden: false, x: "1" }, desktop: null },
];
/** The effects, taken in turn: none, every one, the scroll fade alone, unknown values. */
const FREEFORM_EFFECTS: Record<string, unknown>[] = [
  {},
  { hover: "lift", entrance: "fade", scroll: "fade-in" },
  { scroll: "fade-in" },
  { hover: "glow", entrance: "slide-up" },
  { hover: "spin", entrance: "zoom", scroll: "always" },
];
/** The pop-up link a button or link may open instead of its address. */
const FREEFORM_POPUPS = [undefined, "block-offer", 7];

test("freeform: the preset matches the old section over every element kind, device placement, effect, pop-up link and language", () => {
  let compared = 0;
  for (const locale of LOCALES) {
    for (const [type, propSets] of Object.entries(FREEFORM_KIND_PROPS)) {
      for (const elementProps of propSets) {
        for (const layout of FREEFORM_LAYOUTS) {
          for (const animations of FREEFORM_EFFECTS) {
            for (const modalBlockId of FREEFORM_POPUPS) {
              const as = HEADING_LEVELS[compared % HEADING_LEVELS.length];
              const element = { id: `el-${type}`, type, props: elementProps, layout: { ...layout, animations }, modalBlockId };
              const props = { props: { elements: [element] }, mediaUrl: freeformMediaUrl, mediaDimensions: freeformMediaDimensions, as };
              const where = { locale, element, as };
              assert.equal(render(createElement(FreeformSection, props), locale), render(createElement(FreeformOracle, props), locale), JSON.stringify(where));
              assertSameStreamed(createElement(FreeformSection, props), createElement(FreeformOracle, props), locale, where);
              compared += 1;
            }
          }
        }
      }
    }
  }
  const kinds = Object.values(FREEFORM_KIND_PROPS).reduce((total, sets) => total + sets.length, 0);
  assert.equal(compared, LOCALES.length * kinds * FREEFORM_LAYOUTS.length * FREEFORM_EFFECTS.length * FREEFORM_POPUPS.length);
});

/** Whole compositions: every kind together (a video and a map card at once), shared or missing ids, odd stored data. */
const FREEFORM_COMPOSITIONS: unknown[] = [
  undefined,
  [],
  "elements",
  [null, 3, "x", {}],
  Object.entries(FREEFORM_KIND_PROPS).map(([type, propSets], index) => ({
    id: `el-${index}`,
    type,
    props: propSets[0],
    layout: { desktop: { x: index % 12, y: index, w: 4, h: 1 }, animations: { scroll: index % 2 === 0 ? "fade-in" : "none", hover: "lift" } },
  })),
  [
    { id: "same", type: "text", props: { text: "Α" } },
    { id: "same", type: "video", props: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, layout: { animations: { scroll: "fade-in" } } },
    { id: "", type: "map", props: { embedUrl: "https://www.google.com/maps/embed?pb=!1m18" } },
    { type: "button", props: { label: "Προσφορά" }, modalBlockId: "offer" },
    { id: "unknown", type: "carousel", props: {} },
  ],
];

test("freeform: the same over whole compositions (every kind at once, shared ids, odd stored data), with and without picture sizes", () => {
  let compared = 0;
  let consentCards = 0;
  for (const locale of LOCALES) {
    for (const elements of FREEFORM_COMPOSITIONS) {
      for (const mediaDimensions of [freeformMediaDimensions, undefined]) {
        for (const as of [undefined, ...HEADING_LEVELS]) {
          const props = { props: { elements }, mediaUrl: freeformMediaUrl, mediaDimensions, as };
          const old = createElement(FreeformOracle, props);
          assert.equal(render(createElement(FreeformSection, props), locale), render(old, locale), JSON.stringify({ locale, elements, as }));
          assertSameStreamed(createElement(FreeformSection, props), old, locale, { locale, elements, as });
          if (/aspect-video|h-64/.test(renderStreamed(old, locale))) consentCards += 1;
          compared += 1;
        }
      }
    }
  }
  assert.ok(consentCards > 0, "the sweep draws consent cards");
  assert.equal(compared, LOCALES.length * FREEFORM_COMPOSITIONS.length * 2 * 3);
});
