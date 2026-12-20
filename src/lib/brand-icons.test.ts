import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { BRAND_MARKS } from "@/components/shared/brand-marks";
import { BRAND_LINK_CLASS, SOCIAL_LINK_CLASS, SocialLinks } from "@/components/shared/social-links";
import { BRAND_COLORS, BRAND_ICON_MODES, type BrandIconMode } from "@/lib/brand-colors";
import { contrastRatio } from "@/lib/contrast";
import { SITE_FIELD_SPECS } from "@/lib/field-specs/site";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import el from "@/messages/el.json";

/*
 * `site.footer.brandIcons` (plan 36): the footer's round link icons in their apps' own colours. The default is
 * byte-identical (footer-golden.test.ts holds the whole footer); this file holds the colours and the three modes.
 */

const WHITE = "#FFFFFF";
/** WCAG's minimum contrast for a meaningful graphic against what is next to it (1.4.11). */
const MIN_NON_TEXT_CONTRAST = 3;
const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const readers = createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false });
const contact = readers.getContactFacts();
const row = (brandIcons?: BrandIconMode) =>
  renderToStaticMarkup(
    createElement(
      NextIntlClientProvider,
      intl,
      createElement(SocialLinks, {
        urls: contact.social,
        messengers: contact.messengers,
        doctorAnytimeUrl: readers.getPresence().doctoranytime,
        brandIcons,
      }),
    ),
  );
const links = (html: string) => [...html.matchAll(/<a [^>]*>/g)].map((m) => m[0]);
const attr = (tag: string, name: string) => tag.match(new RegExp(`\\s${name}="([^"]*)"`))?.[1] ?? null;

test("brand colours: a white mark keeps at least 3:1 on every app's colour (WCAG 1.4.11)", () => {
  for (const [key, color] of Object.entries(BRAND_COLORS)) {
    const ratio = contrastRatio(color, WHITE);
    assert.ok(ratio >= MIN_NON_TEXT_CONTRAST, `${key} ${color}: ${ratio.toFixed(2)}:1`);
  }
  // Why WhatsApp uses its darker official green.
  assert.ok(contrastRatio("#25D366", WHITE) < MIN_NON_TEXT_CONTRAST);
  assert.equal(BRAND_COLORS.whatsapp, "#128C7E");
  // The formula itself: black on white is 21:1, a colour on itself 1:1.
  assert.equal(Math.round(contrastRatio("#000000", WHITE)), 21);
  assert.equal(contrastRatio("#7360F2", "#7360F2"), 1);
});

test("brand marks: every round link icon has its app's mark and colour", () => {
  assert.deepEqual(Object.keys(BRAND_MARKS).sort(), Object.keys(BRAND_COLORS).sort());
});

test("brand icons off (the default): today's circles, no colour, no mark", () => {
  const html = row();
  assert.equal(row("off"), html);
  assert.ok(!html.includes("--brand-color") && !html.includes("data-brand-icon"));
  const tags = links(html);
  assert.equal(tags.length, 11, "DoctorAnytime, WhatsApp, Viber and the eight profiles");
  for (const tag of tags) assert.equal(attr(tag, "class"), SOCIAL_LINK_CLASS);
});

for (const mode of ["hover", "always"] as const) {
  test(`brand icons «${mode}»: every circle carries its app's colour and the shared class; the names stay`, () => {
    const html = row(mode);
    const tags = links(html);
    assert.equal(tags.length, 11);
    for (const tag of tags) {
      assert.equal(attr(tag, "class"), BRAND_LINK_CLASS[mode]);
      assert.equal(attr(tag, "data-brand-icon"), mode);
      assert.ok(attr(tag, "aria-label"), "each link keeps its accessible name");
      assert.match(attr(tag, "style") ?? "", /^--brand-color:#[0-9A-F]{6}$/);
    }
    const colorOf = (selector: string) => attr(tags.find((tag) => tag.includes(selector)) ?? "", "style");
    assert.equal(colorOf('data-messenger="whatsapp"'), "--brand-color:#128C7E");
    assert.equal(colorOf('data-messenger="viber"'), "--brand-color:#7360F2");
    assert.equal(colorOf('data-booking="doctoranytime"'), "--brand-color:#0039D8");
    assert.equal(colorOf("linkedin.com"), "--brand-color:#0A66C2");
    // Solid marks, decorative; the outline glyphs are gone.
    assert.ok(!html.includes('stroke="currentColor"'));
    assert.equal((html.match(/<svg [^>]*aria-hidden="true"[^>]*fill="currentColor"|<svg [^>]*fill="currentColor"[^>]*aria-hidden="true"/g) ?? []).length, 11);
  });
}

test("brand icons: the focus ring stays, hover is visible, and motion only under motion-safe", () => {
  for (const mode of ["hover", "always"] as const) {
    const classes = BRAND_LINK_CLASS[mode].split(" ");
    assert.ok(classes.includes("focus-visible:ring-3") && classes.includes("focus-visible:ring-ring/50"), `${mode}: the shared focus ring`);
    assert.ok(classes.some((c) => c.startsWith("hover:")), `${mode}: a hover response`);
    assert.ok(classes.includes("motion-reduce:transition-none"), `${mode}: no transition when less motion is asked for`);
    assert.deepEqual(classes.filter((c) => /(^|:)-?translate-/.test(c) && !c.startsWith("motion-safe:")), [], `${mode}: transforms are motion-safe`);
  }
  assert.ok(BRAND_LINK_CLASS.always.split(" ").includes("text-white") && BRAND_LINK_CLASS.always.split(" ").includes("bg-(--brand-color)"));
  assert.ok(BRAND_LINK_CLASS.hover.split(" ").includes("hover:bg-(--brand-color)") && BRAND_LINK_CLASS.hover.split(" ").includes("focus-visible:bg-(--brand-color)"));
});

test("site.footer.brandIcons: «Όχι» by default, the three modes stored, anything else refused; the form reads and writes it", () => {
  const raw = structuredClone(doctorExample) as Record<string, any>;
  assert.equal(parseContent(raw).site.footer.brandIcons, "always", "the example (and so every new site) starts coloured (plan 41)");
  delete raw.site.footer.brandIcons;
  assert.equal(parseContent(raw).site.footer.brandIcons, "off", "a site that never set it keeps today's neutral circles");
  for (const mode of BRAND_ICON_MODES) {
    raw.site.footer.brandIcons = mode;
    assert.equal(parseContent(raw).site.footer.brandIcons, mode);
  }
  raw.site.footer.brandIcons = "pink";
  assert.throws(() => parseContent(raw));

  const spec = SITE_FIELD_SPECS.footer;
  const field = spec.fields.find((entry) => entry.name === "brandIcons");
  assert.ok(field && field.kind === "choice");
  assert.equal(field.default, "off");
  assert.deepEqual(field.options.map((option) => [option.value, option.label]), [
    ["off", "Όχι"],
    ["hover", "Με ποντίκι"],
    ["always", "Πάντα"],
  ]);
  const neverSet = structuredClone(doctorExample) as Record<string, any>;
  delete neverSet.site.footer.brandIcons;
  const content = parseContent(neverSet);
  const bag = spec.read(spec.select(content));
  assert.equal(bag.brandIcons, "off");
  const written = spec.write(content, { ...bag, brandIcons: "always" });
  assert.equal(written.site.footer.brandIcons, "always");
  assert.equal(spec.write(content, { ...bag, brandIcons: "nonsense" }).site.footer.brandIcons, "off", "an unknown value keeps the stored one");
});
