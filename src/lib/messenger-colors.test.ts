import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { MESSENGER_ICON_CLASS, MessengerButtons } from "@/components/shared/messenger-buttons";
import { BRAND_COLORS } from "@/lib/brand-colors";
import { BOUNDARY_MINIMUM, contrastRatio } from "@/lib/contrast";
import { messengerLinks } from "@/lib/messengers";
import { THEME_KITS } from "@/lib/theme-kits";

// The contact page's chat buttons colour ONLY the icon in the messenger's brand colour (BRAND_COLORS); the button's
// border, text and hover stay as they were. One value for both colour schemes: a site may keep its light colours under
// a dark OS setting (dr-deigmatias does), so the value must pass on light AND dark grounds alike.

const MESSENGER_KEYS = ["whatsapp", "viber"] as const;
const DEFAULT_DARK_BACKGROUNDS = ["#0c0b09", "#161411"];
const MOBILE = "6912345678";

test("each messenger's icon, and only the icon, carries its brand colour", () => {
  const html = renderToStaticMarkup(createElement(MessengerButtons, { links: messengerLinks(MOBILE) }));
  for (const key of MESSENGER_KEYS) {
    const anchor = new RegExp(`<a [^>]*data-messenger="${key}"[^>]*class="([^"]*)"[^>]*><svg ([^>]*)>`).exec(html);
    assert.ok(anchor, `no ${key} button in the markup`);
    const [, buttonClass, svgAttributes] = anchor;
    assert.ok(svgAttributes.includes(`class="${MESSENGER_ICON_CLASS}"`), `the ${key} icon lacks its colour class: ${svgAttributes}`);
    assert.ok(svgAttributes.toLowerCase().includes(`--brand-color:${BRAND_COLORS[key].toLowerCase()}`), `the ${key} icon is not ${BRAND_COLORS[key]}: ${svgAttributes}`);
    assert.ok(!buttonClass.includes("brand-color"), `the ${key} button itself is coloured: ${buttonClass}`);
    assert.ok(buttonClass.includes("text-muted-foreground") && buttonClass.includes("hover:text-gold"), `the ${key} button changed`);
  }
});

test("each brand colour passes 3:1 on every kit's light and dark background and surface, and on the dark default", () => {
  const grounds = [
    ...THEME_KITS.flatMap((kit) => [kit.light.background, kit.light.surface, kit.dark.background, kit.dark.surface]),
    ...DEFAULT_DARK_BACKGROUNDS,
  ];
  for (const key of MESSENGER_KEYS) {
    for (const ground of grounds) {
      const ratio = contrastRatio(BRAND_COLORS[key], ground);
      assert.ok(ratio >= BOUNDARY_MINIMUM, `${key} ${BRAND_COLORS[key]} on ${ground}: ${ratio.toFixed(2)}`);
    }
  }
});
