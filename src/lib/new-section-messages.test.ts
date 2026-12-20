import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

/**
 * The fallback wording of the plan 34 sections and chrome (DESIGN §7.2 W0 step 6), in both catalogues: the
 * keys the new components read, the placeholders they fill, and no wording that belongs to one vertical (a
 * shared section must read right on any business).
 */

const EXPECTED: Record<string, string[]> = {
  faqSection: ["kicker", "title"],
  steps: ["kicker", "title", "bringTitle"],
  ctaBand: ["call", "book", "title"],
  logoStrip: ["kicker", "title"],
  videoList: ["kicker", "title", "play", "loadNote", "videoName", "channel"],
  episodeList: ["kicker", "title", "listen", "listenTo"],
  mobileBar: ["label", "call", "book", "directions"],
  carousel: ["region", "previous", "next", "pause", "play", "goTo", "roleCarousel", "roleSlide"],
  galleryViewer: ["label", "open", "photoOf", "close", "previous", "next"],
};
const PLACEHOLDERS: [string, string, string[]][] = [
  ["carousel", "goTo", ["{n}"]],
  ["galleryViewer", "open", ["{label}"]],
  ["galleryViewer", "photoOf", ["{i}", "{n}"]],
  ["cv", "showAll", ["{count}"]],
];

for (const [name, catalogue] of [["el", el], ["en", en]] as const) {
  const messages = catalogue as unknown as Record<string, Record<string, unknown>>;

  test(`${name}: the new namespaces carry exactly the keys the components read`, () => {
    for (const [ns, keys] of Object.entries(EXPECTED)) assert.deepEqual(Object.keys(messages[ns] ?? {}), keys, ns);
    for (const key of ["showAll"]) assert.equal(typeof messages.cv[key], "string", `cv.${key}`);
    for (const key of ["feesTitle", "service", "price"]) assert.equal(typeof messages.insurance[key], "string", `insurance.${key}`);
  });

  test(`${name}: the templated strings keep their placeholders`, () => {
    for (const [ns, key, marks] of PLACEHOLDERS) {
      for (const mark of marks) assert.ok(String(messages[ns][key]).includes(mark), `${ns}.${key} lost ${mark}`);
    }
  });

  test(`${name}: the shared fallbacks name no dish, grill or order (food-shop wording)`, () => {
    const text = Object.keys(EXPECTED)
      .map((ns) => JSON.stringify(messages[ns]))
      .join(" ");
    assert.doesNotMatch(text, /σχάρα|πιάτ|παραγγελ|μενού|grill|dish|order|menu/i);
  });

  // The cta-band serves every site, and its `book` fallback labels whatever the site's booking target is (the header
  // CTA may lead anywhere): no appointment or table. The phone bar says «Ραντεβού» (Owner 2026-12-01: shops are obsolete).
  for (const ns of ["ctaBand"]) {
    test(`${name}: the ${ns} fallbacks name no appointment or table (shared by both verticals)`, () => {
      assert.doesNotMatch(JSON.stringify(messages[ns]), /ραντεβού|τραπέζ|appointment|table/i);
    });
  }
}

test("el: the mobile bar says «Χάρτης», one short word (a bare «Οδηγίες» would read as instructions; Owner 2026-12-01)", () => {
  const messages = el as unknown as Record<string, Record<string, string>>;
  assert.equal(messages.mobileBar.directions, "Χάρτης");
});

test("the screen-reader names of the switch, the menu, the carousel and the toasts come from both catalogues (SITE-007)", () => {
  const greek = el as unknown as Record<string, Record<string, string>>;
  const english = en as unknown as Record<string, Record<string, string>>;
  const keys = [["nav", "language"], ["nav", "mainNav"], ["carousel", "roleCarousel"], ["carousel", "roleSlide"], ["chrome", "notifications"]];
  for (const [ns, key] of keys) {
    assert.ok(greek[ns][key]?.trim() && english[ns][key]?.trim(), `${ns}.${key}`);
    assert.notEqual(greek[ns][key], english[ns][key], `${ns}.${key} is translated`);
  }
  const read = (file: string) => readFileSync(file, "utf8");
  assert.ok(read("src/components/layout/language-switcher.tsx").includes('aria-label={t("language")}'));
  assert.ok(read("src/components/ui/sonner-toaster.tsx").includes('containerAriaLabel={t("notifications")}'));
  assert.doesNotMatch(read("src/components/layout/desktop-nav.tsx"), /aria-label="Main navigation"/);
});
