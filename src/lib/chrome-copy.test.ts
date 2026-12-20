import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";

/**
 * The site chrome prints content, not messages-file text (engine-doctor-parity
 * spec §2.1, §3.4, §3.5): the header's button, logo and tagline and the
 * footer's blurb, newsletter block and location line come from `site.*` /
 * `identity.*` props. `src/messages/*.json` only keeps vertical-neutral UI
 * strings — aria labels, the legal-identity labels, the hours and contact
 * column titles — so a doctor's header can never fall back to another business's text.
 *
 * This scan lists every message key `navbar.tsx`, `mobile-nav.tsx` (the menu
 * sheet, split from the navbar in p33-11) and `footer.tsx` read and holds them
 * to that allowlist: adding another one has to be a decision made here, not a
 * string that slipped back in.
 */

/** UXF-37: a link that opens a new tab says so to a screen reader — a neutral UI string every chrome part may read. */
const NEW_TAB_NOTICE = "tCommon:opensInNewTab";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..");
const layout = (file: string) => fs.readFileSync(path.join(repoRoot, "src", "components", "layout", file), "utf8");

/** Every `t("key")` / `tCommon("key")` call with a literal key, as `translator:key`. */
function messageKeys(source: string): string[] {
  return [...source.matchAll(/\b(t|tCommon|tDays|tConsent|tChrome)\(\s*"([^"]+)"/g)].map((m) => `${m[1]}:${m[2]}`);
}

test("the navbar reads only neutral UI messages: the menu button's aria label, the menu landmark's name, the call icon's aria label and the skip link", () => {
  const allowed = new Set(["t:openMenu", "t:mainNav", "t:home", "tCommon:callUs", "tChrome:skipToContent", NEW_TAB_NOTICE]);
  const found = messageKeys(layout("navbar.tsx"));
  assert.ok(found.length > 0, "the scan found nothing — has the translator been renamed?");
  for (const key of found) assert.ok(allowed.has(key), `navbar.tsx reads ${key} from the messages file — chrome copy belongs in site.* / pages[].nav`);
});

test("the mobile sheet reads only neutral UI messages: the close button's and the list's aria labels, the fallback Home link, the chat circles' accessible name, the call row's label and a group's expand button name", () => {
  // `tCommon:needsViber`: the Viber circle's «(χρειάζεται την εφαρμογή Viber)», neutral engine wording (UXF2-B6-D).
  const allowed = new Set(["t:closeMenu", "t:mobileNav", "t:home", "t:submenu", "tCommon:chatOn", "tCommon:callUs", "tCommon:needsViber", NEW_TAB_NOTICE]);
  const found = messageKeys(layout("mobile-nav.tsx"));
  assert.ok(found.length > 0, "the scan found nothing — has the translator been renamed?");
  for (const key of found) assert.ok(allowed.has(key), `mobile-nav.tsx reads ${key} from the messages file — chrome copy belongs in site.* / pages[].nav`);
});

test("the phone menu's bar and tab bar (plan 42) read only neutral UI messages: the list's name, a group's button name and «Περισσότερα» / «Άλλα»", () => {
  const allowed = new Set(["t:mobileNav", "t:submenu", "t:more", "t:moreShort", NEW_TAB_NOTICE]);
  for (const file of ["mobile-menu-bar.tsx", "mobile-tab-bar.tsx"]) {
    const found = messageKeys(layout(file));
    assert.ok(found.length > 0, `${file}: the scan found nothing — has the translator been renamed?`);
    for (const key of found) assert.ok(allowed.has(key), `${file} reads ${key} from the messages file — chrome copy belongs in site.* / pages[].nav`);
  }
});

test("the footer reads only neutral UI messages: legal-identity and registry labels, column titles, the closed label and the location format", () => {
  const allowed = new Set([
    "tChrome:registryNumber",
    "t:legal.vat",
    "t:legal.doy",
    "t:legal.gemi",
    "t:hoursTitle",
    "t:contactTitle",
    "t:legalTitle",
    "t:madeIn",
    // Plan 42: the «Τελευταία ενημέρωση: {date}» line and the no-JavaScript pages row's landmark name.
    "t:updated",
    "t:pagesTitle",
    "t:linksTitle",
    "tCommon:closed",
  ]);
  const found = messageKeys(layout("footer.tsx"));
  assert.ok(found.length > 0, "the scan found nothing — has the translator been renamed?");
  for (const key of found) assert.ok(allowed.has(key), `footer.tsx reads ${key} from the messages file — chrome copy belongs in site.*`);
  for (const gone of ["blurb", "newsletterTitle", "newsletterBody"]) {
    assert.ok(!found.includes(`t:${gone}`), `footer.${gone} is site.footer content now`);
  }
});

test("the header takes its call-to-action as a prop: no hard-coded /order link, no message for its label", () => {
  const navbar = layout("navbar.tsx");
  assert.ok(!navbar.includes('href="/order"'), "the /order button is site.header.cta now");
  assert.ok(!navbar.includes("showOrder"), "showOrder is gone from the navbar");
  assert.ok(navbar.includes("cta: HeaderCta | null"), "the navbar takes its CTA as a prop");
});
