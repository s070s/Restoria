import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { BOOKING_ICONS, MESSENGER_ICONS, SOCIAL_ICONS } from "@/components/shared/social-icons";
import { SOCIAL_ICON_CLASS, SOCIAL_LINK_CLASS, SocialLinks } from "@/components/shared/social-links";
import { messengerLinks } from "@/lib/messengers";
import { httpsUrl, SOCIAL_PLATFORMS, socialLinkItems } from "@/lib/socials";
import el from "../messages/el.json";
import en from "../messages/en.json";

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props
// literal, so the child goes in as createElement's third argument and the props are cast.
const intl = (locale: "el" | "en") =>
  ({ locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} }) as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
const render = (props: ComponentProps<typeof SocialLinks>, locale: "el" | "en" = "el") =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, intl(locale), createElement(SocialLinks, props)));
/** every <a ...> opening tag, in document order */
const anchors = (html: string) => [...html.matchAll(/<a\b[^>]*>/g)].map((m) => m[0]);
const hrefOf = (a: string) => /href="([^"]+)"/.exec(a)![1];
const source = (path: string) => readFileSync(resolve(path), "utf8");

// Fictional practice, profiles and number: nothing here is a real person's.
const chat = messengerLinks("+30 691 234 5678");
const profiles = { instagram: "https://www.instagram.com/example_clinic", facebook: "https://www.facebook.com/example.clinic" };
const DA = "https://www.doctoranytime.gr/giatros/example-papadopoulos";
const all = Object.fromEntries(SOCIAL_PLATFORMS.map(({ key }) => [key, `https://example.com/${key}`]));

test("httpsUrl: only a real https URL survives (trimmed); everything else is null and never throws", () => {
  assert.equal(httpsUrl(DA), DA);
  assert.equal(httpsUrl(`  ${DA}  `), DA);
  assert.equal(httpsUrl("HTTPS://www.doctoranytime.gr/x"), "HTTPS://www.doctoranytime.gr/x");
  for (const raw of [null, undefined, "", "   ", "http://www.doctoranytime.gr/x", "ftp://example.com", "mailto:a@b.gr", "javascript:alert(1)",
    "//www.doctoranytime.gr/x", "www.doctoranytime.gr/x", "doctoranytime.gr", "https://", "not a url", 42, {}, []]) {
    assert.equal(httpsUrl(raw), null, JSON.stringify(raw));
  }
});

test("socialLinkItems: DoctorAnytime first, then the chat circles, then the profiles in platform order", () => {
  assert.deepEqual(
    socialLinkItems({ facebook: profiles.facebook, instagram: profiles.instagram }, chat, DA).map((i) => `${i.kind}:${i.key}`),
    ["booking:doctoranytime", "messenger:whatsapp", "messenger:viber", "social:instagram", "social:facebook"],
  );
  assert.deepEqual(socialLinkItems(profiles, chat).map((i) => i.kind), ["messenger", "messenger", "social", "social"]);
  assert.deepEqual(socialLinkItems(profiles).map((i) => i.kind), ["social", "social"]);
  assert.deepEqual(socialLinkItems({}, chat).map((i) => i.kind), ["messenger", "messenger"]);
  assert.deepEqual(socialLinkItems({}, [], DA).map((i) => i.kind), ["booking"]);
  assert.deepEqual(socialLinkItems({}), []);
  assert.deepEqual(socialLinkItems({ instagram: "  ", facebook: null }, [], null), []);
});

test("socialLinkItems: a non-https DoctorAnytime URL is not drawn", () => {
  for (const raw of [null, undefined, "", "  ", "http://www.doctoranytime.gr/x", "www.doctoranytime.gr/x", "javascript:alert(1)"]) {
    assert.deepEqual(socialLinkItems(profiles, chat, raw).map((i) => i.kind), ["messenger", "messenger", "social", "social"], String(raw));
  }
});

test("socialLinkItems: only the https links are external; the viber:// link is not", () => {
  const items = socialLinkItems(profiles, chat, DA);
  assert.deepEqual(items.map((i) => i.external), [true, true, false, true, true]);
  assert.equal(items[0].href, DA);
  assert.ok(items[1].href.startsWith("https://wa.me/") && items[2].href.startsWith("viber://"));
});

test("every booking link, chat app and social platform has a glyph, and a chat app is never a social one", () => {
  assert.equal(typeof BOOKING_ICONS.doctoranytime, "function");
  for (const key of ["whatsapp", "viber"] as const) assert.equal(typeof MESSENGER_ICONS[key], "function", key);
  assert.deepEqual(Object.keys(SOCIAL_ICONS).sort(), SOCIAL_PLATFORMS.map((p) => p.key).sort(), "one glyph per platform, none left over");
  for (const { key } of SOCIAL_PLATFORMS) assert.equal(typeof SOCIAL_ICONS[key], "function", key);
  assert.ok(!("whatsapp" in SOCIAL_ICONS), "WhatsApp is a chat app, not a social platform: it must not be in SOCIAL_ICONS");
});

test("the glyphs are the intended outlines (Tabler brand-whatsapp and calendar-plus, Hugeicons viber) and differ from each other", () => {
  const svg = (icon: typeof BOOKING_ICONS.doctoranytime) => renderToStaticMarkup(createElement(icon));
  const wa = svg(MESSENGER_ICONS.whatsapp);
  const viber = svg(MESSENGER_ICONS.viber);
  const booking = svg(BOOKING_ICONS.doctoranytime);
  assert.ok(wa.includes('d="M3 21l1.65 -3.8a9 9 0 1 1 3.4 2.9l-5.05 .9"'));
  assert.ok(viber.includes('d="M21 10.5c0 6.5-3 8-9 8q-.515 0-1-.015l-2.896 2.91a.353.353 0 0 1-.604-.248v-3.121c-3-.834-4.5-2.93-4.5-7.526c0-6.5 3-8 9-8s9 1.5 9 8"'));
  for (const d of ["M12.5 21h-6.5a2 2 0 0 1 -2 -2v-12a2 2 0 0 1 2 -2h12a2 2 0 0 1 2 2v5", "M16 3v4", "M8 3v4", "M4 11h16", "M16 19h6", "M19 16v6"]) {
    assert.ok(booking.includes(`d="${d}"`), `calendar-plus path ${d}`);
  }
  assert.equal(new Set([wa, viber, booking]).size, 3);
  assert.ok(viber.includes('stroke-width="2"') && booking.includes('stroke-width="2"'), "the shared Outline wrapper sets the stroke");
});

test("SocialLinks: ONE data-socials wrapper; DoctorAnytime, then the chat circles, then the profiles", () => {
  const html = render({ urls: profiles, messengers: chat, doctorAnytimeUrl: DA });
  assert.equal((html.match(/data-socials/g) ?? []).length, 1);
  assert.deepEqual(anchors(html).map(hrefOf), [
    DA,
    "https://wa.me/306912345678",
    "viber://chat?number=%2B306912345678",
    "https://www.instagram.com/example_clinic",
    "https://www.facebook.com/example.clinic",
  ]);
});

test("SocialLinks: a platform without a URL renders no link and no empty slot; profile URLs are trimmed and keep platform order", () => {
  const html = render({
    urls: { youtube: "https://www.youtube.com/@example", linkedin: " https://linkedin.com/in/x ", tiktok: null, facebook: "  " },
  });
  assert.deepEqual(anchors(html).map(hrefOf), ["https://linkedin.com/in/x", "https://www.youtube.com/@example"]);
});

test("SocialLinks: target=_blank + rel on the https links (DoctorAnytime included); the viber link has neither", () => {
  const [da, wa, viber, ig, fb] = anchors(render({ urls: profiles, messengers: chat, doctorAnytimeUrl: DA }));
  for (const a of [da, wa, ig, fb]) {
    assert.ok(a.includes('target="_blank"') && a.includes('rel="noopener noreferrer"'), a);
  }
  assert.ok(!viber.includes("target=") && !viber.includes("rel="), viber);
});

test("SocialLinks: the accessible names come from common.* (both locales) for booking and chat, the brand for profiles", () => {
  const elHtml = render({ urls: profiles, messengers: chat, doctorAnytimeUrl: DA }, "el");
  assert.ok(elHtml.includes('aria-label="Κλείστε ραντεβού στο DoctorAnytime (ανοίγει σε νέα καρτέλα)"') && elHtml.includes('title="Κλείστε ραντεβού στο DoctorAnytime"'));
  // UXF2-B6-D review (R4): the Viber circle also says it needs the app (was «Συνομιλία στο Viber»), its tooltip the same words.
  assert.ok(elHtml.includes('aria-label="Συνομιλία στο WhatsApp (ανοίγει σε νέα καρτέλα)"') && elHtml.includes('aria-label="Συνομιλία στο Viber (χρειάζεται την εφαρμογή Viber)"'));
  assert.ok(elHtml.includes('title="Συνομιλία στο Viber (χρειάζεται την εφαρμογή Viber)"'));
  assert.ok(elHtml.includes('title="Συνομιλία στο WhatsApp"'), "chat circles also carry a tooltip");
  assert.ok(elHtml.includes('aria-label="Instagram (ανοίγει σε νέα καρτέλα)"') && elHtml.includes('aria-label="Facebook (ανοίγει σε νέα καρτέλα)"'));
  const enHtml = render({ urls: {}, messengers: chat, doctorAnytimeUrl: DA }, "en");
  assert.ok(enHtml.includes('aria-label="Book on DoctorAnytime (opens in a new tab)"'));
  assert.ok(enHtml.includes('aria-label="Chat on WhatsApp (opens in a new tab)"') && enHtml.includes('aria-label="Chat on Viber (needs the Viber app)"'));
});

test("SocialLinks: the booking circle is marked data-booking, the chat circles data-messenger, the profiles neither", () => {
  const [da, wa, viber, ig] = anchors(render({ urls: profiles, messengers: chat, doctorAnytimeUrl: DA }));
  assert.ok(da.includes('data-booking="doctoranytime"') && !da.includes("data-messenger"));
  assert.ok(wa.includes('data-messenger="whatsapp"') && viber.includes('data-messenger="viber"') && !wa.includes("data-booking"));
  assert.ok(!ig.includes("data-booking") && !ig.includes("data-messenger"));
});

test("SocialLinks: every circle shares SOCIAL_LINK_CLASS and every glyph SOCIAL_ICON_CLASS (one place sets the 44 px)", () => {
  const html = render({ urls: profiles, messengers: chat, doctorAnytimeUrl: DA });
  assert.equal(anchors(html).length, 5);
  for (const a of anchors(html)) assert.ok(a.includes(`class="${SOCIAL_LINK_CLASS}"`), a);
  assert.equal((html.match(new RegExp(`<svg[^>]*class="${SOCIAL_ICON_CLASS}"`, "g")) ?? []).length, 5);
  assert.equal((html.match(/aria-hidden="true"/g) ?? []).length, 5, "glyphs are decorative");
});

test("every circle is a visible 44 px circle with a 24 px glyph, set in one place; the row wraps and has no fixed width", () => {
  const classes = SOCIAL_LINK_CLASS.split(" ");
  for (const c of ["size-11", "rounded-full", "border", "border-border", "shrink-0", "hover:border-gold", "focus-visible:border-ring", "focus-visible:ring-3", "focus-visible:ring-ring/50"]) {
    assert.ok(classes.includes(c), c);
  }
  assert.equal(SOCIAL_ICON_CLASS, "size-6");
  // Tailwind's size-N is N x 0.25rem: the floor is 44 CSS px at the browser's default root font size.
  const remOf = (cls: string) => Number(/^size-(\d+)$/.exec(cls)![1]) * 0.25;
  assert.equal(remOf("size-11") * 16, 44);
  assert.equal(remOf(SOCIAL_ICON_CLASS) * 16, 24);
  const html = render({ urls: all, messengers: chat, doctorAnytimeUrl: DA, className: "mt-5" });
  assert.match(html, /^<div data-socials="true" class="flex flex-wrap gap-3 mt-5">/);
  assert.equal((html.match(/size-11/g) ?? []).length, SOCIAL_PLATFORMS.length + 3, "one size-11 per circle, all from the constant");
  assert.ok(!/\b(?:min-|max-)?w-\[\d+px\]/.test(html), "no fixed pixel width in the row");
});

test("the worst case wraps inside a 320 px phone's column: eight profiles are two rows, with DoctorAnytime and both chat circles three", () => {
  // The footer column of a 320 px phone is 320 - 2 x 1rem of gutter; circle and gap are rem-based.
  const remOf = (cls: string) => Number(/^size-(\d+)$/.exec(cls)![1]) * 0.25;
  const circle = remOf(SOCIAL_LINK_CLASS.split(" ").find((c) => /^size-\d+$/.test(c))!);
  const gap = Number(/\bgap-(\d+)\b/.exec(render({ urls: all }))![1]) * 0.25;
  for (const rootPercent of [100, 106.25]) {
    const px = (16 * rootPercent) / 100;
    const perRow = Math.floor((320 - 2 * px + gap * px) / ((circle + gap) * px));
    assert.ok(perRow >= 5, `${perRow} per row at ${rootPercent}%: five fit`);
    assert.ok(Math.ceil(SOCIAL_PLATFORMS.length / perRow) <= 2, `eight circles are at most two rows at ${rootPercent}%`);
    assert.ok(Math.ceil((SOCIAL_PLATFORMS.length + 3) / perRow) <= 3, `eleven circles are at most three rows at ${rootPercent}%`);
  }
});

test("SocialLinks: without a DoctorAnytime URL (or with a non-https one) the row is exactly what it was before it existed", () => {
  const before = render({ urls: profiles, messengers: chat });
  for (const raw of [undefined, null, "", "  ", "http://www.doctoranytime.gr/x", "www.doctoranytime.gr/x"]) {
    assert.equal(render({ urls: profiles, messengers: chat, doctorAnytimeUrl: raw }), before, String(raw));
  }
  assert.ok(!before.includes("data-booking") && !before.includes("doctoranytime"));
  assert.equal(render({ urls: {}, doctorAnytimeUrl: "http://www.doctoranytime.gr/x" }), "", "an http URL alone draws nothing, not even the wrapper");
});

test("SocialLinks: a site without a mobile or a DoctorAnytime URL renders byte-for-byte what it did before the row grew", () => {
  const before = render({ urls: profiles });
  assert.equal(render({ urls: profiles, messengers: [], doctorAnytimeUrl: null }), before);
  assert.ok(!before.includes("data-messenger") && !before.includes("viber") && !before.includes("wa.me") && !before.includes("data-booking"));
});

test("SocialLinks: DoctorAnytime alone, chat circles alone and one toggled-off app each render one wrapper; nothing renders no wrapper", () => {
  const onlyDa = render({ urls: {}, doctorAnytimeUrl: DA });
  assert.equal(anchors(onlyDa).length, 1);
  assert.equal((onlyDa.match(/data-socials/g) ?? []).length, 1);
  const only = render({ urls: {}, messengers: chat });
  assert.equal(anchors(only).length, 2);
  assert.ok(only.includes('data-messenger="whatsapp"') && only.includes('data-messenger="viber"'));
  assert.equal(render({ urls: {}, messengers: [], className: "mt-5" }), "");
  assert.equal(render({ urls: {} }), "");
  assert.equal(anchors(render({ urls: {}, messengers: messengerLinks("6912345678", { viber: false }) })).length, 1);
  assert.equal(render({ urls: { linkedin: null, instagram: "", facebook: "   ", tiktok: undefined } }), "");
});

test("messages: common.bookOnDoctorAnytime and common.chatOn exist in both catalogues", () => {
  assert.equal(el.common.bookOnDoctorAnytime, "Κλείστε ραντεβού στο DoctorAnytime");
  assert.equal(en.common.bookOnDoctorAnytime, "Book on DoctorAnytime");
  assert.ok(el.common.chatOn.includes("{app}") && en.common.chatOn.includes("{app}"));
});

test("wiring: SiteShell reads presence and hands the URL to Footer, Footer hands it and the chat links to the row", () => {
  assert.match(source("src/components/layout/site-shell.tsx"), /doctorAnytimeUrl=\{readers\.getPresence\(\)\.doctoranytime\}/);
  const footer = source("src/components/layout/footer.tsx");
  assert.match(footer, /<SocialLinks[^>]*urls=\{contact\.social\}/);
  assert.match(footer, /<SocialLinks[^>]*messengers=\{contact\.messengers\}/);
  assert.match(footer, /<SocialLinks[^>]*doctorAnytimeUrl=\{doctorAnytimeUrl\}/);
});

test("the row's components take their data through props: none of them imports a content module, and socials.ts imports no runtime module", () => {
  for (const file of ["src/components/shared/social-links.tsx", "src/components/shared/social-icons.tsx", "src/components/layout/footer.tsx"]) {
    assert.doesNotMatch(source(file), /from "@\/lib\/(content|shop|menu|practice|env)"/, file);
  }
  // socials.ts stays pure: its one import is a TYPE from messengers.ts, erased at runtime.
  const imports = source("src/lib/socials.ts").split(/\r?\n/).filter((line) => /^import /.test(line));
  assert.deepEqual(imports, ['import type { MessengerLink } from "@/lib/messengers";']);
});
