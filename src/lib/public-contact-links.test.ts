import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import doctorExample from "../../content/examples/doctor.content.json";
import { AnnouncementBar } from "@/components/layout/announcement-bar";
import { CtaChip } from "@/components/layout/mobile-menu-bar";
import { AudioFacade, type AudioFacadeWords } from "@/components/sections/audio-facade";
import { useAudioFacadeWords } from "@/components/sections/audio-player";
import { ContactDetails } from "@/components/sections/contact-details";
import { SocialLinksSection } from "@/components/sections/social-links";
import { audioEmbed } from "@/lib/audio-embed";
import { PhotoGallery } from "@/components/sections/photo-gallery";
import { SocialLinks } from "@/components/shared/social-links";
import { ActionLink } from "@/components/shared/action-link";
import { MessengerButtons } from "@/components/shared/messenger-buttons";
import { OpeningHoursList } from "@/components/shared/opening-hours-list";
import { hoursStatusAt } from "@/lib/open-now";
import { messengerLinks } from "@/lib/messengers";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { DayHours, Weekday } from "@/lib/types";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "../messages/el.json";
import en from "../messages/en.json";

await loadLazyComponents();

/**
 * UXF-37: the public contact section, its opening hours, the map placeholder and the links that open a new tab. The
 * words are the engine's own messages (`common`, `consent`), Greek and English.
 */

const intl = (locale: "el" | "en") =>
  ({ locale, messages: locale === "el" ? el : en, timeZone: "Europe/Athens", onError() {} }) as unknown as ComponentProps<typeof NextIntlClientProvider>;
const render = (node: ReactNode, locale: "el" | "en" = "el") => renderToStaticMarkup(createElement(NextIntlClientProvider, intl(locale), node));
const textOf = (html: string) => html.replace(/<[^>]*>/g, " ").replace(/\s+/g, " ").trim();

const NEW_TAB = { el: "(ανοίγει σε νέα καρτέλα)", en: "(opens in a new tab)" } as const;
const facts = () => createReaders(parseContent(structuredClone(doctorExample)), { assertSample: false }).getContactFacts();
const detailsProps = (): ComponentProps<typeof ContactDetails> => ({
  kicker: "Επικοινωνία",
  title: "Επικοινωνήστε μαζί μας",
  addressTitle: "Διεύθυνση",
  phoneTitle: "Τηλέφωνο",
  hoursTitle: "Ώρες",
  contact: facts(),
  as: "h1",
});

// ---- opening hours: today and «open now» in Athens time

const MONDAY_SPLIT: DayHours[] = [
  { day: "monday", open: true, ranges: [{ open: "09:00", close: "13:00" }, { open: "17:00", close: "20:00" }] },
  { day: "tuesday", open: false, ranges: [] },
] as unknown as DayHours[];

// UXF2-B6-B: the status also carries the next change (open-now.test.ts), so these day-and-open checks compare those two fields.
const dayAndOpen = ({ today, open }: { today: string; open: boolean }) => ({ today, open });

test("hoursStatusAt: today and open-now come from the Athens clock, not the machine's zone", () => {
  // Sunday 22 Nov 2026, 22:30 UTC is already Monday 00:30 in Athens (UTC+2 in winter): closed, but the day is Monday.
  const lateSunday = Date.UTC(2026, 10, 22, 22, 30);
  assert.deepEqual(dayAndOpen(hoursStatusAt(MONDAY_SPLIT, lateSunday)), { today: "monday", open: false });
  // Monday 09:30 Athens (07:30 UTC): inside the morning range.
  assert.deepEqual(dayAndOpen(hoursStatusAt(MONDAY_SPLIT, Date.UTC(2026, 10, 23, 7, 30))), { today: "monday", open: true });
  // Monday 14:00 Athens: the break between the two ranges is closed.
  assert.equal(hoursStatusAt(MONDAY_SPLIT, Date.UTC(2026, 10, 23, 12, 0)).open, false);
  // Monday 18:00 Athens, in summer time (UTC+3): 15:00 UTC, inside the evening range.
  assert.deepEqual(dayAndOpen(hoursStatusAt(MONDAY_SPLIT, Date.UTC(2026, 5, 22, 15, 0))), { today: "monday", open: true });
  // Tuesday is a closed day.
  assert.deepEqual(dayAndOpen(hoursStatusAt(MONDAY_SPLIT, Date.UTC(2026, 10, 24, 8, 0))), { today: "tuesday", open: false });
});

const ROWS = [
  { day: "monday", label: "Δευτέρα", text: "09:00-13:00, 17:00-20:00" },
  { day: "tuesday", label: "Τρίτη", text: "Κλειστά" },
];
const HOURS_LABELS = {
  today: "Σήμερα",
  openNow: "Ανοιχτό τώρα",
  closedNow: "Κλειστό τώρα",
  openUntil: "Ανοιχτό τώρα · έως {time}",
  opensAt: "Κλειστό τώρα · ανοίγει στις {time}",
  opensOn: "Κλειστό τώρα · ανοίγει {day} {time}",
  closedUntil: "Κλειστό έως και {date}",
  closedUntilLabel: "Κλειστό έως και {date} · {label}",
  days: el.days as Record<Weekday, string>,
};
const listAt = (instant: number | undefined) =>
  renderToStaticMarkup(createElement(OpeningHoursList, { rows: ROWS, hours: MONDAY_SPLIT, locale: "el", labels: HOURS_LABELS, now: instant }));

test("OpeningHoursList: with a pinned Athens clock it marks today and says «Ανοιχτό τώρα» / «Κλειστό τώρα»", () => {
  const open = listAt(Date.UTC(2026, 10, 23, 7, 30));
  assert.ok(textOf(open).includes("Ανοιχτό τώρα"), open);
  assert.match(open, /<li[^>]*aria-current="date"[^>]*>.*?Δευτέρα.*?Σήμερα/, "today's row is marked and named");
  assert.equal(open.split("Σήμερα").length - 1, 1, "only one row is today");
  const closed = listAt(Date.UTC(2026, 10, 23, 12, 0));
  assert.ok(textOf(closed).includes("Κλειστό τώρα") && !textOf(closed).includes("Ανοιχτό τώρα"), closed);
});

test("OpeningHoursList: before the browser knows the time (the static HTML) nothing is marked, so the page never shows a stale «open now»", () => {
  const staticHtml = listAt(undefined);
  assert.ok(!staticHtml.includes("Σήμερα") && !staticHtml.includes("Ανοιχτό") && !staticHtml.includes("Κλειστό τώρα") && !staticHtml.includes("aria-current"));
  assert.ok(staticHtml.includes("Δευτέρα") && staticHtml.includes("09:00-13:00, 17:00-20:00"), "the table itself is there");
});

test("messages: today, open now and closed now exist in both languages (the neuter office: «Ανοιχτό», «Κλειστό»)", () => {
  assert.equal(el.common.today, "Σήμερα");
  assert.equal(en.common.today, "Today");
  assert.equal(el.common.openNow, "Ανοιχτό τώρα");
  assert.equal(el.common.closedNow, "Κλειστό τώρα");
  assert.equal(en.common.openNow, "Open now");
  assert.equal(en.common.closedNow, "Closed now");
});

// ---- contact section: no directions button (the map gives the way), the phone link

test("contact details: no directions button under the address (Owner 2026-11-22), the phone a body-size tel: link", () => {
  const html = render(createElement(ContactDetails, detailsProps()));
  assert.ok(!/google\.com\/maps\/dir/.test(html) && !html.includes("Οδηγίες πρόσβασης"), "no directions button");
  assert.ok(!render(createElement(ContactDetails, detailsProps()), "en").includes("Get directions"));
  const phone = /<a [^>]*href="tel:[^"]+"[^>]*>/.exec(html);
  assert.ok(phone && /text-base/.test(phone[0]) && !/text-sm|text-muted-foreground/.test(phone[0]), "body size, not grey small text");
});

test("contact details: the hours card carries the live today/open-now list", () => {
  const html = render(createElement(ContactDetails, detailsProps()));
  assert.ok(html.includes("data-hours-status"), "the status line has its place from the first paint, so nothing shifts");
});

test("contact details: the open-now line is announced politely and is never an alert or a status role (RS-UI-C10, in place of UXF-37 review L5)", () => {
  const html = render(createElement(ContactDetails, detailsProps()));
  const line = /<p [^>]*data-hours-status[^>]*>/.exec(html);
  assert.ok(line, html);
  assert.ok(line[0].includes('aria-live="polite"') && !line[0].includes("role="), line[0]);
  assert.ok(!html.includes('role="status"'));
});

test("contact details: no second key for the directions action (UXF-37 review M5)", () => {
  assert.equal((el.common as Record<string, string>).directions, undefined, "the contact card's own key went with its button");
  assert.equal((el.common as Record<string, string>).getDirections, undefined, "no second key for the same action");
  assert.equal((en.common as Record<string, string>).getDirections, undefined);
});

test("CtaChip: the phone header's external booking chip says it opens a new tab, an internal one does not (UXF-37 review M3)", () => {
  const external = render(createElement(CtaChip, { cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true } }));
  assert.ok(external.includes('Ραντεβού<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span></a>'), external);
  assert.ok(render(createElement(CtaChip, { cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/x", external: true } }), "en").includes("(opens in a new tab)"));
});

test("AnnouncementBar: a link to another site says it opens a new tab; a path on this site does not (UXF-37 review L1)", () => {
  const away = render(createElement(AnnouncementBar, { message: "Νέα υπηρεσία", link: "https://example.com/news", showUntil: null }));
  assert.ok(away.includes('target="_blank"') && away.includes('Νέα υπηρεσία<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span></a>'), away);
  const mail = render(createElement(AnnouncementBar, { message: "Γράψτε μας", link: "mailto:info@example.com", showUntil: null }));
  assert.ok(mail.includes("Γράψτε μας") && !mail.includes("ανοίγει σε νέα καρτέλα"), "mailto: opens no tab");
});

test("SocialLinksSection: each card says it opens a new tab (UXF-37 review L2)", () => {
  const entries = [{ platform: "facebook" as const, label: "Facebook", href: "https://www.facebook.com/example.clinic", host: "facebook.com" }];
  const html = render(createElement(SocialLinksSection, { entries, tone: "plain", as: "h2" }));
  assert.ok(html.includes('target="_blank"') && html.includes('<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span>'), html);
  assert.ok(render(createElement(SocialLinksSection, { entries, tone: "plain", as: "h2" }), "en").includes("(opens in a new tab)"));
});

test("AudioFacade: the plain link and «Άνοιγμα στο …» both say they open a new tab (UXF-37 review L3)", () => {
  const words = { play: "Αναπαραγωγή", loadNote: "{provider}", open: "Άνοιγμα στο {provider}", plain: "Ακούστε", newTab: NEW_TAB.el };
  const plain = render(createElement(AudioFacade, { embed: null, href: "https://example.com/podcast", title: "", words }));
  assert.ok(plain.includes(`>Ακούστε</span><span class="sr-only"> ${NEW_TAB.el}</span>`), plain);
  const embed = audioEmbed("https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk");
  assert.ok(embed);
  const facade = render(createElement(AudioFacade, { embed, href: "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk", title: "Επεισόδιο", words }));
  assert.ok(facade.includes(`Άνοιγμα στο Spotify<span class="sr-only"> ${NEW_TAB.el}</span>`), facade);
  const wordsOf = (locale: "el" | "en") => {
    let found: AudioFacadeWords | null = null;
    const Probe = () => ((found = useAudioFacadeWords()), null);
    render(createElement(Probe), locale);
    return found as AudioFacadeWords | null;
  };
  assert.equal(wordsOf("el")?.newTab, NEW_TAB.el);
  assert.equal(wordsOf("en")?.newTab, NEW_TAB.en);
});

// ---- links that open a new tab say so

test("ActionLink: an external link ends in a visually hidden «(ανοίγει σε νέα καρτέλα)» / «(opens in a new tab)»; an internal one does not", () => {
  for (const locale of ["el", "en"] as const) {
    const external = render(createElement(ActionLink, { href: "https://example.com/book", external: true }, "Κράτηση"), locale);
    assert.ok(external.includes(`<span class="sr-only"> ${NEW_TAB[locale]}</span>`), external);
    const internal = render(createElement(ActionLink, { href: "tel:+302101234567", external: false }, "Κλήση"), locale);
    assert.ok(!internal.includes("sr-only"), internal);
  }
});

test("ActionLink: a link with its own aria-label gets the notice inside that label (a label hides the inner text)", () => {
  const html = render(createElement(ActionLink, { href: "https://example.com", external: true, "aria-label": "Google, κριτική" }, "Google"));
  assert.ok(html.includes(`aria-label="Google, κριτική ${NEW_TAB.el}"`), html);
  assert.ok(!html.includes("sr-only"), "no hidden span next to a label");
});

test("MessengerButtons: an https chat link carries the notice, the viber:// link (no new tab) does not", () => {
  const html = renderToStaticMarkup(createElement(MessengerButtons, { links: messengerLinks("+30 691 234 5678"), newTabLabel: NEW_TAB.el }));
  const anchors = html.split("<a ").slice(1);
  assert.equal(anchors.length, 2);
  const whatsapp = anchors.find((anchor) => anchor.includes("wa.me"))!;
  const viber = anchors.find((anchor) => anchor.includes("viber://"))!;
  assert.ok(whatsapp.includes(`<span class="sr-only"> ${NEW_TAB.el}</span>`));
  assert.ok(!viber.includes("sr-only"));
});

test("SocialLinks: the circles' names end in the notice (they are aria-labels, so it goes into the label)", () => {
  const html = render(createElement(SocialLinks, { urls: { facebook: "https://www.facebook.com/example.clinic" } as never }));
  assert.ok(html.includes(`${NEW_TAB.el}"`) && /aria-label="[^"]*\(ανοίγει σε νέα καρτέλα\)"/.test(html), html);
  assert.ok(render(createElement(SocialLinks, { urls: { facebook: "https://www.facebook.com/example.clinic" } as never }), "en").includes("(opens in a new tab)\""));
});

test("contact details: the directions link names the new tab too", () => {
  assert.ok(render(createElement(ContactDetails, detailsProps())).includes(NEW_TAB.el));
  assert.ok(render(createElement(ContactDetails, detailsProps()), "en").includes(NEW_TAB.en));
});

// ---- gallery buttons say where they are

const PHOTOS = [1, 2, 3].map((index) => ({ path: `/media/p${index}.jpg`, alt: index === 2 ? "Η αίθουσα" : "", caption: null, width: 800, height: 600 }));

test("photo-gallery: a photo with a description is named «{description}, φωτογραφία {i} από {n}»", () => {
  const html = render(createElement(PhotoGallery, { photos: PHOTOS as never, lightbox: true }));
  assert.ok(html.includes('aria-label="Μεγέθυνση: Η αίθουσα, φωτογραφία 2 από 3"'), "description and position");
  assert.ok(html.includes('aria-label="Μεγέθυνση: φωτογραφία 3 από 3"'), "no description: the position alone, as before");
  const english = render(createElement(PhotoGallery, { photos: PHOTOS as never, lightbox: true }), "en");
  assert.ok(english.includes('aria-label="Enlarge: Η αίθουσα, photo 2 of 3"'), english);
});
