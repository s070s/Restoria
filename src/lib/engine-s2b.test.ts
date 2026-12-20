import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { NextIntlClientProvider, type AbstractIntlMessages } from "next-intl";
import { Children, createElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import doctorExample from "../../content/examples/doctor.content.json";
import { Footer } from "@/components/layout/footer";
import { SiteShell } from "@/components/layout/site-shell";
import { CookieSettings } from "@/components/shared/cookie-settings";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { CLIENT_NAMESPACES, clientMessages } from "@/lib/message-namespaces";
import { dumpSitePage, fingerprint } from "@/lib/test-fixtures/site-dump";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * RS-AUDIT-COMPONENTS second audit, batch s2-engine-b (ENGINE2-03): the control that withdraws the analytics
 * decision. dr-deigmatias has no analytics, so he must carry nothing of it: no element, no text in the browser's
 * catalogue.
 */

type Readers = ReturnType<typeof createReaders>;

function readersFrom(raw: unknown): Readers {
  return createReaders(parseContent(raw), { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {} });
}

function findElement(node: ReactNode, type: unknown): ReactElement<Record<string, unknown>> | null {
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode }>;
    if (element.type === type) return element;
    const inner = element.props && typeof element.props === "object" ? findElement(element.props.children, type) : null;
    if (inner) return inner;
  }
  return null;
}

const messagesOf = (locale: "el" | "en") => (locale === "el" ? el : en) as unknown as AbstractIntlMessages;

/** The dotted key paths of the namespaces the browser receives, sorted: what a message added to them would change. */
function clientKeyPaths(messages: AbstractIntlMessages): string[] {
  const paths: string[] = [];
  const walk = (node: unknown, prefix: string) => {
    for (const [key, value] of Object.entries(node as Record<string, unknown>)) {
      if (value && typeof value === "object") walk(value, `${prefix}${key}.`);
      else paths.push(`${prefix}${key}`);
    }
  };
  walk(clientMessages(messages), "");
  return paths.sort();
}

/** The sorted key paths (88) of the browser catalogue at dfbea5c7 plus the newsletter's three UXF-09 texts (footer.newsletterTurnstileSlow, newsletterSending, newsletterEmailInvalid) and the two no-JavaScript lines (forms.noScript, footer.newsletterNoScript) and UXF-36's two names (common.closeAnnouncement, cookieBanner.label) and UXF-37's two texts (common.today, common.opensInNewTab, consent.mapOpen), as a hash: no other visitor text may be added to it. */
const CLIENT_KEYS_AT_BASE = { count: 95, sha256: "dc9ccec7d809b8920b621201b9f68525d7b6dc8f4be4f5c5f5a40c99c9123c51" };
// UXF2-B6-D: the count and hash above also hold common.needsViber (B6-27; the Viber link's hidden text) and footer.newsletterLabel in place of footer.newsletterPlaceholder (B6-18).
// Owner 2026-11-22: common.directions left with the contact card's directions button (count 92 -> 91).
// Owner 2026-12-02 (AUD-15-c-001): the booking calendar's click-to-load card adds consent.bookingLabel, bookingDescription, bookingButton (count 91 -> 94).
// RS-AUD-02-x-g: the footer's no-name copyright line adds footer.rightsNoName (count 94 -> 95).

test("ENGINE2-03: the browser catalogue (clientMessages) keeps exactly the keys it had at dfbea5c7, in both languages", () => {
  for (const locale of ["el", "en"] as const) {
    const paths = clientKeyPaths(messagesOf(locale));
    assert.equal(paths.length, CLIENT_KEYS_AT_BASE.count, `${locale}: no key added`);
    assert.equal(createHash("sha256").update(paths.join("\n")).digest("hex"), CLIENT_KEYS_AT_BASE.sha256, `${locale}: the same keys`);
  }
  assert.ok(!(CLIENT_NAMESPACES as readonly string[]).includes("cookieSettings"), "the new text is read on the server");
  for (const locale of ["el", "en"] as const) {
    assert.ok(!("cookieSettings" in clientMessages(messagesOf(locale))));
  }
});

const DR_DEIGMATIAS = JSON.parse(readFileSync(new URL("./test-fixtures/dr-deigmatias/content.json", import.meta.url), "utf8")) as unknown;

/** The footer's props as `SiteShell` hands them over (the footer is the shell's direct child, so no walk is needed). */
function footerPropsOf(readers: Readers, analytics: boolean): Record<string, unknown> {
  const footer = findElement(SiteShell({ readers, locale: "el", analytics, children: null }), Footer);
  assert.ok(footer, "SiteShell draws the footer");
  return footer.props;
}

test("ENGINE2-03: the footer gets the withdraw control only while analytics is live; dr-deigmatias (no analytics) gets no prop at all", () => {
  const drDeigmatias = readersFrom(DR_DEIGMATIAS);
  for (const analytics of [true, false]) {
    assert.ok(!("cookieSettings" in footerPropsOf(drDeigmatias, analytics)), `his site, analytics=${analytics}: no prop, not even an undefined one`);
  }

  const raw = structuredClone(doctorExample) as unknown as { integrations: { analytics: unknown } };
  raw.integrations.analytics = { enabled: true, beaconToken: "token" };
  const live = readersFrom(raw);
  const handed = footerPropsOf(live, true).cookieSettings as ReactElement;
  assert.equal(handed.type, CookieSettings, "live analytics: the control");
  assert.ok(!("cookieSettings" in footerPropsOf(live, false)), "the shell's analytics switch off: none");
  assert.equal(findElement(SiteShell({ readers: live, locale: "el", analytics: true, children: null }), CookieSettings), null, "no longer a trailing element of the shell");
});

test("ENGINE2-03: the control sits inside the footer, in the legal row, above the phone's fixed bars; a site without analytics draws none", async () => {
  const raw = structuredClone(doctorExample) as unknown as { integrations: { analytics: unknown } };
  raw.integrations.analytics = { enabled: true, beaconToken: "token" };
  for (const locale of ["el", "en"] as const) {
    const label = locale === "el" ? "Ρυθμίσεις Cookies" : "Cookie Settings";
    const { html } = await dumpSitePage(raw, "home", locale, true);
    const button = html.indexOf(`>${label}</button>`);
    assert.ok(button > 0, `${locale}: drawn`);
    assert.ok(button < html.indexOf("</footer>"), `${locale}: inside the footer element, not after it`);
    assert.ok(button > html.lastIndexOf("©"), `${locale}: in the bottom row, after the copyright`);
    assert.equal(html.split(`>${label}</button>`).length, 2, `${locale}: once`);
    assert.ok(!(await dumpSitePage(raw, "home", locale, false)).html.includes(`>${label}</button>`), `${locale}: none without the shell's analytics`);
  }
});

/**
 * The fingerprints (SHA-256) of dr-deigmatias's home and services pages drawn at dfbea5c7, before this batch: the
 * whole page as static markup and the server's children (`dumpSitePage`: the shell's element tree with the footer and the
 * sections opened one level, so an extra Fragment, a `null` child or a split text node changes it). Taken by running
 * `src/lib/test-fixtures/site-dump.ts` unchanged in a throwaway checkout of dfbea5c7. Both values of the shell's analytics
 * switch gave the same page there: his site has no analytics, so the control is not drawn.
 *
 * DRK1112: the two home HTML values are the ones of the page with the hook classes `m-card` / `m-button` added to its
 * cards and buttons (`parts/recipes.ts`); with exactly those two class names taken out again the page has the
 * dfbea5c7 values (113081039477… el, 049016ca23656… en) and every other value here is untouched.
 *
 * RS-HEADER-POLISH + RS-HERO-SPLIT-BG: the four HTML values are the pages with the new header (labels never wrap, spread
 * menu with spacers, fit shapes) and the split hero's phone order. Checked by dumping the pages on main 49031aa6 and on
 * this branch: with the `<header>` and the hero section taken out, all four pages are byte-identical; the trees are untouched.
 * RS-COMPACT-WIDTHS: all eight values are the pages with ` w-fit max-w-full` added to the footer's phone and e-mail links
 * (`FOOTER_CONTACT_LINK_CLASS`); with exactly those two class names taken out again the HTML and the children have the previous values.
 * RS-COMPACT-WIDTHS (buttons): the two home HTML values are the pages with the hero's phone-only button row `HERO_CENTERED_BUTTONS_PHONE_ONLY_CLASS`
 * changed (`mx-auto w-fit max-w-full items-stretch`, was `items-center`); with exactly that class string put back, all four HTML values and the children
 * are the ones before; the services pages are untouched.
 * RS-AUDIT-CONTRAST: the two home HTML values are the pages with `font-normal` added to the review rating (`REVIEWS_AVERAGE_CLASS`), the reviewer's
 * initials and name (`QUOTE_REVIEWER_CLASS`) and a plain testimonial's author (`QUOTE_TESTIMONIAL_AUTHOR_CLASS`); with exactly those three class names taken out
 * again all four HTML values are the ones before (the caption block and the date line are untouched).
 * RS-FOCUS-BLOCKS: all four HTML values are the pages with the solid menu (the header's classes `border-b border-border bg-background`, was
 * `bg-transparent` on the home pages and `border-b border-border bg-background/90 backdrop-blur-md` on the services pages); dumped on main
 * 9362f9f7 and on the fade, the pages differ in that one class attribute only, and the children are untouched.
 * RS-HEADER-NAME-FLASH: all four HTML values are the pages with the centred header's row and name marked (` data-header-row=""` on the row,
 * ` data-header-name=""` on the name span, for the pre-paint fit script); with exactly those two attributes taken out again all four HTML
 * values are the ones before, and the children are untouched (`nameBesideLogo` is handed to the navbar only when a site sets it).
 * UXF-09: all four HTML values are the pages with `method="post" noValidate=""` on the footer's newsletter `<form>` (the field answers in the site's words, not
 * in the browser's own bubble); the children are untouched.
 * UXF-09 re-review R2: all four HTML values are the pages with ` disabled=""` on the newsletter's send button and the newsletter's
 * `<noscript><p class="text-sm">…</p></noscript>` line («Η εγγραφή χρειάζεται JavaScript.» / «Signing up needs JavaScript.») above its form; with exactly those two
 * taken out again all four HTML values are the ones before, and the children are untouched.
 * UXF-36: all four HTML values are the pages with the public buttons' solid gold focus outline (`BUTTON_BASE`: `focus-visible:outline-2 focus-visible:outline-offset-2
 * focus-visible:outline-gold`, was `outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50`), the language switch's name (`aria-label`) and
 * 44 px hit-area overlay classes (`relative`, `after:absolute after:-inset-1.5 after:content-['']`, on the link only: the review's L3 took them off the
 * current language's text; the contents links went back to their 24 px rows, review Med1), and the services accordion's «Μάθετε περισσότερα» / «Learn more»
 * (was «Περισσότερα» / «More»); the children are untouched (all four tree hashes are the ones before).
 * UXF-37: all four HTML values are the pages with the new-tab notice in the names of the footer's external social links («… (ανοίγει σε νέα καρτέλα)», `common.opensInNewTab`),
 * the hidden notice after the DoctorAnytime booking buttons, the reviews' stars as images with a name («5 στα 5») and their source links named by the reviewer (the dot outside the link),
 * the map's address and «Άνοιγμα στους Χάρτες Google» row, and the gallery buttons' place («…, φωτογραφία 2 από 9»); the children are untouched (all four tree hashes are the ones before).
 * UXF-37 review: all four HTML values also carry the hidden notice after the header's DoctorAnytime booking button and after the services page's booking button (M1, M2); the children are untouched. The map's address stays behind the frame (M4).
 * UXF2-B6-A (B6-06): all four HTML values carry `target="_blank" rel="noopener noreferrer"` and the hidden new-tab notice on the footer newsletter's Privacy Policy link (drk-visible: the link opens a new tab);
 * the four tree values are untouched.
 * UXF-33: all four HTML values and all four tree values carry the footer's seat line (`legalIdentity.registeredAddress`; the office-address fallback was removed by the Owner on 2026-11-22, see below; the
 * children hold `legalIdentity` as `{registeredAddress}` instead of null); with `legalIdentity` set back to null the props and HTML are the values before
 * (checked by running this test with `site-shell.tsx` handing the footer `null`).
 * UXF2-B6-C: all four HTML values and all four tree values are the pages with (B6-08) the footer's two links to the other language (the legal row and the no-JavaScript list; the
 * tree holds the footer's new `locales` prop), (B6-24) the header switch's name as hidden text after the visible «EN» / «ΕΛ» (was an `aria-label`), (B6-23) `;color-scheme:light`
 * at the end of the theme's `:root:root` block, and (B6-07) the cookie banner's slot before the page, which moves the page's React ids (`useId`: the services accordion's `name`
 * `_R_k_` → `_R_l_`); checked by dumping the pages on f042ed29 and on this branch: with the two footer links taken out, the switch's name put back as an `aria-label`
 * and `;color-scheme:light` taken out, the two home pages are byte-identical and the two services pages differ in that one id only.
 * UXF2-B6-D: all four HTML values and all four tree values are the pages with (B6-18) the footer newsletter's visible «Το email σας» / "Your email" label (no placeholder or aria-label on the field; a second React id), (B6-16) the footer address and phone rows' hide rules, (B6-11) the reviews' dates in words inside <time> and (B6-22) the shared-profile link names; the services pages differ by the label and its id only.
 * UXF2-B6-D review: and (R7) the footer's four `body:has(...)` rules ignore a marker inside a <dialog> (`:not(dialog_*)`), (R4) the footer Viber circle's name and tooltip end in
 * «(χρειάζεται την εφαρμογή Viber)» / "(needs the Viber app)"; dumped against 07cdfa95 on all eight pages in both languages (fixture and live content): every page but home and contact differs
 * by exactly those footer lines and the newsletter label, home adds the dates and link names, contact the card headings, markers and the Viber button.
 * UXF2-B6-C review: the language link is one link, after the legal links inside one group `<div>` (the last row keeps its two items, so the legal links stay at its end on a
 * wide screen), and no copy in the no-JavaScript list; dumped against f042ed29 again on all nine pages in both languages, the HTML differs only by that group and link, the
 * switch's name, `;color-scheme:light` and the React ids above.
 * UXF-42: the two en values (HTML and tree) are the pages with this repository fixture's English «practice» texts written "office" (the fixture only; dr-deigmatias's
 * own content has none); with the fixture before that change, this engine draws the four en values before (checked by dumping both pages, both analytics settings).
 * Owner 2026-11-22: the footer no longer prints the office address as the legal seat (UXF-33's fallback removed; the fixture has no legal
 * block), so every value with the footer drops that one line.
 * RS-UI-C05, C06, C12 (behavior fixes for every site): the four HTML values are the pages with the review count in the average stars' name, `inputMode="email" spellCheck="false"`
 * on the footer newsletter's e-mail field, the empty `page-contact` span before the contact section and the second skip link to it; the four tree values carry the header's
 * `contactSkip` prop and the span's Fragment. With exactly those taken out again all eight values are the ones before (checked by hashing the dumps with them taken out).
 * Re-recorded RS-AUD-03-x-t: only class strings (min-w-0 / wrap) changed; layout gate 0 box differences on dr-deigmatias.
 * Re-recorded RS-AUD-03-x-yc: the four HTML values and the four children values; ` [overflow-wrap:anywhere]` on the footer phone and e-mail links
 * (`FOOTER_CONTACT_LINK_CLASS`) and `max-w-full [overflow-wrap:anywhere]` on the copyright `<p>` (HTML only); with exactly those taken out again all eight values are the ones before.
 * Re-recorded RS-AUD-10-x-e (AUD-10-a-006): the four HTML values only; the footer newsletter's `<noscript>` line now says «Η εγγραφή δεν λειτουργεί όταν το πρόγραμμα περιήγησης έχει απενεργοποιημένα τα σενάρια (JavaScript).» / "Signing up does not work while your browser has scripts (JavaScript) turned off."; the four children values are unchanged.
 * Re-recorded RS-AUD-10-x-y: the four HTML values only; with RS-AUD-10-x-a (`max-w-full` off the menu button, AUD-10-d-002) and RS-AUD-10-x-b (`min-h-11 min-w-11`
 * on the brand link and `justify-center` on the centred one, AUD-10-a-004) taken out again, all four values are x-e's (checked by running this test with exactly those
 * taken out); the four children values are untouched.
 * Re-recorded RS-AUD-23 (x-f, AUD-23-v-002, AUD-23-f-007, AUD-23-d-010): three HTML values only. el/home: the eight review quotes are in «…» (were “…”) and the map
 * frame is named «Χάρτες Google» (was «Χάρτης Google»); en/home and en/services: the submenu button is named "More pages: Services" (was "More Services pages");
 * el/services is unchanged, and the four children values are untouched (pages dumped at 99f10656 and after the fix round and compared line by line).
 */
const DR_DEIGMATIAS_AT_BASE: Record<string, { html: string; tree: string }> = {
  "el/home": { html: "f187ec9a1b571adefdce493ee478bfb86fdd4b5d25b5cd93a8b38a872f07adcb", tree: "b5e773ac990e2be7077a3690e819ed4c38d93fa2dc21f927c979aa5e53273414" },
  "el/services": { html: "2709b3acbeae94a53e043b0b1de93240c7d515d2e11a8223863fe1948253f08c", tree: "6a5236d1b9db971df961aff5366cbde68fb7cfcce7ba70b87539846ec16b1ddf" },
  "en/home": { html: "7146f224d71dfe6ceb9608e723a4a0d892c7386bfa8f2f2d9cee8a0f826a7f69", tree: "ac73e174b9dcfb5239282346df77cfa2a3da354aacbbaac23fe77908301bc50e" },
  "en/services": { html: "1c70a430ecd7d58e31b218f85dae03663c4ceea8fd8df36d053de91c944e3da9", tree: "899ffc9a84828a142bad32db36aa0c65a00156a10b02dcb79ea820a031d0c10b" },
};

test("ENGINE2-03..07: dr-deigmatias's home and services pages, with the chrome, are byte-identical to dfbea5c7 in HTML and in the server's children", async (t) => {
  // The footer prints the publish month («last updated»): the baselines were recorded in November 2026, so the clock is pinned there.
  t.mock.timers.enable({ apis: ["Date"], now: Date.UTC(2026, 10, 15, 12) });
  for (const [key, base] of Object.entries(DR_DEIGMATIAS_AT_BASE)) {
    const [locale, slug] = key.split("/") as ["el" | "en", string];
    for (const analytics of [true, false]) {
      const dump = await dumpSitePage(DR_DEIGMATIAS, slug, locale, analytics);
      assert.equal(fingerprint(dump.html), base.html, `${key} analytics=${analytics}: the HTML`);
      assert.equal(fingerprint(dump.tree), base.tree, `${key} analytics=${analytics}: the children`);
    }
  }
});

test("ENGINE2-03: the control reads its text from the server messages and has an English one", () => {
  const draw = (locale: "el" | "en") =>
    renderToStaticMarkup(
      createElement(
        NextIntlClientProvider,
        { locale, messages: messagesOf(locale), timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>,
        createElement(CookieSettings),
      ),
    );
  assert.match(draw("el"), /<button type="button"[^>]*>Ρυθμίσεις Cookies<\/button>/);
  assert.match(draw("en"), /<button type="button"[^>]*>Cookie Settings<\/button>/);
});
