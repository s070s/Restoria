import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, isValidElement, type ComponentProps, type ReactElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import contentJson from "../../content/content.json";
import doctorJson from "../../content/examples/doctor.content.json";
import { ReviewsStrip } from "@/components/home/reviews-strip";
import { registry } from "@/components/sections";
import { AboutDoctor } from "@/components/sections/about-doctor";
import { ContactDetails, hasParkingCard } from "@/components/sections/contact-details";
import { ContactFormSection } from "@/components/sections/contact-form";
import { Credentials } from "@/components/sections/credentials";
import { Cv } from "@/components/sections/cv";
import { DoctorHero } from "@/components/sections/doctor-hero";
import { Insurance } from "@/components/sections/insurance";
import { IntroVideo } from "@/components/sections/intro-video";
import { Legal } from "@/components/sections/legal";
import { MapEmbed } from "@/components/sections/map-embed";
import { Newsletter } from "@/components/sections/newsletter";
import { PresenceLinks } from "@/components/sections/presence-links";
import { Services } from "@/components/sections/services";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { sectionPropLabels } from "@/lib/editor-labels.el";
import { renderBasedOn } from "@/lib/rating-sources";
import { createReaders, type ContactFacts } from "@/lib/readers";
import { parseContent, type FeaturedReview, type FormDefinition, type Presence } from "@/lib/schema";
import { SECTION_TYPES } from "@/lib/section-types";
import elMessages from "@/messages/el.json";
import enMessages from "@/messages/en.json";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";

await loadLazyComponents();

/**
 * The registry is the seam between content and components (design spec
 * Unit 2): every entry must derive its data from the *injected* `readers`,
 * never from the module-scope singleton, or the /admin preview would render
 * committed content instead of the draft. No React renderer exists in this
 * repo and none is added — an entry is a plain function returning an
 * element, so its props can be asserted without mounting anything.
 */
const content = parseContent(contentJson);
const readers = createReaders(content, { assertSample: false });

function element<P>(node: unknown): ReactElement<P> {
  assert.ok(isValidElement(node), "a registry entry must return a React element");
  return node as ReactElement<P>;
}

test("reviews-strip receives rating + testimonials from readers", () => {
  const el = element<{ rating: unknown; testimonials: unknown }>(
    registry["reviews-strip"]({ props: {}, locale: "en", as: "h2", readers }),
  );
  assert.equal(el.type, ReviewsStrip);
  assert.deepEqual(el.props.rating, readers.getRating());
  assert.deepEqual(el.props.testimonials, readers.getTestimonials("en"));
});

// --- about-doctor, contact-details, legal (engine-doctor-parity §1.4) -------------------

/** The doctor example, read from `content/examples/`. */
const doctorReaders = createReaders(parseContent(doctorJson), { assertSample: false });

/** `NextIntlClientProvider` types `children` as required, and `react/no-children-prop` forbids
 * passing it as a prop, so the child goes in as `createElement`'s third argument — through a
 * wrapper type that says so. */
const IntlProvider = NextIntlClientProvider as unknown as (
  props: Omit<ComponentProps<typeof NextIntlClientProvider>, "children"> & { children?: ReactNode },
) => ReactElement;

/** A section rendered to markup inside the provider its `useTranslations` calls need. */
function html(node: ReactElement): string {
  return renderToStaticMarkup(createElement(IntlProvider, { locale: "el", messages: elMessages, timeZone: "Europe/Athens" }, node));
}

/** The named props of an element, so a prop a later step adds to the same entry cannot break these checks. */
function propsOf(el: ReactElement, ...names: string[]): Record<string, unknown> {
  const props = el.props as Record<string, unknown>;
  return Object.fromEntries(names.map((name) => [name, props[name]]));
}

const PORTRAIT = "content/media/doctor/portrait.jpg";

test("about-doctor resolves its portrait through the injected readers; the texts and `as` pass straight through", () => {
  const previewReaders = createReaders(content, {
    assertSample: false,
    mediaOverrides: new Map([[PORTRAIT, "blob:preview/portrait"]]),
    generatedMediaDimensions: { [PORTRAIT]: { width: 1200, height: 900 } },
  });
  const el = element<Record<string, unknown>>(
    registry["about-doctor"]({
      props: { kicker: "Ο Ιατρός", title: "Γιάννης Παπαδόπουλος", body: "Το βιογραφικό.", portrait: PORTRAIT, portraitAlt: "Ο ιατρός" },
      locale: "el",
      as: "h1",
      readers: previewReaders,
    }),
  );
  assert.equal(el.type, AboutDoctor);
  assert.deepEqual(
    propsOf(el, "kicker", "title", "body", "portraitSrc", "portraitUrl", "portraitWidth", "portraitHeight", "portraitAlt", "as"),
    {
      kicker: "Ο Ιατρός",
      title: "Γιάννης Παπαδόπουλος",
      body: "Το βιογραφικό.",
      portraitSrc: PORTRAIT,
      portraitUrl: "blob:preview/portrait",
      portraitWidth: 1200,
      portraitHeight: 900,
      portraitAlt: "Ο ιατρός",
      as: "h1",
    },
  );
});

test("about-doctor with no portrait passes none on — it never falls back to a template photo", () => {
  const el = element<Record<string, unknown>>(registry["about-doctor"]({ props: {}, locale: "el", as: "h2", readers }));
  assert.equal(el.type, AboutDoctor);
  assert.deepEqual(propsOf(el, "portraitSrc", "portraitUrl", "portraitWidth", "portraitHeight", "as"), {
    portraitSrc: null,
    portraitUrl: null,
    portraitWidth: null,
    portraitHeight: null,
    as: "h2",
  });
});

test("AboutDoctor renders the fork's story-teaser frame: portrait first, object-top, no link, an empty text omitted", () => {
  const out = html(
    createElement(AboutDoctor, {
      kicker: "Ο Ιατρός",
      title: "Γιάννης Παπαδόπουλος",
      body: "Το βιογραφικό.",
      portraitSrc: "content/media/doctor/portrait.svg",
      portraitUrl: "/media/doctor/portrait.svg",
      portraitAlt: "Ο ιατρός",
      as: "h1",
    }),
  );
  // Opening its page (`as="h1"`), the portrait is the page's one high-priority image, so React puts its preload
  // first (live test 2026-10-07).
  assert.ok(out.startsWith('<link rel="preload" as="image" href="/media/doctor/portrait.svg" fetchPriority="high"/>'), out);
  assert.ok(out.includes('<section class="bg-surface"><div class="'));
  assert.match(out, /<div class="[^"]*\bsection-y\b[^"]*\blg:grid-cols-2\b[^"]*">/);
  assert.match(out, /<div class="[^"]*\baspect-4\/3\b[^"]*\bbg-muted\/40\b[^"]*">/);
  assert.match(out, /<img src="\/media\/doctor\/portrait\.svg" alt="Ο ιατρός"[^>]*class="object-cover object-top"/);
  assert.ok(out.indexOf("<img") < out.indexOf("Ο Ιατρός</p>"), "the portrait comes first");
  assert.ok(out.includes('<p class="kicker">Ο Ιατρός</p>'));
  assert.match(out, /<h1 class="[^"]*">Γιάννης Παπαδόπουλος<\/h1>/);
  assert.match(out, /<p class="[^"]*text-muted-foreground">Το βιογραφικό\.<\/p>/);
  assert.ok(!out.includes("<a "), "no call-to-action link");

  // Nothing falls back to messages copy.
  const bare = html(createElement(AboutDoctor, { title: "Μόνο τίτλος" }));
  assert.ok(!bare.includes('class="kicker"') && !bare.includes("<img") && !bare.includes("<p "), bare);
  assert.match(bare, />Μόνο τίτλος<\/h2>/);
});

const CONTACT_PROPS = {
  kicker: "Επικοινωνία",
  title: "Επικοινωνήστε μαζί μας",
  intro: "Είμαστε εδώ για κάθε απορία.",
  addressTitle: "Διεύθυνση",
  phoneTitle: "Τηλέφωνο",
  hoursTitle: "Ώρες λειτουργίας",
  parkingTitle: "Στάθμευση",
  parkingBody: "Δωρεάν χώρος στάθμευσης στην είσοδο.",
};

/** Contact facts the render tests own: the doctor document's, with the fields they assert on set here. */
function contactFacts(over: Partial<ContactFacts> = {}): ContactFacts {
  const day = (name: ContactFacts["hours"][number]["day"], ...ranges: [string, string][]) => ({
    day: name,
    open: ranges.length > 0,
    ranges: ranges.map(([open, close]) => ({ open, close })),
  });
  return {
    ...doctorReaders.getContactFacts(),
    address: { street: "Λεωφόρος Συγγρού 100", zip: "11741", area: "Νέος Κόσμος", city: "Αθήνα", full: "Λεωφόρος Συγγρού 100, 11741 Αθήνα" },
    phone: "+302101234567",
    coords: { lat: 0, lng: 0 },
    // Sunday first, as getContactFacts() reports the week.
    hours: [
      day("sunday"),
      day("monday", ["09:00", "13:00"], ["17:00", "20:00"]),
      day("tuesday", ["09:00", "13:00"]),
      day("wednesday", ["09:00", "13:00"]),
      day("thursday", ["09:00", "13:00"]),
      day("friday", ["09:00", "13:00"]),
      day("saturday"),
    ],
    ...over,
  };
}

test("contact-details reads the injected readers' contact facts", () => {
  const el = element<Record<string, unknown>>(
    registry["contact-details"]({ props: CONTACT_PROPS, locale: "el", as: "h1", readers: doctorReaders }),
  );
  assert.equal(el.type, ContactDetails);
  assert.deepEqual(propsOf(el, ...Object.keys(CONTACT_PROPS), "as"), { ...CONTACT_PROPS, as: "h1" });
  assert.deepEqual(el.props.contact, doctorReaders.getContactFacts());
  // Each reader set hands over its own document's facts.
  const own = element<{ contact: unknown }>(
    registry["contact-details"]({ props: CONTACT_PROPS, locale: "el", as: "h2", readers }),
  );
  assert.deepEqual(own.props.contact, readers.getContactFacts());
});

test("hasParkingCard: only a body with text draws the card", () => {
  for (const empty of ["", "  ", "\n\t ", undefined, null]) assert.equal(hasParkingCard(empty), false, JSON.stringify(empty));
  assert.equal(hasParkingCard(7 as unknown as string), false, "not a string");
  for (const text of ["Δωρεάν χώρος στάθμευσης.", " x ", "Free parking at the entrance."]) {
    assert.equal(hasParkingCard(text), true, text);
  }
});

test("an explicit empty {el, en} parking pair resolves to an empty body in both locales, so the card is omitted", () => {
  const document = structuredClone(doctorJson);
  document.pages.find((p) => p.slug === "home")?.sections.push({
    type: "contact-details",
    props: { ...CONTACT_PROPS, parkingTitle: { el: "Στάθμευση", en: "Parking" }, parkingBody: { el: "", en: "" } },
  } as never);
  const draft = createReaders(parseContent(document), { assertSample: false });
  for (const locale of ["el", "en"] as const) {
    const [section] = draft.getPage("home", locale)!.sections.slice(-1);
    assert.equal(section.props.parkingBody, "", locale);
    const el = element<{ parkingBody: unknown }>(registry["contact-details"]({ props: section.props, locale, as: "h2", readers: draft }));
    assert.equal(hasParkingCard(el.props.parkingBody as string), false, locale);
  }
});

test("ContactDetails renders the fork's contact block: centred header, then the address, phone, hours and parking cards", () => {
  const out = html(createElement(ContactDetails, { ...CONTACT_PROPS, contact: contactFacts(), as: "h1" }));
  assert.match(
    out,
    /<header class="mb-10 text-center"><p class="kicker">Επικοινωνία<\/p><h1 class="[^"]*">Επικοινωνήστε μαζί μας<\/h1><p class="[^"]*text-muted-foreground">Είμαστε εδώ για κάθε απορία\.<\/p><\/header>/,
  );
  assert.match(out, /class="[^"]*\bmax-w-3xl\b[^"]*\bsm:grid-cols-2\b[^"]*"/);
  // The address and the phone come from the facts; the landline is the one tel: link.
  assert.ok(out.includes("Λεωφόρος Συγγρού 100<br/>11741 Νέος Κόσμος, Αθήνα"));
  assert.ok(out.includes('href="tel:+302101234567"') && out.includes(">+30 210 1234567</a>"));
  assert.equal(out.split('href="tel:').length - 1, 1);
  // The card titles are one level under the section's own heading, so the outline never skips one.
  assert.equal(out.match(/<h2 /g)?.length, 4, "address, phone, hours, parking");
  assert.ok(!out.includes("<h3"));
  for (const title of ["Διεύθυνση", "Τηλέφωνο", "Ώρες λειτουργίας", "Στάθμευση"]) assert.ok(out.includes(title), title);
  assert.ok(out.includes("Δωρεάν χώρος στάθμευσης στην είσοδο."));
  // Monday-first, ranges through formatRanges, closed days from the neutral `common.closed`.
  const at = (label: string) => out.indexOf("<span>" + label + "</span>");
  assert.ok(at("Δευτέρα") > 0 && at("Δευτέρα") < at("Τρίτη") && at("Παρασκευή") < at("Σάββατο") && at("Σάββατο") < at("Κυριακή"));
  assert.ok(out.includes("09:00-13:00, 17:00-20:00"));
  assert.equal(out.match(/<span>Κλειστά<\/span>/g)?.length, 2, "Saturday and Sunday");
  // Under an h2 the cards step down to h3.
  const nested = html(createElement(ContactDetails, { ...CONTACT_PROPS, contact: contactFacts(), as: "h2" }));
  assert.match(nested, /<h2 class="[^"]*">Επικοινωνήστε μαζί μας<\/h2>/);
  assert.equal(nested.match(/<h3 /g)?.length, 4);
});

test("ContactDetails: an empty parking body omits the whole card, and no message text takes its place", () => {
  const withCard = html(createElement(ContactDetails, { ...CONTACT_PROPS, contact: contactFacts(), as: "h1" }));
  assert.ok(withCard.includes("lucide-car"), "fixture check: the parking icon is how the card shows up");
  for (const parkingBody of ["", "   ", undefined, null]) {
    const out = html(createElement(ContactDetails, { ...CONTACT_PROPS, parkingBody, contact: contactFacts(), as: "h1" }));
    assert.ok(!out.includes("Στάθμευση"), "title omitted with body " + JSON.stringify(parkingBody));
    assert.ok(!out.includes("lucide-car"), "icon omitted with body " + JSON.stringify(parkingBody));
    assert.ok(!out.includes("Θέσεις στάθμευσης"), "no messages fallback with body " + JSON.stringify(parkingBody));
    assert.equal(out.match(/<h2 /g)?.length, 3, "address, phone, hours");
  }
});

test("ContactDetails: every text is a prop — an empty one omits its element, nothing falls back to the messages file", () => {
  const out = html(createElement(ContactDetails, { contact: contactFacts() }));
  assert.ok(!out.includes("<header"), "no header when kicker, title and intro are all empty");
  assert.ok(!out.includes("<h2") && !out.includes("<h3"), "no card titles");
  // RS-UI-C10: with no hours title the table still has a name, for screen readers alone.
  const hoursName = ' aria-label="Ώρες λειτουργίας"';
  assert.ok(out.includes(hoursName));
  for (const messagesCopy of ["Βρες μας", "Διεύθυνση", "Τηλέφωνο", "Ώρες λειτουργίας"]) {
    assert.ok(!out.replace(hoursName, "").includes(messagesCopy), "leaked messages copy: " + messagesCopy);
  }
  // The facts still render; the neutral day names come from `days`.
  assert.ok(out.includes("Λεωφόρος Συγγρού 100") && out.includes("Δευτέρα"));
});

test("ContactDetails: the address card has no directions button, also with coordinates (Owner 2026-11-22: the map gives the way)", () => {
  const facts = contactFacts({ coords: { lat: 37.9376538, lng: 23.7563246 } });
  const out = html(createElement(ContactDetails, { ...CONTACT_PROPS, contact: facts }));
  assert.ok(out.includes("Λεωφόρος Συγγρού 100"), "the address stays");
  assert.ok(!out.includes("Οδηγίες πρόσβασης") && !out.includes("google.com/maps/dir"), "no directions button");
});

/** What the old `LegalPage` produced inside its `<main>`, for the same input (its JSX, written out). */
function legalInnerHtml(title: string, lastUpdated: string, clauses: { h: string; p: string }[]): string {
  const esc = (text: string) =>
    text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#x27;");
  return (
    '<header class="mb-12"><h1 class="text-4xl md:text-5xl">' + esc(title) + "</h1>" +
    '<p class="mt-3 text-sm text-muted-foreground">' + esc(lastUpdated) + "</p></header>" +
    '<div class="space-y-10">' +
    clauses
      .map(
        ({ h, p }) =>
          '<section><h2 class="font-display text-2xl">' + esc(h) + "</h2>" +
          '<p class="mt-3 leading-relaxed text-muted-foreground">' + esc(p) + "</p></section>",
      )
      .join("") +
    "</div>"
  );
}

test("legal renders exactly the markup LegalPage produced inside its <main> (a fixed fixture, spelled out)", () => {
  const el = element<Record<string, unknown>>(
    registry.legal({
      props: {
        title: "Πολιτική Απορρήτου",
        lastUpdated: "Τελευταία ενημέρωση: Ιούλιος 2026",
        sections: [
          { h: "Ποιοι είμαστε", p: "Ο ιστότοπος ανήκει στο ιατρείο." },
          { h: "Cookies", p: 'Χρησιμοποιούμε "μόνο" τα απαραίτητα.' },
        ],
      },
      locale: "el",
      as: "h1",
      readers,
    }),
  );
  assert.equal(el.type, Legal);
  assert.equal(
    renderToStaticMarkup(el),
    '<header class="mb-12"><h1 class="text-4xl md:text-5xl">Πολιτική Απορρήτου</h1>' +
      '<p class="mt-3 text-sm text-muted-foreground">Τελευταία ενημέρωση: Ιούλιος 2026</p></header>' +
      '<div class="space-y-10">' +
      '<section><h2 class="font-display text-2xl">Ποιοι είμαστε</h2><p class="mt-3 leading-relaxed text-muted-foreground">Ο ιστότοπος ανήκει στο ιατρείο.</p></section>' +
      '<section><h2 class="font-display text-2xl">Cookies</h2><p class="mt-3 leading-relaxed text-muted-foreground">Χρησιμοποιούμε &quot;μόνο&quot; τα απαραίτητα.</p></section>' +
      "</div>",
  );
});

test("legal: every legal page the document has (a doctor's privacy and terms) renders identically to LegalPage in both locales", () => {
  const legalSlugs = ["privacy", "terms", "cookies"].filter((slug) => content.pages.some((p) => p.slug === slug));
  assert.ok(legalSlugs.length >= 2, "the document carries its legal pages: " + legalSlugs.join(", "));
  for (const slug of legalSlugs) {
    for (const locale of ["el", "en"] as const) {
      const [section, ...rest] = readers.getPage(slug, locale)!.sections;
      assert.equal(rest.length, 0, slug + " is one legal section");
      assert.equal(section.type, "legal");
      const props = section.props as { title: string; lastUpdated: string; sections: { h: string; p: string }[] };
      // resolveSections already localized every pair, so the entry passes plain strings on.
      assert.equal(typeof props.title, "string");
      const rendered = renderToStaticMarkup(element(registry.legal({ props: section.props, locale, as: "h1", readers })));
      assert.equal(rendered, legalInnerHtml(props.title, props.lastUpdated, props.sections), slug + "/" + locale);
      assert.ok(props.sections.length >= 1, slug + "/" + locale + ": real clauses, not the messages fallback");
    }
  }
});

test("legal: `as` sets the title's level, a missing last-updated line is omitted, and a section with no props is an empty page, not a crash", () => {
  const props = { title: "Όροι Χρήσης", lastUpdated: "", sections: [{ h: "Α", p: "Β" }] };
  const out = renderToStaticMarkup(element(registry.legal({ props, locale: "el", as: "h2", readers })));
  assert.ok(out.startsWith('<header class="mb-12"><h2 class="text-4xl md:text-5xl">Όροι Χρήσης</h2></header>'), out);
  assert.equal(
    renderToStaticMarkup(element(registry.legal({ props: {}, locale: "el", as: "h1", readers }))),
    '<header class="mb-12"></header><div class="space-y-10"></div>', // no title: no empty h1 (RS-AUD-02-x-a)
  );
  const malformed = { title: 3, sections: ["x", null, { h: "Μόνο τίτλος" }] };
  assert.doesNotThrow(() => renderToStaticMarkup(element(registry.legal({ props: malformed, locale: "el", as: "h1", readers }))));
});

// --- section copy from typed props (engine-doctor-parity Appendix A) ---------------------------
// The registry hands each moved string on as a prop — already localized by `resolveSections` — and
// a component draws it only when it is set: no messages-file fallback, so no template wording on
// a doctor's page, and an empty prop omits its element.

/** The element a registry entry returns for `props` (as `resolveSections` hands them over), on the given readers. */
function entry(type: string, props: Record<string, unknown>, as: "h1" | "h2" = "h2", using = readers): ReactElement<Record<string, unknown>> {
  return element<Record<string, unknown>>(registry[type]({ props, locale: "el", as, readers: using }));
}

/** A section rendered inside `locale`'s messages (the shared `html` above is Greek-only). */
function htmlIn(locale: "el" | "en", node: ReactElement): string {
  return renderToStaticMarkup(
    createElement(IntlProvider, { locale, messages: locale === "en" ? enMessages : elMessages, timeZone: "Europe/Athens" }, node),
  );
}

/**
 * What a component returns for `props`, before anything below it renders. It is called inside a render, so
 * its hooks work. That reaches what a client component keeps back until it is opened — the iframe inside a
 * click-to-load `ConsentEmbed` — which the static markup does not contain.
 */
function treeOf<P extends object>(component: (props: P) => ReactNode, props: P): ReactNode {
  let tree: ReactNode = null;
  function Probe() {
    tree = component(props);
    return null;
  }
  html(createElement(Probe));
  return tree;
}

/** Every element in a tree (children included) that `match` accepts. */
function findElements(node: ReactNode, match: (el: ReactElement<{ children?: ReactNode }>) => boolean): ReactElement<Record<string, unknown>>[] {
  if (Array.isArray(node)) return node.flatMap((child) => findElements(child, match));
  if (!isValidElement<{ children?: ReactNode }>(node)) return [];
  const own = match(node) ? [node as ReactElement<Record<string, unknown>>] : [];
  return [...own, ...findElements(node.props.children, match)];
}

test("doctor-hero hands the label props on, beside the presence and booking facts it derives", () => {
  const props = {
    kicker: "Ουρολόγος",
    doctorName: "Ιωάννης Παπαδόπουλος",
    specialty: "Ουρολόγος - Ανδρολόγος",
    trustLine: "Ραντεβού εντός 48 ωρών.",
    portraitAlt: "Ο ιατρός στο ιατρείο του",
    bookOnlineLabel: "Κλείστε ραντεβού online",
    bookDoctorAnytimeLabel: "Κλείστε ραντεβού",
    bookDoctorAnytimeSecondaryLabel: "…στο DoctorAnytime",
  };
  const el = entry("doctor-hero", props, "h1", doctorReaders);
  assert.equal(el.type, DoctorHero);
  assert.deepEqual(propsOf(el, ...Object.keys(props)), props);
  assert.equal(el.props.doctorAnytimeUrl, doctorReaders.getPresence().doctoranytime);
  assert.equal(el.props.hasCalcom, Boolean(doctorReaders.getIntegrations().calcom.username));
  // No label props: nothing is invented for them.
  assert.deepEqual(
    propsOf(entry("doctor-hero", {}, "h1", doctorReaders), "bookOnlineLabel", "bookDoctorAnytimeLabel", "bookDoctorAnytimeSecondaryLabel", "portraitAlt"),
    { bookOnlineLabel: undefined, bookDoctorAnytimeLabel: undefined, bookDoctorAnytimeSecondaryLabel: undefined, portraitAlt: undefined },
  );
});

test("DoctorHero draws the wording it is given and nothing else: an empty label omits its button, an empty text its element", () => {
  const url = "https://www.doctoranytime.gr/x";
  const labels = {
    bookOnlineLabel: "Κλείστε ραντεβού online",
    bookDoctorAnytimeLabel: "Κλείστε ραντεβού",
    bookDoctorAnytimeSecondaryLabel: "…στο DoctorAnytime",
  };
  const doctorAnytimeLink = (label: string) => new RegExp('<a [^>]*href="https://www\\.doctoranytime\\.gr/x"[^>]*>' + label + '<span class="sr-only"> \\(ανοίγει σε νέα καρτέλα\\)</span></a>');

  // DoctorAnytime alone takes the plain label.
  const alone = html(createElement(DoctorHero, { doctorName: "Ιωάννης Παπαδόπουλος", doctorAnytimeUrl: url, hasCalcom: false, ...labels }));
  assert.match(alone, doctorAnytimeLink("Κλείστε ραντεβού"));
  assert.ok(!alone.includes("cal-booking-inline") && !alone.includes("…στο DoctorAnytime"));
  // With Cal.com on the page its button comes first and DoctorAnytime takes the secondary label.
  const both = html(createElement(DoctorHero, { doctorAnytimeUrl: url, hasCalcom: true, ...labels }));
  assert.match(both, /<a [^>]*href="#cal-booking-inline"[^>]*>Κλείστε ραντεβού online<\/a>/);
  assert.match(both, doctorAnytimeLink("…στο DoctorAnytime"));
  assert.ok(both.indexOf("cal-booking-inline") < both.indexOf("doctoranytime.gr"));

  // Each empty label omits only its own button — the DoctorAnytime and the Cal.com one alike.
  const noCalcomLabel = html(createElement(DoctorHero, { doctorAnytimeUrl: url, hasCalcom: true, ...labels, bookOnlineLabel: "" }));
  assert.ok(!noCalcomLabel.includes("cal-booking-inline"));
  assert.match(noCalcomLabel, doctorAnytimeLink("…στο DoctorAnytime"));
  const noAnytimeLabel = html(createElement(DoctorHero, { doctorAnytimeUrl: url, hasCalcom: true, ...labels, bookDoctorAnytimeSecondaryLabel: undefined }));
  assert.match(noAnytimeLabel, /href="#cal-booking-inline"/);
  assert.ok(!noAnytimeLabel.includes("doctoranytime.gr"));
  // No button drawn, no row for it.
  const noLabels = html(createElement(DoctorHero, { doctorAnytimeUrl: url, hasCalcom: true }));
  assert.ok(!noLabels.includes("<a ") && !noLabels.includes("mt-9"), noLabels);
  // A DoctorAnytime button needs its link even when its label is set.
  assert.ok(!html(createElement(DoctorHero, { doctorAnytimeUrl: null, hasCalcom: false, ...labels })).includes("<a "));

  // Every text is a prop: none set draws none, and no messages copy stands in.
  const bare = html(createElement(DoctorHero, { doctorAnytimeUrl: null, hasCalcom: false }));
  assert.ok(!bare.includes("<h1") && !bare.includes("<p ") && !bare.includes("<a "), bare);
  assert.ok(!bare.includes("Κλείστε ραντεβού"), "no button text of its own");
  const text = html(createElement(DoctorHero, { kicker: "Ουρολόγος", doctorName: "Ιωάννης Παπαδόπουλος", specialty: "Ανδρολόγος", trustLine: "Ραντεβού εντός 48 ωρών.", doctorAnytimeUrl: null, hasCalcom: false }));
  assert.ok(text.includes('<p class="kicker">Ουρολόγος</p>') && text.includes(">Ιωάννης Παπαδόπουλος</h1>"));
  assert.ok(text.includes(">Ανδρολόγος</p>") && text.includes(">Ραντεβού εντός 48 ωρών.</p>"));
});

test("DoctorHero's portrait alt is the portraitAlt prop; empty marks it decorative — no fallback text", () => {
  const portrait = { portraitSrc: "content/media/doctor/portrait.svg", portraitUrl: "/media/doctor/portrait.svg", doctorAnytimeUrl: null, hasCalcom: false };
  assert.match(html(createElement(DoctorHero, { ...portrait, doctorName: "Ιωάννης Παπαδόπουλος", portraitAlt: "Ο ιατρός στο ιατρείο του" })), /<img src="\/media\/doctor\/portrait\.svg" alt="Ο ιατρός στο ιατρείο του"/);
  const decorative = html(createElement(DoctorHero, { ...portrait, doctorName: "Ιωάννης Παπαδόπουλος" }));
  assert.match(decorative, /<img src="\/media\/doctor\/portrait\.svg" alt=""/);
  assert.ok(!html(createElement(DoctorHero, portrait)).includes("Ψητοπωλείο"));
});

// --- doctor-hero: the centred brand layout (plan 33) ----------------------------------------------------
// The markup itself is pinned in doctor-hero.test.ts; these check that the registry entry derives the layout,
// the background photo and the mark from the injected readers, never from the module-scope document.

/** The fictional doctor example, read with the options a test needs (a staged media override, decoded sizes). */
function doctorReadersWith(options: Parameters<typeof createReaders>[1]) {
  return createReaders(parseContent(doctorJson), options);
}

type HeroEntryProps = {
  layout: string;
  doctorName?: string;
  specialty?: string;
  backgroundSrc: string | null;
  backgroundUrl: string | null;
  backgroundWidth: number | null;
  backgroundHeight: number | null;
  backgroundVeil: number;
  backgroundPosition: string;
  logoSrc: string | null;
  logoUrl: string | null;
  doctorAnytimeUrl: string | null;
};

test("doctor-hero: layout, background and the identity logo reach the component through readers", () => {
  const staged = doctorReadersWith({
    assertSample: false,
    mediaOverrides: new Map([["content/media/clinic.jpg", "blob:preview/clinic"]]),
    generatedMediaDimensions: { "content/media/clinic.jpg": { width: 1672, height: 941 } },
  });
  const props = { layout: "centered", background: "content/media/clinic.jpg", backgroundVeil: 62, backgroundPosition: "top" };
  const el = element<HeroEntryProps>(registry["doctor-hero"]({ props, locale: "el", as: "h1", readers: staged }));
  assert.equal(el.type, DoctorHero);
  assert.equal(el.props.layout, "centered");
  assert.equal(el.props.backgroundSrc, "content/media/clinic.jpg");
  assert.equal(el.props.backgroundUrl, "blob:preview/clinic", "a staged file wins over the published mirror");
  assert.deepEqual([el.props.backgroundWidth, el.props.backgroundHeight], [1672, 941]);
  assert.equal(el.props.backgroundVeil, 62);
  assert.equal(el.props.backgroundPosition, "top");
  assert.equal(el.props.logoSrc, "content/media/logo.svg", "the mark is identity.logo, never a section prop");
  assert.equal(el.props.logoUrl, "/media/logo.svg");
  assert.equal(el.props.doctorAnytimeUrl, doctorReaders.getPresence().doctoranytime);
  // A different document, a different mark: nothing comes from the shared `doctorReaders`.
  const other = parseContent({ ...doctorJson, identity: { ...doctorJson.identity, logo: "content/media/other-mark.svg" } });
  const el2 = element<HeroEntryProps>(registry["doctor-hero"]({ props, locale: "el", as: "h1", readers: createReaders(other, { assertSample: false }) }));
  assert.equal(el2.props.logoUrl, "/media/other-mark.svg");
});

test("doctor-hero: no background prop, no photo; an unknown layout is split, and a cleared veil field (0) is clamped, not honoured", () => {
  const plain = element<HeroEntryProps>(registry["doctor-hero"]({ props: {}, locale: "el", as: "h1", readers: doctorReaders }));
  assert.equal(plain.props.layout, "split");
  assert.deepEqual([plain.props.backgroundSrc, plain.props.backgroundUrl], [null, null]);
  assert.equal(plain.props.backgroundVeil, 70, "the default veil");
  assert.equal(plain.props.backgroundPosition, "center");
  const odd = element<HeroEntryProps>(registry["doctor-hero"]({ props: { layout: "diagonal", backgroundVeil: 0, backgroundPosition: "left" }, locale: "el", as: "h1", readers: doctorReaders }));
  assert.equal(odd.props.layout, "split");
  assert.equal(odd.props.backgroundVeil, 50);
  assert.equal(odd.props.backgroundPosition, "center");
});

test("doctor-hero: blank props fall back to practice.doctorName/specialty, so the page keeps its <h1>", () => {
  const en = element<HeroEntryProps>(registry["doctor-hero"]({ props: {}, locale: "en", as: "h1", readers: doctorReaders }));
  assert.equal(en.props.doctorName, "Dr. Ioannis Papadopoulos");
  assert.equal(en.props.specialty, "Urologist – Surgeon");
  const el = element<HeroEntryProps>(registry["doctor-hero"]({ props: {}, locale: "el", as: "h1", readers: doctorReaders }));
  assert.equal(el.props.doctorName, "Δρ. Ιωάννης Παπαδόπουλος");
  // The hero's own text wins over the practice's.
  const own = element<HeroEntryProps>(registry["doctor-hero"]({ props: { doctorName: "Άλλο όνομα", specialty: "Άλλη ειδικότητα" }, locale: "el", as: "h1", readers: doctorReaders }));
  assert.deepEqual([own.props.doctorName, own.props.specialty], ["Άλλο όνομα", "Άλλη ειδικότητα"]);
  // ... and the fallback reaches the markup: exactly one <h1>, with the practice's name.
  const out = html(element(registry["doctor-hero"]({ props: { layout: "centered" }, locale: "en", as: "h1", readers: doctorReaders })));
  assert.equal(out.match(/<h1[\s>]/g)?.length, 1);
  assert.ok(out.includes(">Dr. Ioannis Papadopoulos</h1>"));
});

test("cv hands its group headings on as `headings`", () => {
  const headings = { education: "Σπουδές", experience: "Επαγγελματική εμπειρία", languages: "Ξένες γλώσσες" };
  const el = entry("cv", { headings }, "h2", doctorReaders);
  assert.equal(el.type, Cv);
  assert.deepEqual(el.props.headings, headings);
  assert.equal(entry("cv", {}, "h2", doctorReaders).props.headings, undefined);
});

test("cv hands the practice's registration number and its own registrationNoLabel on; anything but a string label reaches Cv as undefined", () => {
  const label = "Αρ. Μητρώου Ιατρικού Συλλόγου";
  const el = entry("cv", { registrationNoLabel: label }, "h2", doctorReaders);
  assert.equal(el.type, Cv);
  const number = doctorReaders.getPractice("el").registrationNo;
  assert.ok(number, "fixture check: the doctor example has a registration number, so this is not undefined equalling undefined");
  assert.equal(el.props.registrationNo, number);
  assert.equal(el.props.registrationNoLabel, label);
  assert.equal(entry("cv", {}, "h2", doctorReaders).props.registrationNoLabel, undefined, "no label: no line");
  // A shape `resolveSections` does not turn into a string (a lone `el`, a number, `null`, a list) arrives as it is: it must
  // read as "no label", not throw on `.trim()` while the site builds.
  for (const junk of [{ el: "x" }, 3, null, ["x"]]) {
    assert.equal(entry("cv", { registrationNoLabel: junk }, "h2", doctorReaders).props.registrationNoLabel, undefined, JSON.stringify(junk));
  }
});

test("the doctor example's About CV closes with «label: number» in both languages, the number read from practice.registrationNo", () => {
  const number = doctorReaders.getPractice("el").registrationNo;
  assert.ok(number);
  for (const [locale, label] of [["el", "Αρ. Μητρώου Ιατρικού Συλλόγου"], ["en", "Medical Association Registration No."]] as const) {
    const section = doctorReaders.getPage("about", locale)?.sections.find((s) => s.type === "cv");
    assert.ok(section, locale + ": the About page has a cv section");
    const el = element<Record<string, unknown>>(registry.cv({ props: section.props, locale, as: "h2", readers: doctorReaders }));
    assert.equal(el.props.registrationNoLabel, label, locale);
    const out = htmlIn(locale, el);
    const line = label + ': <span class="text-foreground">' + number + "</span>";
    assert.ok(out.includes(line), locale + ": " + out);
    assert.ok(out.endsWith(line + "</p></div></section>"), locale + ": the registration line is the last block of the CV");
  }
  // One place per page, as the docs say: `credentials` and `cv` both carry a `registrationNoLabel`, and a page that set both
  // would print the number twice.
  for (const page of doctorReaders.getContent().pages) {
    const printing = (doctorReaders.getPage(page.slug, "el")?.sections ?? []).filter(
      (s) => (s.type === "cv" || s.type === "credentials") && typeof s.props.registrationNoLabel === "string" && s.props.registrationNoLabel.trim() !== "",
    );
    assert.ok(printing.length <= 1, page.slug + " prints the registration number " + printing.length + " times");
  }
});

test("Cv prints the headings it is given and no others: a missing one leaves its entries without a heading", () => {
  const entry1 = { title: "Ιατρική Σχολή", subtitle: "Πανεπιστήμιο Αθηνών", period: "1998" };
  const entry2 = { title: "Ειδικευόμενος", subtitle: null, period: "2004" };
  const cv = { education: [entry1], experience: [entry2], collaborations: [], memberships: [], publications: [] };
  const text = { cv, languages: ["el", "en"], kicker: "Βιογραφικό", title: "Πορεία" };
  const out = html(createElement(Cv, { ...text, headings: { education: "Σπουδές", languages: "Ξένες γλώσσες" } }));
  assert.equal(out.match(/<h3 /g)?.length, 2, "education and languages; experience has no heading given");
  assert.ok(out.includes(">Σπουδές</h3>") && out.includes(">Ξένες γλώσσες</h3>"));
  assert.ok(out.includes("Ιατρική Σχολή") && out.includes("Ειδικευόμενος"), "the experience entries still draw");
  assert.ok(!out.includes("Επαγγελματική εμπειρία"), "the messages file's `cv.experience` does not stand in");

  const bare = html(createElement(Cv, text));
  assert.ok(!bare.includes("<h3"), "no headings at all");
  assert.ok(bare.includes("Ιατρική Σχολή") && bare.includes("Ελληνικά, Αγγλικά"), "the entries and the languages still draw");
  for (const messagesCopy of ["Σπουδές", "Επαγγελματική εμπειρία", "Ξένες γλώσσες"]) assert.ok(!bare.includes(messagesCopy), messagesCopy);
});

test("credentials hands its two labels on, and Credentials labels the number and the languages only when given the words", () => {
  const el = entry("credentials", { registrationNoLabel: "Αρ. Μητρώου", languagesLabel: "Γλώσσες" }, "h2", doctorReaders);
  assert.equal(el.type, Credentials);
  assert.deepEqual(propsOf(el, "registrationNoLabel", "languagesLabel"), { registrationNoLabel: "Αρ. Μητρώου", languagesLabel: "Γλώσσες" });

  const props = { credentials: [], registrationNo: "12345", languages: ["el", "en"], kicker: "Διαπιστεύσεις", title: "Τίτλοι" };
  const out = html(createElement(Credentials, { ...props, registrationNoLabel: "Αρ. Μητρώου", languagesLabel: "Γλώσσες" }));
  assert.ok(out.includes("Αρ. Μητρώου: <span") && out.includes("Γλώσσες: <span"), out);
  const bare = html(createElement(Credentials, props));
  assert.ok(bare.includes('<span class="text-foreground">12345</span>'), "the number itself still shows");
  assert.ok(bare.includes("Ελληνικά, Αγγλικά"), "and so do the languages");
  assert.ok(!bare.includes("Αρ. Μητρώου") && !bare.includes("Γλώσσες") && !bare.includes(": <span"), "the messages file's labels do not stand in: " + bare);
});

test("newsletter hands its title on (a legacy `heading` still counts), and Newsletter draws a heading only when given one", () => {
  assert.equal(entry("newsletter", { title: "Μείνετε ενήμεροι" }).props.title, "Μείνετε ενήμεροι");
  assert.equal(entry("newsletter", { heading: "Παλιός τίτλος" }).props.title, "Παλιός τίτλος");
  assert.equal(entry("newsletter", { title: "Νέος τίτλος", heading: "Παλιός τίτλος" }).props.title, "Νέος τίτλος");
  assert.equal(entry("newsletter", {}).props.title, undefined);
  assert.equal(entry("newsletter", {}).type, Newsletter);

  assert.match(html(createElement(Newsletter, { title: "Μείνετε ενήμεροι" })), /<h2 class="[^"]*">Μείνετε ενήμεροι<\/h2>/);
  assert.match(html(createElement(Newsletter, { title: "Μείνετε ενήμεροι", as: "h1" })), /<h1 class="[^"]*">Μείνετε ενήμεροι<\/h1>/);
  for (const title of [undefined, ""]) {
    const bare = html(createElement(Newsletter, { title }));
    assert.ok(!/<h[1-6]/.test(bare), "no heading with title " + JSON.stringify(title));
    assert.ok(!bare.includes("Newsletter"), "the footer's `newsletterTitle` message does not stand in");
    assert.ok(bare.includes("<form"), "the form itself stays");
  }
});

test("sectionPropLabels: every prop the moved copy reads is labelled", () => {
  const expected: Record<string, string[]> = {
    "doctor-hero": ["bookOnlineLabel", "bookDoctorAnytimeLabel", "bookDoctorAnytimeSecondaryLabel", "portraitAlt", "layout", "background", "backgroundVeil", "backgroundPosition"],
    cv: ["headings", ...["education", "experience", "collaborations", "memberships", "publications", "languages"].map((group) => "headings." + group), "registrationNoLabel"],
    credentials: ["registrationNoLabel", "languagesLabel"],
    newsletter: ["title"],
  };
  for (const [type, props] of Object.entries(expected)) {
    for (const prop of props) assert.ok(prop in (sectionPropLabels[type] ?? {}), type + "." + prop + " has no label");
  }
});

// --- presence labels, embedUrl precedence, section-y rhythm (engine-doctor-parity 3.3, 3.7, 3.8) --------

/** The `presence` platforms, every one unset — a test sets the ones it needs. */
const NO_PRESENCE: Presence = { google: null, googleMaps: null, doctoranytime: null, xrysosOdigos: null, vrisko: null };

test("presence-links hands its title, labels and rhythm on, beside the presence and vertical it derives", () => {
  const props = { title: "Οι κριτικές μας", labels: { google: "Κριτικές Google" }, rhythm: "compact" };
  const el = entry("presence-links", props, "h2", doctorReaders);
  assert.equal(el.type, PresenceLinks);
  assert.deepEqual(propsOf(el, "title", "labels", "rhythm"), props);
  assert.deepEqual(el.props.presence, doctorReaders.getPresence());
  assert.equal(el.props.vertical, "doctor");
  // No props at all is today's section: no override, the classic rhythm.
  assert.deepEqual(propsOf(entry("presence-links", {}), "title", "labels", "rhythm"), { title: undefined, labels: undefined, rhythm: "classic" });
  // Only "compact" is the tighter rhythm; anything else is the classic one.
  for (const rhythm of ["classic", "cosy", "COMPACT", 3, null]) {
    assert.equal(entry("presence-links", { rhythm }).props.rhythm, "classic", JSON.stringify(rhythm));
  }
});

test("PresenceLinks: the title and each label override the neutral messages, and a compact rhythm tightens the padding", () => {
  const presence: Presence = { ...NO_PRESENCE, google: "https://g.page/r/x", googleMaps: "https://maps.app.goo.gl/x", doctoranytime: "https://www.doctoranytime.gr/x" };
  const base = { presence, vertical: "doctor" as const };
  const linkText = (out: string, url: string) => new RegExp('<a href="' + url.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&") + '"[^>]*>([^<]*)<svg').exec(out)?.[1];

  // Neutral defaults: the messages file's title and platform names.
  const neutral = html(createElement(PresenceLinks, base));
  assert.ok(neutral.includes('<p class="kicker">Βρείτε μας σε</p>'));
  assert.equal(linkText(neutral, "https://g.page/r/x"), "Google");
  assert.equal(linkText(neutral, "https://maps.app.goo.gl/x"), "Google Maps");
  assert.equal(linkText(neutral, "https://www.doctoranytime.gr/x"), "DoctorAnytime");
  assert.ok(!neutral.includes("Χρυσός Οδηγός") && !neutral.includes("Vrisko"), "an unset key draws no link");

  // The props win: a label per key, the kicker from `title`; an empty one keeps the neutral text.
  const custom = html(createElement(PresenceLinks, { ...base, title: "Οι κριτικές μας", labels: { google: "Κριτικές Google", doctoranytime: "" } }));
  assert.ok(custom.includes('<p class="kicker">Οι κριτικές μας</p>') && !custom.includes("Βρείτε μας σε"));
  assert.equal(linkText(custom, "https://g.page/r/x"), "Κριτικές Google");
  assert.equal(linkText(custom, "https://www.doctoranytime.gr/x"), "DoctorAnytime", "an empty label keeps the platform name");
  assert.equal(linkText(custom, "https://maps.app.goo.gl/x"), "Google Maps", "a key with no label keeps the platform name");
  assert.equal(linkText(html(createElement(PresenceLinks, { ...base, title: "" })), "https://g.page/r/x"), "Google");
  assert.ok(html(createElement(PresenceLinks, { ...base, title: "" })).includes("Βρείτε μας σε"), "an empty title keeps the neutral one");

  // The rhythm: classic is the shared section-y, compact is the fork's tighter py-6 md:py-8.
  assert.ok(neutral.includes('<section class="mx-auto max-w-6xl px-4 section-y md:px-6">'));
  assert.ok(html(createElement(PresenceLinks, { ...base, rhythm: "classic" })).includes('<section class="mx-auto max-w-6xl px-4 section-y md:px-6">'));
  const compact = html(createElement(PresenceLinks, { ...base, rhythm: "compact" }));
  assert.ok(compact.includes('<section class="mx-auto max-w-6xl px-4 py-6 md:py-8 md:px-6">') && !compact.includes("section-y"));

  // No link at all means no section.
  assert.equal(html(createElement(PresenceLinks, { presence: NO_PRESENCE, vertical: "doctor" })), "");
});

test("map-embed hands its embedUrl on, beside the facts it derives", () => {
  const embedUrl = "https://www.google.com/maps/embed?pb=!1m18!1m12";
  const el = entry("map-embed", { embedUrl }, "h2", doctorReaders);
  assert.equal(el.type, MapEmbed);
  assert.equal(el.props.embedUrl, embedUrl);
  assert.equal(el.props.googleMapsUrl, doctorReaders.getPresence().googleMaps);
  assert.equal(entry("map-embed", {}, "h2", doctorReaders).props.embedUrl, undefined);
});

test("MapEmbed: a section's own embedUrl wins over the URL derived from the address; without one the derived URL is used", () => {
  const facts = { googleMapsUrl: "https://www.google.com/maps?cid=1234567890123456789", coords: { lat: 37.9, lng: 23.7 }, addressQuery: "Λεωφόρος Συγγρού 100, Αθήνα" };
  const embedUrl = "https://www.google.com/maps/embed?pb=!1m18!1m12";
  // The iframe sits behind the consent click, so read its src off the element tree.
  const srcOf = (props: Parameters<typeof MapEmbed>[0]) => {
    const [embed] = findElements(treeOf(MapEmbed, { ...props, requireConsent: true }), (el) => el.type === ConsentEmbed);
    const [iframe] = findElements(embed.props.children as ReactNode, (el) => el.type === "iframe");
    return iframe.props.src;
  };
  const byCid = "https://maps.google.com/maps?cid=1234567890123456789&output=embed";
  assert.equal(srcOf({ ...facts, embedUrl }), embedUrl, "the pasted embed wins over the cid");
  assert.equal(srcOf({ ...facts, googleMapsUrl: null, embedUrl }), embedUrl, "and over the address query");
  assert.equal(srcOf(facts), byCid, "no embedUrl: the cid");
  assert.equal(srcOf({ ...facts, embedUrl: "" }), byCid, "an empty embedUrl is no override");
  assert.equal(
    srcOf({ ...facts, googleMapsUrl: null }),
    "https://maps.google.com/maps?q=" + encodeURIComponent(facts.addressQuery) + "&z=16&output=embed",
    "no cid: the address",
  );
  assert.equal(srcOf({ googleMapsUrl: null, coords: null, addressQuery: "", embedUrl }), embedUrl, "an embedUrl needs no facts at all");
  assert.equal(html(createElement(MapEmbed, { googleMapsUrl: null, coords: null, addressQuery: "" })), "", "nothing to show: nothing drawn");
});

test("services, credentials, cv and insurance space themselves with the shared section-y rhythm, as about-doctor does", () => {
  const sections = {
    services: html(createElement(Services, { services: [{ slug: "a", name: "Υπηρεσία", description: "Περιγραφή", duration: null, iconSrc: null }], kicker: "Κ", title: "Τ" })),
    credentials: html(createElement(Credentials, { credentials: [], registrationNo: "12345", languages: [], kicker: "Κ", title: "Τ" })),
    cv: html(createElement(Cv, { cv: { education: [{ title: "Σπουδές", subtitle: null, period: null }], experience: [], collaborations: [], memberships: [], publications: [] }, languages: [], kicker: "Κ", title: "Τ" })),
    insurance: html(createElement(Insurance, { insurance: ["ΕΟΠΥΥ"], kicker: "Κ", title: "Τ" })),
    "about-doctor": html(createElement(AboutDoctor, { title: "Τ" })),
  };
  for (const [name, out] of Object.entries(sections)) {
    assert.match(out, /class="[^"]*\bsection-y\b[^"]*"/, name + " uses section-y");
    assert.ok(!out.includes("py-16"), name + " no longer pads itself with a fixed py-16");
  }
});

test("sectionPropLabels: the presence-links and map-embed props are labelled", () => {
  const expected: Record<string, string[]> = {
    "presence-links": ["title", "labels", "rhythm", ...["google", "googleMaps", "doctoranytime", "xrysosOdigos", "vrisko"].map((key) => "labels." + key)],
    "map-embed": ["embedUrl"],
  };
  for (const [type, props] of Object.entries(expected)) {
    for (const prop of props) assert.ok(prop in (sectionPropLabels[type] ?? {}), type + "." + prop + " has no label");
  }
});

test("sectionPropLabels: a Greek label and description per prop, under real registry types, for each new section", () => {
  for (const [type, labels] of Object.entries(sectionPropLabels)) {
    assert.ok(type in registry, type + " is not a registry section type");
    for (const [prop, { label, description }] of Object.entries(labels)) {
      assert.match(label, /\p{Script=Greek}/u, type + "." + prop + " label is not Greek");
      assert.match(description, /\p{Script=Greek}/u, type + "." + prop + " description is not Greek");
    }
  }
  // At least the props each section reads today (a later step may label more).
  const expected: Record<string, string[]> = {
    "about-doctor": ["kicker", "title", "body", "portrait", "portraitAlt"],
    "contact-details": ["kicker", "title", "intro", "addressTitle", "phoneTitle", "hoursTitle", "parkingTitle", "parkingBody"],
    "contact-form": ["title", "intro", "formId", "consentText", "disabledNotice"],
    legal: ["title", "lastUpdated", "sections", "sections.h", "sections.p"],
  };
  for (const [type, props] of Object.entries(expected)) {
    for (const prop of props) assert.ok(prop in (sectionPropLabels[type] ?? {}), type + "." + prop + " has no label");
  }
});

// --- reviews-strip: featured reviews, templated caption, per-platform links, rhythm (engine-doctor-parity 3.6, 3.3) ---

const STRIP_PROPS = ["limit", "note", "basedOn", "cta", "reviewSources", "allOn", "rhythm"];

test("reviews-strip hands its props on, beside the rating, testimonials, presence and /reviews routability it derives", () => {
  const props = {
    limit: 6,
    note: "βάσει DoctorAnytime",
    basedOn: "με βάση {count} κριτικές",
    cta: "Όλες οι κριτικές",
    reviewSources: ["google", "doctoranytime"],
    allOn: "Όλες οι κριτικές στο {platform}",
    rhythm: "compact",
  };
  const el = entry("reviews-strip", props, "h2", doctorReaders);
  assert.equal(el.type, ReviewsStrip);
  assert.deepEqual(propsOf(el, ...STRIP_PROPS), props);
  assert.deepEqual(el.props.rating, doctorReaders.getRating());
  assert.deepEqual(el.props.testimonials, doctorReaders.getTestimonials("el"));
  assert.deepEqual(el.props.presence, doctorReaders.getPresence());
  assert.equal(el.props.reviewsRoutable, false, "a doctor document serves no /reviews page");
  assert.equal(el.props.as, "h2");

  // No props at all is today's strip: three quotes, the classic spacing, and nothing of its own to print.
  assert.deepEqual(propsOf(entry("reviews-strip", {}), ...STRIP_PROPS), {
    limit: undefined,
    note: undefined,
    basedOn: undefined,
    cta: undefined,
    reviewSources: [],
    allOn: undefined,
    rhythm: "classic",
  });
  // Whether /reviews is linked follows the readers the entry is given, not the module-scope content.
  assert.equal(entry("reviews-strip", {}).props.reviewsRoutable, readers.getNav("el").routableSlugs.has("reviews"));
});

test("reviews-strip hands linkStyle on only for the cards and the group, and linksTitle only for the group (a strip that never stored them gets the props it always got)", () => {
  const keys = (props: Record<string, unknown>) => Object.keys(entry("reviews-strip", props).props).filter((key) => key === "linkStyle" || key === "linksTitle");
  assert.deepEqual(keys({}), []);
  assert.deepEqual(keys({ linkStyle: "plain", linksTitle: "Όλες οι κριτικές" }), []);
  assert.deepEqual(keys({ linkStyle: "nonsense", linksTitle: "Όλες οι κριτικές" }), []);
  assert.deepEqual(keys({ linkStyle: "card", linksTitle: "Όλες οι κριτικές" }), ["linkStyle"]);
  const group = entry("reviews-strip", { linkStyle: "group", linksTitle: "Όλες οι κριτικές" });
  assert.equal(group.props.linkStyle, "group");
  assert.equal(group.props.linksTitle, "Όλες οι κριτικές");
  assert.equal(entry("reviews-strip", { linkStyle: "group", linksTitle: 5 }).props.linksTitle, undefined, "a malformed title is no title");
});

test("reviews-strip reads a malformed prop as not set instead of throwing while the site builds", () => {
  for (const limit of ["6", Number.NaN, Number.POSITIVE_INFINITY, null, {}]) {
    assert.equal(entry("reviews-strip", { limit }).props.limit, undefined, String(limit));
  }
  assert.equal(entry("reviews-strip", { limit: 2.9 }).props.limit, 2, "a fraction rounds down");
  assert.equal(entry("reviews-strip", { limit: -4 }).props.limit, 0, "a negative count is none");
  assert.equal(entry("reviews-strip", { limit: 0 }).props.limit, 0, "0 is a real choice: the average alone");
  for (const bad of [5, null, {}, ["a"], true]) {
    const props = propsOf(entry("reviews-strip", { note: bad, basedOn: bad, cta: bad, allOn: bad }), "note", "basedOn", "cta", "allOn");
    assert.deepEqual(props, { note: undefined, basedOn: undefined, cta: undefined, allOn: undefined }, JSON.stringify(bad));
  }
  for (const bad of ["google", 7, null, {}, undefined]) {
    assert.deepEqual(entry("reviews-strip", { reviewSources: bad }).props.reviewSources, [], JSON.stringify(bad));
  }
  assert.deepEqual(
    entry("reviews-strip", { reviewSources: ["google", 3, "", "   ", "doctoranytime", null] }).props.reviewSources,
    ["google", "doctoranytime"],
    "only the non-blank strings, in order",
  );
  for (const rhythm of ["classic", "cosy", "COMPACT", 3, null]) {
    assert.equal(entry("reviews-strip", { rhythm }).props.rhythm, "classic", JSON.stringify(rhythm));
  }
});

test("renderBasedOn: {count} is always filled, {date} only where the template has it and a date exists", () => {
  const dated = "με βάση {count} κριτικές στο Google ({date})";
  // 1. a template with {date} and a date: both placeholders are filled.
  assert.equal(renderBasedOn(dated, 84, "Ιούλιος 2026"), "με βάση 84 κριτικές στο Google (Ιούλιος 2026)");
  // 2. no date to print: the placeholder goes, together with the " ()" around it.
  assert.equal(renderBasedOn(dated, 84, null), "με βάση 84 κριτικές στο Google");
  // 3. a template without {date} never prints one, whatever the date is.
  assert.equal(renderBasedOn("με βάση {count} κριτικές", 84, "Ιούλιος 2026"), "με βάση 84 κριτικές");
  assert.equal(renderBasedOn("με βάση {count} κριτικές", 84, null), "με βάση 84 κριτικές");
  // 4. no template: no caption.
  assert.equal(renderBasedOn(undefined, 84, "Ιούλιος 2026"), null);
});

test("renderBasedOn: repeated placeholders, a bare {date}, a $ in the text, and templates that come out blank", () => {
  assert.equal(renderBasedOn("{count} από {count}", 9, null), "9 από 9");
  assert.equal(renderBasedOn("{date} — {date}", 9, "Ιούλιος 2026"), "Ιούλιος 2026 — Ιούλιος 2026");
  // No parentheses around it: the placeholder is dropped and the gap it leaves closed.
  assert.equal(renderBasedOn("{count} κριτικές, {date} μέχρι σήμερα", 9, null), "9 κριτικές, μέχρι σήμερα");
  assert.equal(renderBasedOn("({date})", 9, null), null, "nothing left: no caption");
  assert.equal(renderBasedOn("", 9, "Ιούλιος 2026"), null);
  assert.equal(renderBasedOn("   ", 9, null), null);
  // Replacement text is taken literally: no $& / $1 expansion.
  assert.equal(renderBasedOn("{count} ({date})", 9, "$& 2026"), "9 ($& 2026)");
  assert.equal(renderBasedOn("Κριτικές: {count} $1", 9, null), "Κριτικές: 9 $1");
  // A count of 0 is a count.
  assert.equal(renderBasedOn("με βάση {count} κριτικές", 0, null), "με βάση 0 κριτικές");
});

/** A featured review, as rating.featuredReviews holds it. */
const featuredReview = (over: Partial<FeaturedReview> = {}): FeaturedReview => ({
  author: "Βασίλειος",
  stars: 5,
  text: "Εξαιρετικός ιατρός",
  originalDate: "18/07/2026",
  sourceUrl: "https://www.doctoranytime.gr/d/x",
  source: "DoctorAnytime",
  ...over,
});
const stripRating = (featuredReviews: FeaturedReview[] = [], over: { asOf?: string } = {}) => ({
  average: 4.6,
  count: 9,
  asOf: "2026-07-25",
  ...over,
  featuredReviews,
});
type StripProps = ComponentProps<typeof ReviewsStrip>;
/** A strip's props: a rating with no reviews, no testimonials, no presence, no /reviews page — over sets the rest. */
const stripProps = (over: Record<string, unknown> = {}): StripProps => ({
  locale: "el",
  rating: stripRating(),
  testimonials: [],
  presence: NO_PRESENCE,
  reviewsRoutable: false,
  ...over,
});
const strip = (over: Record<string, unknown> = {}) => html(createElement(ReviewsStrip, stripProps(over)));
const figures = (out: string) => out.split("<figure ").length - 1;
const CARD_STARS = /<svg[^>]*size-3[.]5[^>]*>/g;

test("ReviewsStrip: a testimonial is the engine's original card, and the classic rhythm is today's spacing", () => {
  const out = strip({ testimonials: [{ quote: "Πολύ νόστιμο", author: "Μαρία" }] });
  assert.ok(
    out.includes(
      '<figure class="m-card flex h-full flex-col rounded-lg border border-border bg-background p-6">' +
        '<blockquote class="flex flex-1 flex-col justify-center text-center font-display text-lg leading-relaxed text-foreground/90 italic"><span class="line-clamp-6">«Πολύ νόστιμο»</span></blockquote>' +
        '<figcaption class="mt-6 text-xs tracking-[0.2em] font-normal text-gold case-labels">Μαρία</figcaption></figure>',
    ),
    "the testimonial card, its quote centred and cut to 6 lines",
  );
  assert.ok(out.includes('<div class="mx-auto max-w-6xl px-4 section-y md:px-6">'), "classic section padding");
  assert.ok(out.includes('<div class="mt-10 grid gap-8 md:grid-cols-3">'), "classic grid, without grid-cols-1");
  assert.equal((out.match(CARD_STARS) ?? []).length, 0, "no star row on a testimonial");
});

test("ReviewsStrip: a featured review draws its stars, its own date and the platform, linked to the review", () => {
  const out = strip({ rating: stripRating([featuredReview({ stars: 4 })]) });
  const stars = out.match(CARD_STARS) ?? [];
  assert.equal(stars.length, 5, "five stars are drawn");
  assert.equal(stars.filter((star) => star.includes('fill="currentColor"')).length, 4, "four of them filled");
  assert.ok(
    out.includes(
      '<blockquote class="flex flex-1 flex-col justify-center text-center font-display text-lg leading-relaxed break-words text-foreground/90 italic"><span class="line-clamp-6">«Εξαιρετικός ιατρός»</span></blockquote>',
    ),
    "the quote is centred in the card and cut to 6 lines",
  );
  assert.ok(
    out.includes(
      '<figcaption class="mt-6 flex flex-col items-center gap-2 text-xs tracking-[0.15em] text-gold case-labels">' +
        '<span class="min-w-0 max-w-full break-words text-center font-normal">Βασίλειος</span>' +
        '<div class="flex flex-wrap text-gold" role="img" aria-label="4 στα 5">',
    ),
    "the name sits centred between the quote and the stars",
  );
  assert.ok(
    out.includes(
      '<span class="flex flex-wrap items-center justify-center gap-1 text-muted-foreground normal-case">' +
        // UXF2-B6-D (B6-11): the date is in words inside a <time> element (was the stored «18/07/2026»).
        '<time dateTime="2026-07-18">18 Ιουλ 2026</time>' +
        '<span>· <a href="https://www.doctoranytime.gr/d/x" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-6 items-center transition-colors hover:text-gold" aria-label="DoctorAnytime, κριτική από Βασίλειος (ανοίγει σε νέα καρτέλα)">DoctorAnytime</a></span>' +
        "</span></figcaption>",
    ),
    "the date and source come after the stars, centred, and the row still wraps on a phone",
  );
  // Featured reviews are a carousel, not a grid: the rhythm's gap is its top margin, and its track scrolls inside
  // its own box, so a wide caption row cannot widen the page on a phone (mobile-overflow.test.ts pins the classes).
  assert.ok(out.includes('<div class="mt-10"><div role="region" aria-roledescription="καρουζέλ"'), "the carousel, in the classic rhythm's gap");
  assert.ok(out.includes('aria-roledescription="διαφάνεια"') && !out.includes("md:grid-cols-3"), "slides, no grid");
});

test("ReviewsStrip: featured reviews are a labelled carousel with one slide per review; testimonials stay a card grid", () => {
  const reviews = [featuredReview({ author: "Α. Β." }), featuredReview({ author: "Γ. Δ.", source: "Google", sourceUrl: "https://g.page/r/x" }), featuredReview({ author: "" })];
  const out = strip({ rating: stripRating(reviews), limit: 3 });
  assert.ok(out.includes('aria-label="Κριτικές"'), "the region's name comes from the messages file (neutral wording)");
  const slides = out.match(/<div role="group" aria-roledescription="διαφάνεια" aria-label="\d+ \/ \d+"/g) ?? [];
  assert.deepEqual(slides.map((s) => s.match(/aria-label="([^"]+)"/)![1]), ["1 / 3", "2 / 3", "3 / 3"]);
  assert.equal(figures(out), 3, "every review is in the server HTML");
  assert.ok(out.includes(">Α. Β.</span>") && out.includes(">Γ. Δ.</span>"));
  assert.ok(!out.includes("<button"), "the controls exist only after hydration, when the track scrolls");
  // the source stays a labelled link to the listing
  assert.ok(out.includes('<span>· <a href="https://g.page/r/x" target="_blank" rel="noopener noreferrer" class="inline-flex min-h-6 items-center transition-colors hover:text-gold" aria-label="Google, κριτική από Γ. Δ. (ανοίγει σε νέα καρτέλα)">Google</a></span>'));
  // no carousel without featured reviews: the testimonial fallback is the card grid of always
  const plain = strip({ testimonials: [{ quote: "Ωραία", author: "Μαρία" }] });
  assert.ok(!plain.includes('role="region"') && plain.includes("md:grid-cols-3"));
});

test("ReviewsStrip: the date, the platform and its link are each drawn only when the review has them", () => {
  const caption = (over: Partial<FeaturedReview>) => strip({ rating: stripRating([featuredReview(over)]) });
  // A source with no address (or one that is not a web address) is printed, not linked.
  for (const sourceUrl of ["", "javascript:alert(1)", "/relative", "ftp://x"]) {
    const out = caption({ sourceUrl });
    assert.ok(out.includes("<span>· DoctorAnytime</span>"), JSON.stringify(sourceUrl));
    assert.ok(!out.includes("doctoranytime.gr/d/x") && !out.includes('<a href="javascript'), JSON.stringify(sourceUrl));
  }
  // No platform: the date alone, nothing linked, no dot.
  const dateOnly = caption({ source: null });
  assert.ok(dateOnly.includes('normal-case"><time dateTime="2026-07-18">18 Ιουλ 2026</time></span>') && !dateOnly.includes("·"));
  // No date and no platform: the author and the stars alone in the caption, and the quote stays.
  const authorOnly = caption({ source: null, originalDate: "" });
  assert.ok(authorOnly.includes('<span class="min-w-0 max-w-full break-words text-center font-normal">Βασίλειος</span><div class="flex flex-wrap text-gold"'));
  assert.ok(!authorOnly.includes("normal-case"), "no date/source line when neither exists");
  assert.equal((authorOnly.match(CARD_STARS) ?? []).length, 5);
  // No date but a platform: the platform still shows.
  assert.ok(caption({ originalDate: "" }).includes('normal-case"><span>· <a href="https://www.doctoranytime.gr/d/x"'));
});

test("ReviewsStrip: limit sets how many quotes show (default three), for featured reviews and testimonials alike", () => {
  const authors = ["Α", "Β", "Γ", "Δ", "Ε", "Ζ", "Η"];
  const featured = stripRating(authors.map((author) => featuredReview({ author })));
  const testimonials = authors.map((author) => ({ quote: "Κείμενο", author }));
  assert.equal(figures(strip({ rating: featured })), 3, "default: today's three");
  assert.equal(figures(strip({ rating: featured, limit: 6 })), 6);
  assert.equal(figures(strip({ rating: featured, limit: 99 })), 7, "no more than there are");
  assert.equal(figures(strip({ testimonials })), 3);
  assert.equal(figures(strip({ testimonials, limit: 5 })), 5);
  // 0 leaves the average alone: no cards, and no empty grid taking up space.
  const none = strip({ rating: featured, limit: 0 });
  assert.equal(figures(none), 0);
  assert.ok(none.includes("4,6") && !none.includes("md:grid-cols-3"));
  // Featured reviews replace the testimonials rather than mixing with them.
  const mixed = strip({ rating: stripRating([featuredReview({ author: "Μόνο αυτή" })]), testimonials });
  assert.equal(figures(mixed), 1);
  assert.ok(mixed.includes("Μόνο αυτή") && !mixed.includes("Κείμενο"));
});

test("ReviewsStrip: the caption comes from the basedOn template only — dated where it says {date}, absent when unset", () => {
  const dated = "με βάση {count} κριτικές ({date})";
  assert.ok(strip({ basedOn: dated }).includes('<p class="mt-1 text-xs text-muted-foreground">με βάση 9 κριτικές (Ιούλιος 2026)</p>'));
  assert.ok(strip({ basedOn: "με βάση {count} κριτικές" }).includes('text-muted-foreground">με βάση 9 κριτικές</p>'), "an undated template");
  // An unprintable asOf drops the date and keeps the caption.
  for (const asOf of ["", "July-ish"]) {
    assert.ok(strip({ rating: stripRating([], { asOf }), basedOn: dated }).includes('text-muted-foreground">με βάση 9 κριτικές</p>'), asOf);
  }
  // No template, no caption — nothing falls back to the messages file's wording.
  const bare = strip({});
  assert.ok(!bare.includes("με βάση") && !bare.includes('<p class="mt-1 text-xs'));
  // The note is small print under the caption, in the caption's own colour (at 70 % opacity it measured 2.7:1 on the
  // surface tint, and the doctor site puts the per-platform review counts in it); empty or unset omits it.
  assert.ok(strip({ note: "βάσει DoctorAnytime" }).includes('<p class="mt-0.5 text-xs text-muted-foreground">βάσει DoctorAnytime</p>'));
  assert.ok(!strip({ note: "βάσει DoctorAnytime" }).includes("text-muted-foreground/70"));
  assert.ok(!strip({ note: "" }).includes('<p class="mt-0.5') && !bare.includes('<p class="mt-0.5'));
  // No rating: no average, so no caption and no note; with no quotes either the whole strip is omitted.
  assert.equal(strip({ rating: null, basedOn: dated, note: "βάσει DoctorAnytime" }), "");
  const quotesOnly = strip({ rating: null, basedOn: dated, note: "βάσει DoctorAnytime", testimonials: [{ quote: "Ωραία", author: "Μαρία" }] });
  assert.ok(quotesOnly.includes("Ωραία") && !quotesOnly.includes("με βάση") && !quotesOnly.includes("βάσει"));
});

const LINK_CLASS = "inline-flex min-h-11 items-center text-xs font-medium tracking-[0.25em] text-gold case-labels transition-colors hover:text-gold-soft";
/** The strip's "all reviews" links as [href, text], as drawn: the per-platform anchors and the single /reviews link alike. */
function allReviewsLinks(over: Record<string, unknown>): [string, unknown][] {
  const anchors = strip(over).match(/<a [^>]*>[^<]*(?:<span class="sr-only">[^<]*<\/span>)?<\/a>/g) ?? [];
  const links = anchors.filter((anchor) => anchor.includes(`class="${LINK_CLASS}"`));
  return links.map((anchor) => [/href="([^"]*)"/.exec(anchor)?.[1] ?? "", />([^<]*)(?:<span class="sr-only">[^<]*<\/span>)?<\/a>$/.exec(anchor)?.[1]]);
}
const GOOGLE = "https://g.page/r/x";
const DOCTORANYTIME = "https://www.doctoranytime.gr/x";
const SOURCED: Presence = { ...NO_PRESENCE, google: GOOGLE, doctoranytime: DOCTORANYTIME };

test("ReviewsStrip: reviewSources gives one link per listed platform that has a page, in the listed order, worded by allOn", () => {
  const allOn = "Όλες οι κριτικές στο {platform}";
  assert.deepEqual(allReviewsLinks({ presence: SOURCED, reviewSources: ["google", "doctoranytime"], allOn }), [
    [GOOGLE, "Όλες οι κριτικές στο Google"],
    [DOCTORANYTIME, "Όλες οι κριτικές στο DoctorAnytime"],
  ]);
  assert.deepEqual(
    allReviewsLinks({ presence: SOURCED, reviewSources: ["doctoranytime", "google"], allOn }).map(([href]) => href),
    [DOCTORANYTIME, GOOGLE],
    "the listed order",
  );
  // A listed platform with no page draws no link; a repeated or unknown key is ignored.
  assert.deepEqual(
    allReviewsLinks({ presence: SOURCED, reviewSources: ["vrisko", "google", "google", "nonsense", "constructor", "__proto__"], allOn }),
    [[GOOGLE, "Όλες οι κριτικές στο Google"]],
  );
  // The template puts the platform's neutral name wherever it says {platform}.
  assert.deepEqual(allReviewsLinks({ presence: SOURCED, reviewSources: ["google"], allOn: "{platform} — {platform}!" }), [[GOOGLE, "Google — Google!"]]);
  // No template: the link reads the platform's name alone.
  assert.deepEqual(allReviewsLinks({ presence: SOURCED, reviewSources: ["google", "doctoranytime"] }), [
    [GOOGLE, "Google"],
    [DOCTORANYTIME, "DoctorAnytime"],
  ]);
  // Each is an external link that opens in a new tab.
  const out = strip({ presence: SOURCED, reviewSources: ["google"], allOn });
  assert.ok(out.includes('<a href="' + GOOGLE + '" target="_blank" rel="noopener noreferrer" class="' + LINK_CLASS + '">Όλες οι κριτικές στο Google<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span></a>'));
});

test("ReviewsStrip: a link text without {platform} names the platform in each link's accessible name (audit 38 GAPS-07)", () => {
  const out = strip({ presence: SOURCED, reviewSources: ["google", "doctoranytime"], allOn: "Δείτε κριτικές" });
  assert.ok(out.includes('aria-label="Δείτε κριτικές — Google (ανοίγει σε νέα καρτέλα)"'));
  assert.ok(out.includes('aria-label="Δείτε κριτικές — DoctorAnytime (ανοίγει σε νέα καρτέλα)"'));
  // With {platform}, or no text at all, the visible texts already differ: no aria-label.
  assert.ok(!/<a [^>]*aria-label/.test(strip({ presence: SOURCED, reviewSources: ["google", "doctoranytime"], allOn: "Κριτικές στο {platform}" })));
  assert.ok(!/<a [^>]*aria-label/.test(strip({ presence: SOURCED, reviewSources: ["google", "doctoranytime"] })));
});

test("ReviewsStrip: without reviewSources the one /reviews link needs both a routable page and its text", () => {
  const cta = "Όλες οι κριτικές";
  assert.deepEqual(allReviewsLinks({ reviewsRoutable: true, cta }), [["/el/reviews", cta]], "the locale prefix is added");
  assert.deepEqual(allReviewsLinks({ reviewsRoutable: false, cta }), [], "a link to a page the site does not serve is its own 404");
  assert.deepEqual(allReviewsLinks({ reviewsRoutable: true }), [], "no text, no link");
  assert.deepEqual(allReviewsLinks({ reviewsRoutable: true, cta: "" }), []);
  // Listed platforms replace it — even when none of them has a page to link to.
  assert.deepEqual(allReviewsLinks({ presence: SOURCED, reviewsRoutable: true, cta, reviewSources: ["google"], allOn: "{platform}" }), [[GOOGLE, "Google"]]);
  assert.deepEqual(allReviewsLinks({ reviewsRoutable: true, cta, reviewSources: ["google"], allOn: "{platform}" }), []);
  assert.deepEqual(allReviewsLinks({}), [], "nothing set: no link");
});

test("ReviewsStrip: the compact rhythm is the doctor fork's spacing (section-y, mt-10, mt-8); classic is the engine's", () => {
  const withReview = { rating: stripRating([featuredReview()]), presence: SOURCED, reviewSources: ["google"], allOn: "{platform}" };
  const compact = strip({ ...withReview, rhythm: "compact" });
  assert.ok(compact.includes('<div class="mx-auto max-w-6xl px-4 section-y md:px-6">') && !compact.includes("py-24"));
  assert.ok(compact.includes('<div class="mt-8"><div role="region"'), "the carousel's gap");
  assert.ok(compact.includes('class="mt-6 flex flex-wrap justify-center gap-x-8 gap-y-2 text-center"'));

  const classic = strip({ ...withReview, rhythm: "classic" });
  assert.ok(classic.includes('<div class="mx-auto max-w-6xl px-4 section-y md:px-6">') && !classic.includes("py-24"));
  assert.ok(classic.includes('<div class="mt-10"><div role="region"'), "the carousel's gap");
  assert.ok(classic.includes('class="mt-8 flex flex-wrap justify-center gap-x-8 gap-y-2 text-center"'));
  assert.equal(strip(withReview), classic, "classic is the default");

  // The plain testimonial fallback keeps its card grid in both rhythms, the compact one with its pinned column.
  const testimonials = [{ quote: "Ωραία", author: "Μαρία" }];
  assert.ok(strip({ testimonials, rhythm: "compact" }).includes('<div class="mt-8 grid grid-cols-1 gap-8 md:grid-cols-3">'));
  assert.ok(strip({ testimonials, rhythm: "classic" }).includes('<div class="mt-10 grid gap-8 md:grid-cols-3">'));

  // The single /reviews link keeps the plain centred wrapper it always had.
  assert.ok(strip({ reviewsRoutable: true, cta: "Όλες" }).includes('<div class="mt-8 text-center"'));
  assert.ok(strip({ reviewsRoutable: true, cta: "Όλες", rhythm: "compact" }).includes('<div class="mt-6 text-center"'));
});

test("ReviewsStrip: with none of its wording props set it prints no messages text and no link of its own", () => {
  const out = strip({ rating: stripRating([featuredReview()]), reviewsRoutable: true, presence: SOURCED });
  for (const messagesText of ["με βάση", "Όλες οι κριτικές", "/reviews"]) {
    assert.ok(!out.includes(messagesText), messagesText + " must not appear");
  }
  assert.ok(!out.includes('target="_blank" rel="noopener noreferrer" class="' + LINK_CLASS), "no platform link without reviewSources");
  // No title: the kicker (the messages file's neutral default) becomes the heading itself.
  assert.ok(!out.includes('<p class="kicker">'), "no separate small-label kicker");
  assert.ok(/<h[12][^>]*>Κριτικές<\/h[12]>/.test(out), out);
});

test("sectionPropLabels: every reviews-strip prop the section reads is labelled", () => {
  for (const prop of ["kicker", "title", ...STRIP_PROPS]) {
    assert.ok(prop in (sectionPropLabels["reviews-strip"] ?? {}), "reviews-strip." + prop + " has no label");
  }
});

// --- contact-form (plan 23): a content-defined form as a section ------------------------------

/** A `forms[]` entry the way a doctor's contact page would define it. */
const CONTACT_FORM: FormDefinition = {
  id: "contact",
  name: { el: "Φόρμα επικοινωνίας", en: "Contact form" },
  submitLabel: null,
  successMessage: null,
  fields: [
    { id: "name", type: "text", label: { el: "Ονοματεπώνυμο", en: "Full name" }, required: true, placeholder: null, options: [] },
    { id: "email", type: "email", label: { el: "Email", en: "Email" }, required: true, placeholder: null, options: [] },
    { id: "consent", type: "checkbox", label: { el: "Συναινώ", en: "I agree" }, required: true, placeholder: null, options: [] },
  ],
};
const BOOKING_FORM: FormDefinition = { ...CONTACT_FORM, id: "booking", name: { el: "Κράτηση", en: "Booking" } };

/** The checked-in document with the forms, the delivery flag and the Turnstile key a test says — whatever vertical it is. */
function formReaders(forms: FormDefinition[], enabled: boolean, siteKey: string | null = null) {
  const integrations = (contentJson as { integrations?: Record<string, unknown> }).integrations ?? {};
  return createReaders(
    parseContent({ ...contentJson, forms, integrations: { ...integrations, formDelivery: { enabled }, turnstile: { siteKey } } }),
    { assertSample: false },
  );
}

test("contact-form hands its copy on and derives the form, the Turnstile key and the delivery flag from the injected readers", () => {
  const copy = { title: "Στείλτε μας μήνυμα", intro: "Για ραντεβού προτιμήστε το DoctorAnytime.", consentText: "Τα στοιχεία σας δεν αποθηκεύονται.", disabledNotice: "Η φόρμα ανοίγει σύντομα." };

  const on = entry("contact-form", copy, "h1", formReaders([CONTACT_FORM], true, "0x4AAA-site-key"));
  assert.equal(on.type, ContactFormSection);
  assert.deepEqual(propsOf(on, "title", "intro", "consentText", "disabledNotice", "locale", "as"), { ...copy, locale: "el", as: "h1" });
  assert.deepEqual(on.props.definition, CONTACT_FORM);
  assert.equal(on.props.deliveryEnabled, true);
  assert.equal(on.props.turnstileSiteKey, "0x4AAA-site-key");

  // Each reader set answers for its own document: off, and no key, for one that says neither.
  const off = entry("contact-form", copy, "h2", formReaders([CONTACT_FORM], false));
  assert.equal(off.props.deliveryEnabled, false);
  assert.equal(off.props.turnstileSiteKey, null);
  assert.equal(on.props.deliveryEnabled, true, "an earlier element is not affected by a later document");
});

test("contact-form finds its form by formId (default \"contact\"); an unknown one hands on none, and a malformed prop reads as unset", () => {
  const readersWithBoth = formReaders([CONTACT_FORM, BOOKING_FORM], true);
  const idOf = (props: Record<string, unknown>) => (entry("contact-form", props, "h2", readersWithBoth).props.definition as FormDefinition | null)?.id;

  assert.equal(idOf({}), "contact", "no formId: the default");
  assert.equal(idOf({ formId: "" }), "contact", "a blank formId is the default too");
  assert.equal(idOf({ formId: "booking" }), "booking");
  assert.equal(idOf({ formId: "nope" }), undefined, "no such form: the section gets none");
  assert.equal(entry("contact-form", { formId: "nope" }, "h2", readersWithBoth).props.definition, null);
  assert.equal(entry("contact-form", {}, "h2", formReaders([], true)).props.definition, null, "a document with no forms at all");

  const malformed = entry("contact-form", { title: 7, intro: { el: "x" }, consentText: null, disabledNotice: ["a"], formId: 3 }, "h2", readersWithBoth);
  assert.deepEqual(propsOf(malformed, "title", "intro", "consentText", "disabledNotice"), { title: undefined, intro: undefined, consentText: undefined, disabledNotice: undefined });
  assert.equal((malformed.props.definition as FormDefinition).id, "contact", "a non-string formId is the default");
});

test("ContactFormSection draws its heading and intro only when given one, the form beneath them, and nothing at all for an unknown form", () => {
  // A live form needs a Turnstile key; without one the form is not drawn at all (UXF-09).
  const base = { definition: CONTACT_FORM, locale: "el" as const, turnstileSiteKey: "0x4AAA-site-key", deliveryEnabled: true };

  const full = html(createElement(ContactFormSection, { ...base, title: "Στείλτε μας μήνυμα", intro: "Θα απαντήσουμε σύντομα." }));
  assert.match(full, /<h2 class="[^"]*">Στείλτε μας μήνυμα<\/h2>/);
  assert.match(full, /<p class="mt-4 text-muted-foreground">Θα απαντήσουμε σύντομα\.<\/p>/);
  assert.ok(full.indexOf("Στείλτε μας μήνυμα") < full.indexOf("<form"), "the form sits beneath the heading");
  assert.match(full, /class="mx-auto max-w-3xl px-4 section-y md:px-6"/, "the doctor sections' shared rhythm");
  assert.match(html(createElement(ContactFormSection, { ...base, title: "Στείλτε μας μήνυμα", as: "h1" })), /<h1 class="[^"]*">Στείλτε μας μήνυμα<\/h1>/);

  for (const empty of [undefined, ""]) {
    const bare = html(createElement(ContactFormSection, { ...base, title: empty, intro: empty }));
    assert.ok(!/<h[1-6]/.test(bare), "no heading with title " + JSON.stringify(empty));
    assert.ok(!bare.includes("mt-4 text-muted-foreground"), "no intro paragraph with intro " + JSON.stringify(empty));
    assert.ok(!bare.includes("Στείλε μας μήνυμα"), "no messages title stands in");
    assert.ok(bare.includes("<form"), "the form itself stays");
  }

  assert.equal(html(createElement(ContactFormSection, { ...base, definition: null, title: "Στείλτε μας μήνυμα" })), "", "an unknown form id renders nothing, not a crash");
});

test("contact-form through the registry: delivery off draws the form inert with the notice, on draws it live — from the same document", () => {
  const copy = { title: "Στείλτε μας μήνυμα", disabledNotice: "Η φόρμα ανοίγει με το domain του ιατρείου." };

  const off = html(entry("contact-form", copy, "h2", formReaders([CONTACT_FORM], false, "0x4AAA-site-key")));
  assert.match(off, /<p role="status"[^>]*>Η φόρμα ανοίγει με το domain του ιατρείου\.<\/p>/);
  assert.doesNotMatch(off, /<form|<fieldset|<input|<button/, "no dead form while delivery is off (UXF-09)");
  assert.doesNotMatch(off, /<div id="[^"]+"><\/div>/, "no Turnstile widget while delivery is off, even with a key");

  const on = html(entry("contact-form", copy, "h2", formReaders([CONTACT_FORM], true, "0x4AAA-site-key")));
  assert.doesNotMatch(on, /role="status"/);
  assert.doesNotMatch(on, /<fieldset[^>]*\sdisabled=""/);
  assert.match(on, /<div id="[^"]+"><\/div>/, "the Turnstile widget is mounted once delivery is on and a key is set");
  assert.ok(on.includes("Ονοματεπώνυμο") && on.includes("Συναινώ"), "the definition's own fields, in Greek");

  // The section's `locale` picks the definition's labels.
  const english = htmlIn("en", element<Record<string, unknown>>(registry["contact-form"]({ props: {}, locale: "en", as: "h2", readers: formReaders([CONTACT_FORM], true, "0x4AAA-site-key") })));
  assert.ok(english.includes("Full name") && !english.includes("Ονοματεπώνυμο"), english);
});

test("contact-form is a section type the picker offers for both verticals, under its Greek name", () => {
  assert.ok("contact-form" in registry);
  const info = SECTION_TYPES.find((t) => t.type === "contact-form");
  assert.equal(info?.label, "Φόρμα επικοινωνίας");
  assert.equal(info?.verticals, "all");
});

// --- intro-video: a poster and one play button, then the browser's own player (plan 33) ---------------

const VIDEO_PROPS = {
  kicker: "Γνωρίστε τον ιατρό",
  title: "Μια εισαγωγή",
  videoTitle: "Η ιατρός συστήνεται",
  width: 1920,
  height: 1080,
  sources: [
    { src: "/images/video/intro-1080.mp4", type: "video/mp4", width: 1920 },
    { src: "content/media/video/intro-480.mp4", width: 854 },
  ],
  posters: [{ src: "content/media/video/intro-poster.webp", width: 1280 }],
};

test("intro-video hands plain props on: sources and posters resolved by the injected readers, the shape, the heading level", () => {
  // A file staged in the editor wins over the /media mirror (readers.mediaUrl); a site-root path is used as written.
  const staged = new Map([["content/media/video/intro-480.mp4", "blob:preview/intro-480"]]);
  const previewReaders = createReaders(parseContent(doctorJson), { assertSample: false, mediaOverrides: staged });
  const el = entry("intro-video", VIDEO_PROPS, "h1", previewReaders);
  assert.equal(el.type, IntroVideo);
  assert.deepEqual(propsOf(el, "kicker", "title", "videoTitle", "aspectRatio", "as"), {
    kicker: "Γνωρίστε τον ιατρό",
    title: "Μια εισαγωγή",
    videoTitle: "Η ιατρός συστήνεται",
    aspectRatio: "1920 / 1080",
    as: "h1",
  });
  assert.deepEqual(el.props.sources, [
    { src: "blob:preview/intro-480", type: "video/mp4", width: 854 },
    { src: "/images/video/intro-1080.mp4", type: "video/mp4", width: 1920 },
  ]);
  assert.deepEqual(el.props.posters, [{ src: "/media/video/intro-poster.webp", width: 1280 }]);
  assert.equal(entry("intro-video", VIDEO_PROPS, "h2", doctorReaders).props.as, "h2");
});

/** The doctor example with the doctor's name cleared: the intro video then has no doctor to name. */
const namelessReaders = createReaders(
  parseContent({ ...doctorJson, practice: { ...doctorJson.practice, doctorName: { el: "", en: "" } } }),
  { assertSample: false },
);

test("intro-video takes the doctor's name from the practice of the document", () => {
  for (const locale of ["el", "en"] as const) {
    const el = element<Record<string, unknown>>(registry["intro-video"]({ props: VIDEO_PROPS, locale, as: "h2", readers: doctorReaders }));
    assert.equal(el.props.doctorName, doctorReaders.getPractice(locale).doctorName, locale);
    assert.ok(String(el.props.doctorName).length > 0, locale + ": the example has a doctor name");
  }
  assert.equal(entry("intro-video", VIDEO_PROPS, "h2", namelessReaders).props.doctorName, "");
});

test("intro-video with no props, junk props or no usable source renders nothing and never throws; a malformed text prop reads as not set", () => {
  const junk: Record<string, unknown>[] = [
    {},
    { sources: "x", posters: 5, kicker: 3, title: null, videoTitle: {}, width: "1920", height: [] },
    { sources: [null, 4, {}, { src: "/images/video/a.txt", width: 1280 }, { src: "/images/video/a.mp4" }], posters: [{}] },
  ];
  for (const props of junk) {
    for (const using of [readers, doctorReaders, namelessReaders]) {
      const el = entry("intro-video", props, "h2", using);
      assert.deepEqual(el.props.sources, [], JSON.stringify(props));
      assert.equal(html(el), "", JSON.stringify(props));
    }
  }
  assert.deepEqual(propsOf(entry("intro-video", junk[1]), "kicker", "title", "videoTitle", "aspectRatio"), {
    kicker: undefined,
    title: undefined,
    videoTitle: undefined,
    aspectRatio: "16 / 9",
  });
});

test("intro-video renders through the registry in both languages: its own texts, an idle player, no video file named", () => {
  const withoutTexts = { sources: VIDEO_PROPS.sources, posters: VIDEO_PROPS.posters };
  const el = htmlIn("el", entry("intro-video", VIDEO_PROPS, "h2", doctorReaders));
  assert.ok(el.includes("Μια εισαγωγή") && el.includes("Γνωρίστε τον ιατρό") && el.includes('aria-label="Η ιατρός συστήνεται"'), el);
  assert.ok(el.includes("/media/video/intro-poster.webp 1280w") && /aspect-ratio:1920 \/ 1080/.test(el), el);
  assert.ok(!el.includes(".mp4"), "the markup never names a video file: one is chosen on click");
  // Without its own texts, no title renders: the kicker (the messages file's neutral default)
  // becomes the heading itself, and the doctor is still named.
  const en = htmlIn("en", element(registry["intro-video"]({ props: withoutTexts, locale: "en", as: "h2", readers: doctorReaders })));
  assert.ok(en.includes("Meet the doctor") && !en.includes("An introduction"), en);
  assert.ok(en.includes('aria-label="Introductory video: ' + doctorReaders.getPractice("en").doctorName + '"'), en);
  // A practice with no doctor's name: the video is named by the heading.
  const nameless = htmlIn("en", element(registry["intro-video"]({ props: withoutTexts, locale: "en", as: "h2", readers: namelessReaders })));
  assert.ok(nameless.includes('aria-label="An introduction"') && !nameless.includes("Introductory video"), nameless);
});

test("sectionPropLabels: every intro-video prop the section reads is labelled, the list items' props too", () => {
  const props = ["kicker", "title", "videoTitle", "sources", "sources.src", "sources.type", "sources.width", "posters", "posters.src", "posters.width", "width", "height"];
  for (const prop of props) {
    assert.ok(prop in (sectionPropLabels["intro-video"] ?? {}), "intro-video." + prop + " has no label");
  }
});
