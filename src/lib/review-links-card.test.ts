import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import { BASE_CSS_TEXT } from "@/lib/base-palette";
import { compositeOver, contrastRatio, NORMAL_TEXT_MINIMUM, resolvePalette } from "@/lib/contrast";
import { MEDIA_SPECS } from "@/lib/field-specs/media";
import { resolveReviewLinkStyle, REVIEW_LINK_STYLES } from "@/lib/media-layouts";
import {
  REVIEWS_GROUP_BUTTON_CLASS,
  REVIEWS_GROUP_BUTTONS_CLASS,
  REVIEWS_GROUP_CARD_CLASS,
  REVIEWS_GROUP_TITLE_CLASS,
  REVIEWS_LINK_CARD_CLASS,
  REVIEWS_LINK_CARD_EXTERNAL_CLASS,
  REVIEWS_LINK_CLASS,
  REVIEWS_PLATFORM_CARDS_CLASS,
  REVIEWS_PLATFORM_LINKS_CLASS,
} from "@/lib/parts/recipes";
import type { Presence } from "@/lib/schema";
import dr from "@/lib/test-fixtures/dr-deigmatias/content.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import en from "@/messages/en.json";
import doctorExample from "../../content/examples/doctor.content.json";

await loadLazyComponents();

/**
 * DRK1112, the two «Όλες οι κριτικές στο …» links of the reviews strip, drawn as cards (`linkStyle: "card"`), and
 * DRK1113, the same links as ONE card with a title line and a pill button per platform (`linkStyle: "group"`): the
 * setting's rules, the markup, the accessible names, the unchanged targets and the contrast of the colours.
 * The look at 390, 768 and 1280 px and the switch in the editor are `scripts/e2e-steps/drk1112-shape.mjs`.
 */

const GOOGLE = "https://www.google.com/maps/place/example-clinic";
const DOCTORANYTIME = "https://www.doctoranytime.gr/giatros/example-papadopoulos";
const PRESENCE = { google: GOOGLE, doctoranytime: DOCTORANYTIME, googleMaps: null, xrysosOdigos: null, vrisko: null } as unknown as Presence;
type Props = ComponentProps<typeof ReviewsStrip>;

const strip = (over: Partial<Props> = {}): Props => ({
  locale: "el",
  rating: null,
  testimonials: [{ quote: "Εξαιρετική εξυπηρέτηση.", author: "Α. Β." }],
  presence: PRESENCE,
  reviewsRoutable: false,
  reviewSources: ["google", "doctoranytime"],
  allOn: "Όλες οι κριτικές στο {platform}",
  rhythm: "compact",
  ...over,
});

function render(props: Props): string {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ReviewsStrip, props)));
}

/** The platform links of a strip: each `<a>` with its attributes and its inner HTML. */
function platformLinks(html: string): Array<{ attributes: string; inner: string; text: string }> {
  return [...html.matchAll(/<a ([^>]*target="_blank"[^>]*)>(.*?)<\/a>/g)].map((match) => ({
    attributes: match[1],
    inner: match[2],
    text: match[2].replace(/<[^>]*>/g, ""),
  }));
}

const classOf = (attributes: string) => /class="([^"]*)"/.exec(attributes)?.[1] ?? "";

test("linkStyle: plain is the default, and a missing, empty or unknown value is plain; card and group are the only other keywords", () => {
  assert.deepEqual([...REVIEW_LINK_STYLES], ["plain", "card", "group"]);
  for (const value of [undefined, null, "", "Card", "Group", "pill", 3, {}]) assert.equal(resolveReviewLinkStyle(value), "plain", String(value));
  assert.equal(resolveReviewLinkStyle("plain"), "plain");
  assert.equal(resolveReviewLinkStyle("card"), "card");
  assert.equal(resolveReviewLinkStyle("group"), "group");
});

test("a missing linkStyle draws exactly the plain links (the strip every existing site has)", () => {
  const missing = render(strip());
  assert.equal(render(strip({ linkStyle: "plain" })), missing);
  assert.equal(render(strip({ linkStyle: resolveReviewLinkStyle("nonsense") })), missing);
  assert.ok(missing.includes(REVIEWS_PLATFORM_LINKS_CLASS) && !missing.includes(REVIEWS_PLATFORM_CARDS_CLASS));
  const links = platformLinks(missing);
  assert.equal(links.length, 2);
  for (const link of links) assert.equal(classOf(link.attributes), REVIEWS_LINK_CLASS);
});

test("card: one card per platform, in order, each with its icon, its words and the external-link mark, and the same targets as plain", () => {
  const plain = platformLinks(render(strip()));
  const cards = platformLinks(render(strip({ linkStyle: "card" })));
  assert.equal(cards.length, 2, "one card per platform");
  assert.deepEqual(
    cards.map((card) => /href="([^"]*)"/.exec(card.attributes)?.[1]),
    [GOOGLE, DOCTORANYTIME],
    "the targets, in the order of reviewSources",
  );
  assert.deepEqual(cards.map((card) => card.attributes.replace(/class="[^"]*"/, "")), plain.map((link) => link.attributes.replace(/class="[^"]*"/, "")), "target, rel and href are the plain link's");
  for (const card of cards) {
    assert.ok(card.attributes.includes('target="_blank"') && card.attributes.includes('rel="noopener noreferrer"'), "opens in a new tab as before");
    assert.equal(classOf(card.attributes), REVIEWS_LINK_CARD_CLASS);
    assert.equal(card.inner.match(/<svg/g)?.length, 2, "the platform's icon and the external-link mark");
    assert.ok(card.inner.includes("lucide-external-link"), "the external-link mark");
    assert.ok(card.inner.includes(REVIEWS_LINK_CARD_EXTERNAL_CLASS));
  }
  // the words are the plain link's words, then the hidden new-tab notice (UXF-37)
  assert.deepEqual(cards.map((card) => card.text), ["Όλες οι κριτικές στο Google (ανοίγει σε νέα καρτέλα)", "Όλες οι κριτικές στο DoctorAnytime (ανοίγει σε νέα καρτέλα)"]);
});

test("card: the accessible name of each link is its words, both icons are hidden from screen readers, and a link text without {platform} still names it", () => {
  const cards = platformLinks(render(strip({ linkStyle: "card" })));
  for (const card of cards) {
    assert.ok(!card.attributes.includes("aria-label"), "the visible words already name the platform");
    for (const svg of card.inner.match(/<svg[^>]*>/g) ?? []) assert.ok(svg.includes('aria-hidden="true"'), svg);
  }
  const unnamed = platformLinks(render(strip({ linkStyle: "card", allOn: "Όλες οι κριτικές" })));
  assert.deepEqual(
    unnamed.map((card) => /aria-label="([^"]*)"/.exec(card.attributes)?.[1]),
    ["Όλες οι κριτικές — Google (ανοίγει σε νέα καρτέλα)", "Όλες οι κριτικές — DoctorAnytime (ανοίγει σε νέα καρτέλα)"],
    "two cards with the same words are told apart, as the plain links are",
  );
});

test("card: a border, the card background, --radius-xl corners, bold --foreground text (not gold), 44 px tall, a focus outline", () => {
  const tokens = REVIEWS_LINK_CARD_CLASS.split(" ");
  for (const token of ["border", "border-border", "bg-card", "rounded-xl", "font-bold", "text-foreground", "min-h-11", "focus-visible:outline-2", "focus-visible:outline-offset-2"]) {
    assert.ok(tokens.includes(token), token);
  }
  assert.ok(!tokens.some((token) => /(^|:)text-gold/.test(token)), "the words are never gold: gold misses its contrast on a light site");
  assert.ok(!tokens.some((token) => token.startsWith("case-")), "sentence case, as written");
  assert.ok(!tokens.includes("w-full") && !tokens.includes("sm:w-auto"), "a card is never w-full: the row is as wide as the longest card");
});

test("card: the cards stack on a phone and sit side by side from sm", () => {
  const row = REVIEWS_PLATFORM_CARDS_CLASS.split(" ");
  assert.ok(row.includes("flex") && row.includes("flex-col"), "stacked below sm");
  for (const token of ["sm:flex-row", "sm:flex-wrap", "sm:justify-center", "mx-auto", "w-fit", "max-w-full", "items-stretch", "sm:w-auto"]) assert.ok(row.includes(token), token);
  assert.ok(render(strip({ linkStyle: "card" })).includes(`${REVIEWS_PLATFORM_CARDS_CLASS}"`));
});

test("card: the site's own /reviews link (no platform listed) keeps its plain look", () => {
  const html = render(strip({ linkStyle: "card", reviewSources: [], reviewsRoutable: true, cta: "Όλες οι κριτικές" }));
  assert.ok(html.includes(REVIEWS_LINK_CLASS) && !html.includes(REVIEWS_LINK_CARD_CLASS));
});

/** The palettes a card is drawn on: the engine's own, and dr-deigmatias's tokens, each in both colour schemes. */
const PALETTES = (["light", "dark"] as const).flatMap((mode) => [
  { name: `engine ${mode}`, palette: resolvePalette(BASE_CSS_TEXT, {}, mode) },
  { name: `dr-deigmatias ${mode}`, palette: resolvePalette(BASE_CSS_TEXT, dr.theme.tokens as Record<string, { light: string; dark: string }>, mode) },
]);

test("card contrast: the bold --foreground text reaches 4.5:1 on the card, on the page and on the hover background, in both schemes", () => {
  for (const { name, palette } of PALETTES) {
    const foreground = palette.get("foreground");
    assert.ok(foreground, name);
    for (const behind of ["card", "background", "accent", "surface"]) {
      const background = palette.get(behind);
      assert.ok(background && !background.startsWith("color-mix"), `${name}: ${behind} is a plain colour`);
      assert.ok(contrastRatio(foreground, background) >= NORMAL_TEXT_MINIMUM, `${name}: foreground on ${behind} = ${contrastRatio(foreground, background).toFixed(2)}`);
    }
  }
});

test("card contrast: the external-link mark (foreground at 70%) keeps 3:1 against the card", () => {
  const markOpacity = Number(/text-foreground\/(\d+)/.exec(REVIEWS_LINK_CARD_EXTERNAL_CLASS)?.[1]);
  assert.ok(markOpacity >= 60, "a mark at 70%");
  for (const { name, palette } of PALETTES) {
    const foreground = palette.get("foreground") ?? "";
    const card = palette.get("card") ?? "";
    const mark = compositeOver(foreground, markOpacity, card);
    assert.ok(contrastRatio(mark, card) >= 3, `${name}: the mark on the card = ${contrastRatio(mark, card).toFixed(2)}`);
  }
});

test("the setting is a «Μορφή συνδέσμων πλατφορμών» choice of the reviews strip: plain by default, group for a new strip", () => {
  const spec = MEDIA_SPECS["reviews-strip"];
  const field = spec.fields.find((candidate) => candidate.name === "linkStyle");
  assert.ok(field && field.kind === "choice", "a choice field");
  assert.deepEqual(field.options.map((option) => option.value), [...REVIEW_LINK_STYLES]);
  assert.equal(field.default, "plain", "what a missing value means");
  assert.equal(spec.defaults.linkStyle, "group", "a strip the editor adds draws one card with buttons");
  assert.deepEqual(spec.defaults.linksTitle, { el: "Όλες οι κριτικές", en: "All reviews" });
  assert.deepEqual(
    field.options.map((option) => option.label),
    ["Απλός σύνδεσμος", "Κάρτα", "Μία κάρτα με κουμπιά"],
  );
  const title = spec.fields.find((candidate) => candidate.name === "linksTitle");
  assert.ok(title && title.kind === "text" && title.localized, "a localized text field");
  assert.equal(title.label, "Τίτλος κάρτας κριτικών");
  assert.ok(title.description?.includes("Μία κάρτα με κουμπιά"), "the description says it is shown only with that look");
  const names = spec.fields.map((candidate) => candidate.name);
  assert.equal(names.indexOf("linksTitle"), names.indexOf("allOn") + 1, "the title field sits next to the platform text");
});

test("a new site starts from the doctor example, whose strip draws one card with buttons and the title «Όλες οι κριτικές»; dr-deigmatias's fixture keeps the plain links until his draft chooses", () => {
  const pages = doctorExample.pages as Array<{ sections: Array<{ type: string; props: { linkStyle?: string; linksTitle?: { el: string; en: string } } }> }>;
  const example = pages.flatMap((page) => page.sections).find((section) => section.type === "reviews-strip");
  assert.equal(example?.props.linkStyle, "group");
  assert.deepEqual(example?.props.linksTitle, { el: "Όλες οι κριτικές", en: "All reviews" });
  const fixture = readFileSync(new URL("./test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8");
  assert.ok(!fixture.includes("linkStyle"), "no stored value: the strip he has today");
});

// --- linkStyle: group (DRK1113) -------------------------------------------------------------------------------------

const groupStrip = (over: Partial<Props> = {}) => strip({ linkStyle: "group", linksTitle: "Όλες οι κριτικές", ...over });

/** The group card of a strip: its element's attributes and inner HTML. */
function groupCardOf(html: string): { attributes: string; inner: string } {
  const match = new RegExp(`<div ([^>]*class="${REVIEWS_GROUP_CARD_CLASS}"[^>]*)>(.*?)</div></div>(?:</div>)?`).exec(html);
  assert.ok(match, "the group card is drawn");
  return { attributes: match[1], inner: match[2] };
}

test("group: ONE card holds the title line and one pill button per listed platform, in order, with the same targets as plain", () => {
  const html = render(groupStrip());
  assert.equal(html.split(REVIEWS_GROUP_CARD_CLASS).length - 1, 1, "one card, not one per platform");
  assert.ok(!html.includes(REVIEWS_LINK_CARD_CLASS) && !html.includes(REVIEWS_PLATFORM_CARDS_CLASS) && !html.includes(REVIEWS_PLATFORM_LINKS_CLASS));
  const card = groupCardOf(html);
  const buttons = platformLinks(html);
  assert.equal(buttons.length, 2);
  assert.ok(buttons.every((button) => card.inner.includes(button.attributes)), "both buttons are inside the card");
  assert.deepEqual(
    buttons.map((button) => /href="([^"]*)"/.exec(button.attributes)?.[1]),
    [GOOGLE, DOCTORANYTIME],
    "the targets, in the order of reviewSources",
  );
  const plain = platformLinks(render(strip()));
  assert.deepEqual(buttons.map((button) => button.attributes.replace(/class="[^"]*"/, "").replace(/aria-label="[^"]*"/, "").replace(/\s+/g, " ").trim()), plain.map((link) => link.attributes.replace(/class="[^"]*"/, "").replace(/\s+/g, " ").trim()), "target, rel and href are the plain link's");
  for (const button of buttons) {
    assert.ok(button.attributes.includes('target="_blank"') && button.attributes.includes('rel="noopener noreferrer"'), "opens in a new tab as before");
    assert.equal(classOf(button.attributes), REVIEWS_GROUP_BUTTON_CLASS);
    assert.equal(button.inner.match(/<svg/g)?.length, 2, "the platform's icon and the external-link mark");
    assert.ok(button.inner.includes("lucide-external-link"));
    assert.ok(button.inner.includes(REVIEWS_LINK_CARD_EXTERNAL_CLASS));
  }
  assert.ok(html.includes(`class="${REVIEWS_GROUP_BUTTONS_CLASS}"`), "the buttons sit in one row");
  assert.deepEqual(buttons.map((button) => button.text), ["Google", "DoctorAnytime"], "the visible text is the platform's name");
});

test("group: the title line is the localized linksTitle in a styled paragraph (no heading), above the buttons; empty or blank = no title line", () => {
  const html = render(groupStrip());
  // The class holds regex characters (`[overflow-wrap:anywhere]`): escaped, so the pin reads it as plain text.
  const escapedTitleClass = REVIEWS_GROUP_TITLE_CLASS.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const title = new RegExp(`<p class="${escapedTitleClass}">Όλες οι κριτικές</p>`).exec(html);
  assert.ok(title, "the title line");
  assert.ok(title.index < html.indexOf(REVIEWS_GROUP_BUTTONS_CLASS), "above the buttons");
  assert.ok(!/<h[1-6][^>]*>Όλες οι κριτικές<\/h[1-6]>/.test(html), "a paragraph, so the section's heading outline is unchanged");
  for (const linksTitle of [undefined, "", "   "]) {
    const untitled = render(groupStrip({ linksTitle }));
    assert.ok(!untitled.includes(REVIEWS_GROUP_TITLE_CLASS), JSON.stringify(linksTitle));
    assert.equal(platformLinks(untitled).length, 2, "the buttons stay");
  }
  assert.ok(!render(strip({ linkStyle: "card", linksTitle: "Όλες οι κριτικές" })).includes("Όλες οι κριτικές</p>"), "the other looks never print the title");
  assert.ok(!render(strip({ linksTitle: "Όλες οι κριτικές" })).includes(REVIEWS_GROUP_TITLE_CLASS));
});

test("group: the accessible name of each button is the full link text, both icons are hidden from screen readers", () => {
  const buttons = platformLinks(render(groupStrip()));
  assert.deepEqual(
    buttons.map((button) => /aria-label="([^"]*)"/.exec(button.attributes)?.[1]),
    ["Όλες οι κριτικές στο Google (ανοίγει σε νέα καρτέλα)", "Όλες οι κριτικές στο DoctorAnytime (ανοίγει σε νέα καρτέλα)"],
    "the visible name is inside the accessible name",
  );
  for (const button of buttons) {
    for (const svg of button.inner.match(/<svg[^>]*>/g) ?? []) assert.ok(svg.includes('aria-hidden="true"'), svg);
  }
  const unnamed = platformLinks(render(groupStrip({ allOn: "Όλες οι κριτικές" })));
  assert.deepEqual(
    unnamed.map((button) => /aria-label="([^"]*)"/.exec(button.attributes)?.[1]),
    ["Όλες οι κριτικές — Google (ανοίγει σε νέα καρτέλα)", "Όλες οι κριτικές — DoctorAnytime (ανοίγει σε νέα καρτέλα)"],
    "a text without {platform} still tells the buttons apart",
  );
  const noText = platformLinks(render(groupStrip({ allOn: undefined })));
  assert.ok(noText.every((button) => !button.attributes.includes("aria-label")), "no link text: the visible name is the name");
});

test("group: only the listed platforms that have an address get a button; none listed keeps the plain /reviews link", () => {
  const onlyGoogle = platformLinks(render(groupStrip({ presence: { ...PRESENCE, doctoranytime: null } as Presence })));
  assert.deepEqual(onlyGoogle.map((button) => button.text), ["Google"]);
  const none = render(groupStrip({ presence: { ...PRESENCE, google: null, doctoranytime: null } as Presence }));
  assert.ok(!none.includes(REVIEWS_GROUP_CARD_CLASS), "no platform, no card");
  const own = render(groupStrip({ reviewSources: [], reviewsRoutable: true, cta: "Όλες οι κριτικές" }));
  assert.ok(own.includes(REVIEWS_LINK_CLASS) && !own.includes(REVIEWS_GROUP_CARD_CLASS), "the site's own link keeps its plain look");
});

test("group: the card is the link card's look (m-card, --radius-xl, border, card background), centred and padded", () => {
  const tokens = REVIEWS_GROUP_CARD_CLASS.split(" ");
  for (const token of ["m-card", "rounded-xl", "border", "border-border", "bg-card", "text-center", "mx-auto", "items-center", "w-fit", "max-w-full"]) assert.ok(tokens.includes(token), token);
  assert.ok(tokens.some((token) => /^px-\d/.test(token)) && tokens.some((token) => /^py-\d/.test(token)), "padded");
  assert.ok(!tokens.includes("group"), "no group class: it would drop the lift's shadow");
});

test("group: a button is a pill, 44 px tall, bold --foreground (not gold) with a border, a hover look, the site's button hook and a focus outline", () => {
  const tokens = REVIEWS_GROUP_BUTTON_CLASS.split(" ");
  for (const token of ["m-button", "rounded-full", "border", "border-border", "min-h-11", "font-bold", "text-foreground", "hover:border-gold/60", "hover:bg-accent", "focus-visible:outline-2", "focus-visible:outline-offset-2", "focus-visible:outline-gold"]) {
    assert.ok(tokens.includes(token), token);
  }
  assert.ok(!tokens.some((token) => /(^|:)text-gold/.test(token)), "the name is never gold: gold misses its contrast on a light site");
  assert.ok(!tokens.some((token) => token.startsWith("case-")), "sentence case, as written");
  const row = REVIEWS_GROUP_BUTTONS_CLASS.split(" ");
  // Stacked on a phone with one equal width (the widest button's), side by side and wrapping from sm.
  for (const token of ["flex", "w-fit", "max-w-full", "flex-col", "items-stretch", "sm:w-auto", "sm:flex-row", "sm:flex-wrap", "sm:items-center", "sm:justify-center"]) assert.ok(row.includes(token), `the row: ${token}`);
  assert.ok(!row.includes("items-center"), "stacked pills share one width, never each its own");
  assert.ok(tokens.includes("max-w-full"), "a long name never pushes the page sideways");
  assert.ok(!REVIEWS_GROUP_TITLE_CLASS.split(" ").some((token) => /text-gold/.test(token)), "the title is never gold");
});

test("group contrast: the bold --foreground name reaches 4.5:1 on the button's background, the hover background and the card, in both schemes", () => {
  for (const { name, palette } of PALETTES) {
    const foreground = palette.get("foreground");
    assert.ok(foreground, name);
    for (const behind of ["card", "background", "accent"]) {
      const background = palette.get(behind);
      assert.ok(background && !background.startsWith("color-mix"), `${name}: ${behind} is a plain colour`);
      assert.ok(contrastRatio(foreground, background) >= NORMAL_TEXT_MINIMUM, `${name}: foreground on ${behind} = ${contrastRatio(foreground, background).toFixed(2)}`);
    }
  }
});

// ---- UXF-37: a review's source link, its stars and the notice that it opens a new tab

const REVIEW_PAGE = "https://g.page/r/example-clinic";
const featured = (author: string, stars = 5, sourceUrl = REVIEW_PAGE, originalDate = "18/07/2026") => ({ author, stars, text: "Εξαιρετικός ιατρός", originalDate, source: "Google", sourceUrl });
// Each review has its own page: UXF2-B6-D (B6-22) names a link by its reviewer only when no other review shares its address.
const reviewStrip = () =>
  render(strip({ rating: { average: 4.6, count: 9, asOf: "2026-07-25", featuredReviews: [featured("Α. Β.", 5, `${REVIEW_PAGE}-1`), featured("Γ. Δ.", 4, `${REVIEW_PAGE}-2`)] }, limit: 2 }));

test("a review's source link: the dot is outside the link, the link is named by the platform and the reviewer, and it says it opens a new tab", () => {
  const html = reviewStrip();
  const links = [...html.matchAll(/<a ([^>]*href="https:\/\/g\.page[^>]*)>(.*?)<\/a>/g)];
  assert.equal(links.length, 2, "one source link per review");
  for (const [, , inner] of links) {
    assert.ok(!inner.includes("·"), `the dot is not inside the link: ${inner}`);
    assert.equal(inner.replace(/<[^>]*>/g, "").trim(), "Google");
  }
  assert.ok(/·\s*(<!-- -->)?\s*<a [^>]*href="https:\/\/g\.page/.test(html), "the dot sits right before the link");
  const names = links.map(([, attributes]) => /aria-label="([^"]*)"/.exec(attributes)?.[1]);
  assert.deepEqual(names, ["Google, κριτική από Α. Β. (ανοίγει σε νέα καρτέλα)", "Google, κριτική από Γ. Δ. (ανοίγει σε νέα καρτέλα)"], "the links no longer repeat identically");
});

test("a review's stars are an image named «5 στα 5», and the average's stars «4,6 στα 5»", () => {
  const html = reviewStrip();
  assert.ok(html.includes('role="img" aria-label="5 στα 5"'), "the first review");
  assert.ok(html.includes('role="img" aria-label="4 στα 5"'), "the second review");
  assert.match(html, /role="img" aria-label="4,6 στα 5, [0-9]+ κριτικ(ή|ές)"/, "the average, with the count of reviews (RS-UI-C05)");
});

test("a review's own half-star score uses the page language's decimal separator: «4,5 στα 5» in Greek (UXF-37 review L4)", () => {
  const html = render(strip({ rating: { average: 4.6, count: 9, asOf: "2026-07-25", featuredReviews: [featured("Ε. Ζ.", 4.5)] }, limit: 1 }));
  assert.ok(html.includes('role="img" aria-label="4,5 στα 5"'), html);
  assert.ok(!html.includes('aria-label="4.5 στα 5"'), "no English decimal point in the Greek label");
});

test("the platform links of the strip carry the new-tab notice", () => {
  for (const link of platformLinks(render(strip()))) assert.ok(link.text.endsWith("(ανοίγει σε νέα καρτέλα)"), link.text);
});

// ---- UXF2-B6-D (B6-11, B6-22): a review's date in words, and a link named by what it opens

const renderIn = (locale: "el" | "en", props: Props): string => {
  const intl = { locale, messages: locale === "en" ? en : el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ReviewsStrip, props)));
};
const dateStrip = (locale: "el" | "en", originalDate: string): string =>
  renderIn(locale, strip({ locale, rating: { average: 4.6, count: 9, asOf: "2026-07-25", featuredReviews: [featured("Α. Β.", 5, REVIEW_PAGE, originalDate)] }, limit: 1 }));

test("B6-11: a review's date dd/mm/yyyy and mm/yyyy is written with a month name in the page's language, inside a <time> element", () => {
  assert.match(dateStrip("el", "12/08/2026"), /<time dateTime="2026-08-12">12 Αυγ 2026<\/time>/);
  assert.match(dateStrip("en", "12/08/2026"), /<time dateTime="2026-08-12">12 Aug 2026<\/time>/);
  assert.match(dateStrip("el", "07/2026"), /<time dateTime="2026-07">Ιουλ 2026<\/time>/);
  assert.match(dateStrip("en", "07/2026"), /<time dateTime="2026-07">Jul 2026<\/time>/);
});

test("B6-11: a date that is neither shape is printed as stored, with no <time> element and no invented machine date", () => {
  for (const raw of ["Πέρυσι", "2026", "31/02/2026", "13/2026", "18/07/26"]) {
    const html = dateStrip("el", raw);
    assert.ok(html.includes(raw), raw);
    assert.ok(!html.includes("<time"), raw);
  }
});

test("B6-22: two reviews that share one profile address name their links by the platform's page, not by a reviewer they do not lead to", () => {
  const html = renderIn("el", strip({ rating: { average: 4.6, count: 9, asOf: "2026-07-25", featuredReviews: [featured("Α. Β."), featured("Γ. Δ.", 4)] }, limit: 2 }));
  const links = [...html.matchAll(/<a ([^>]*href="https:\/\/g\.page[^>]*)>/g)];
  assert.equal(links.length, 2);
  const names = links.map(([, attributes]) => /aria-label="([^"]*)"/.exec(attributes)?.[1]);
  assert.deepEqual(names, ["Google: όλες οι κριτικές (ανοίγει σε νέα καρτέλα)", "Google: όλες οι κριτικές (ανοίγει σε νέα καρτέλα)"]);
  const english = renderIn("en", strip({ locale: "en", rating: { average: 4.6, count: 9, asOf: "2026-07-25", featuredReviews: [featured("Α. Β."), featured("Γ. Δ.", 4)] }, limit: 2 }));
  assert.ok(english.includes('aria-label="Google: all reviews (opens in a new tab)"'), "the English strip says it too");
});

