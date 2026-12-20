import assert from "node:assert/strict";
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ServiceDetail } from "@/components/services/service-detail";
import { createReaders, type Readers } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { serviceDetailProps } from "@/lib/service-detail-props";
import type { Locale } from "@/lib/types";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * Golden HTML of the service page body (`ServiceDetail`), plan 36 WP3: the procedure-page fields (sections, FAQ,
 * curated related, note, reviewed stamp) are optional, and a service that uses none of them must render byte for
 * byte as it did before them. The props are built the way `src/app/[locale]/services/[service]/page.tsx` builds
 * them (its `extras` and curated `related` included), from the committed doctor example (no service there uses the
 * new fields), plus two hand-made variants
 * for the branches the example does not reach (a photo with body text and a duration; no hub, booking or others).
 *
 * `UPDATE_GOLDENS=1 npm test` rewrites the files — allowed only with an approved reason in the commit message.
 */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "test-fixtures", "golden", "service-detail");
const EXAMPLE_PATH = join(HERE, "..", "..", "content", "examples", "doctor.content.json");
const LOCALES: readonly Locale[] = ["el", "en"];
const CATALOGUES = { el, en } as const;
const UPDATE = process.env.UPDATE_GOLDENS === "1";

type Props = ComponentProps<typeof ServiceDetail>;

function render(props: Props, locale: Locale): string {
  // NextIntlClientProvider types `children` as required; react/no-children-prop forbids it in a props literal.
  const intl = { locale, messages: CATALOGUES[locale], timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ServiceDetail, props)));
}

/**
 * The route's props for one service, from these readers: `serviceDetailProps`, which `ServicePageRoute` and the
 * editor's preview of a service page (D2) both use — so these goldens pin the preview's page too.
 */
function routeProps(readers: Readers, locale: Locale, slug: string): Props {
  const texts = {
    services: createTranslator({ locale, messages: CATALOGUES[locale], namespace: "services" }),
    nav: createTranslator({ locale, messages: CATALOGUES[locale], namespace: "nav" }),
    servicePage: createTranslator({ locale, messages: CATALOGUES[locale], namespace: "servicePage" }),
    easyUse: createTranslator({ locale, messages: CATALOGUES[locale], namespace: "easyUse" }),
  };
  const props = serviceDetailProps(readers, locale, slug, texts);
  assert.ok(props, slug);
  return props;
}

function renderGoldens(): Map<string, string> {
  const files = new Map<string, string>();
  const content = parseContent(JSON.parse(readFileSync(EXAMPLE_PATH, "utf8")));
  const readers = createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
  for (const locale of LOCALES) {
    for (const { slug } of readers.getServicePages(locale)) {
      files.set(`doctor-${slug}-${locale}.html`, render(routeProps(readers, locale, slug), locale));
    }
    const base = routeProps(readers, locale, readers.getServicePages(locale)[0].slug);
    const photo: Props = {
      ...base,
      service: {
        ...base.service,
        image: "content/media/services/cystoscopy.jpg",
        imageUrl: "/media/services/cystoscopy.jpg",
        imageWidth: 1600,
        imageHeight: 900,
        imageAlt: "Εξεταστήριο",
        paragraphs: ["Πρώτη παράγραφος.", "Δεύτερη παράγραφος."],
      },
      durationLabel: "30′",
    };
    files.set(`variant-photo-${locale}.html`, render(photo, locale));
    const bare: Props = { ...base, service: { ...base.service, placeholderUrl: null }, related: [], indexHref: null, cta: null, phone: null };
    files.set(`variant-bare-${locale}.html`, render(bare, locale));
  }
  return files;
}

const normalise = (html: string) => html.replace(/\r\n/g, "\n");
const goldens = renderGoldens();

if (UPDATE) {
  mkdirSync(GOLDEN_DIR, { recursive: true });
  for (const [file, html] of goldens) writeFileSync(join(GOLDEN_DIR, file), html);
}

test("service goldens prove the 'no new fields' case: the example's services use none of them", () => {
  const content = parseContent(JSON.parse(readFileSync(EXAMPLE_PATH, "utf8")));
  assert.equal(content.vertical, "doctor");
  if (content.vertical !== "doctor") return;
  assert.equal(content.site.serviceNote ?? null, null);
  for (const service of content.practice.services) {
    for (const key of ["sections", "faq", "related", "reviewedAt"] as const) assert.equal(service[key], undefined, `${service.slug}.${key}`);
  }
});

test("service goldens: every example service in both locales, plus the two variants", () => {
  assert.ok(goldens.size >= 6, "at least one example service and both variants, per locale");
  const onDisk = readdirSync(GOLDEN_DIR).filter((file) => file.endsWith(".html"));
  assert.deepEqual(onDisk.filter((file) => !goldens.has(file)), [], "a golden on disk that is no longer produced");
});

for (const [file, html] of goldens) {
  test(`service golden: ${file} is byte-identical to the markup before the procedure-page fields`, () => {
    let expected: string;
    try {
      expected = readFileSync(join(GOLDEN_DIR, file), "utf8");
    } catch {
      assert.fail(`missing golden ${file}: a new one needs an approved UPDATE_GOLDENS=1 run`);
    }
    assert.equal(normalise(html), normalise(expected));
  });
}
