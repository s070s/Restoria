import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { test } from "node:test";
import { announcementDismissKey } from "./announcement";
import { CHUNK_RECOVERY_KEY } from "./chunk-recovery";
import { CONSENT_STORAGE_KEY } from "./consent";
import { findDroppedKeys } from "./dropped-keys";
import { fontsModule } from "./fonts-codegen";
import { planIconFiles } from "./icon-files";
import { collectMediaRefs, MEDIA_REF_PREFIX } from "./media-refs";
import { resolveHeroLayout, resolveHeroVeil } from "./doctor-hero";
import { dynamicRouteSlugs, resolvedPages, routablePages } from "./page-rules";
import { createReaders } from "./readers";
import { parseContent } from "./schema";
import { SECTION_TYPE_SET } from "./section-types";
import { titleTemplate } from "./seo";
import { serviceMetaDescription } from "./service-pages";
import { headerCta } from "./nav";
import { SOCIAL_PLATFORMS } from "./socials";

/**
 * The full fictional doctor example (`content/examples/doctor.content.json`, engine-doctor-parity
 * spec §4.1): home, about, services, gallery, contact, privacy and terms, exercising every field the parity
 * work added — the document the engine must build from content alone (since 2026-09-30 it is also the
 * committed `content/content.json`, the one CI builds). It is read straight from `content/examples/`, so
 * these checks hold whichever document `content/content.json` currently is.
 *
 * Its media lives in `content/examples/doctor/media/`; `scripts/use-example.mjs` copies it over
 * `content/media/`, so a `content/media/<rel>` reference resolves to `content/examples/doctor/media/<rel>`.
 */

const repoRoot = resolve(import.meta.dirname, "..", "..");
const exampleFile = join(repoRoot, "content", "examples", "doctor.content.json");
const mediaRoot = join(repoRoot, "content", "examples", "doctor", "media");

type Obj = Record<string, unknown>;
const raw = JSON.parse(readFileSync(exampleFile, "utf8")) as Obj;
const doc = parseContent(raw);
const readers = createReaders(doc, { assertSample: false });

const pageOf = (slug: string) => {
  const page = doc.pages.find((p) => p.slug === slug);
  assert.ok(page, `the example has no ${slug} page`);
  return page;
};
const sectionProps = (slug: string, type: string): Obj => {
  const section = pageOf(slug).sections.find((s) => "type" in s && s.type === type);
  assert.ok(section && "props" in section && section.props, `no ${type} section on ${slug}`);
  return section.props as Obj;
};
const text = (pair: unknown): string => {
  const { el, en } = pair as { el: string; en: string };
  assert.ok(el.trim() && en.trim(), `a pair with no text in one language: ${JSON.stringify(pair)}`);
  return el;
};

test("the example validates as a doctor document, and the parse drops none of its keys", () => {
  assert.equal(doc.vertical, "doctor");
  assert.deepEqual(findDroppedKeys(raw, doc, { ignore: ["contact.hours[].times"] }), []);
});

test("its pages are home, about, services, gallery, contact, privacy, terms and cookies; every one is built from its sections and has its own seo", () => {
  assert.deepEqual(doc.pages.map((p) => p.slug), ["home", "about", "services", "gallery", "contact", "privacy", "terms", "cookies"]);
  const routable = routablePages(resolvedPages(doc), SECTION_TYPE_SET);
  assert.deepEqual(routable.map((p) => p.slug), doc.pages.map((p) => p.slug), "every page is served");
  assert.ok(routable.every((p) => p.sectionBuilt), "and every one is built from its sections");
  assert.deepEqual(dynamicRouteSlugs(resolvedPages(doc), SECTION_TYPE_SET), ["services"], "services is the one page that needs the [slug] route");
  for (const page of doc.pages) {
    assert.ok(page.seo, `${page.slug} has no seo`);
    text(page.seo.title);
    text(page.seo.description);
  }
});

test("every page can open with an <h1>: its first section is one that draws a heading", () => {
  // doctor-hero draws its own <h1>; the others take `as` from the renderer, which makes the first one <h1>.
  const heading = new Set(["doctor-hero", "services", "about-doctor", "photo-gallery", "contact-details", "legal"]);
  for (const page of doc.pages) {
    const first = page.sections[0];
    assert.ok(first && "type" in first && heading.has(first.type), `${page.slug} opens with ${JSON.stringify(first)}`);
  }
});

test("the navigation: Αρχική, «Γνωρίστε μας» ▾ (Ο ιατρός, Ο χώρος), «Υπηρεσίες» ▾ (Όλες οι υπηρεσίες, then one link per service) and Επικοινωνία in the header, privacy, terms and cookies in the legal row — in both languages", () => {
  type Header = ReturnType<typeof readers.getNav>["header"];
  // A group prints as `label[child|child]` and a link as its label; a group has no page of its own, so it has no href.
  const labels = (items: Header) =>
    items.map((item) => (item.type === "group" ? `${item.label}[${item.children.map((child) => child.label).join("|")}]` : item.label));
  const hrefs = (items: Header) => items.map((item) => (item.type === "group" ? item.children.map((child) => child.href) : item.href));
  for (const [locale, header, home, legal] of [
    ["el", ["Αρχική", "Γνωρίστε μας[Ο ιατρός|Ο χώρος]", "Υπηρεσίες[Όλες οι υπηρεσίες|Κυστεοσκόπηση|Ιατρική συμβουλή]", "Επικοινωνία"], "Αρχική", ["Πολιτική απορρήτου", "Όροι χρήσης", "Πολιτική cookies"]],
    ["en", ["Home", "About us[The doctor|The office]", "Services[All services|Cystoscopy|Consultation]", "Contact"], "Home", ["Privacy policy", "Terms of use", "Cookie policy"]],
  ] as const) {
    const nav = readers.getNav(locale);
    assert.deepEqual(labels(nav.header), header, locale);
    assert.deepEqual(
      hrefs(nav.header),
      ["/", ["/about", "/gallery"], ["/services", "/services/cystoscopy", "/services/consultation"], "/contact"],
      locale,
    );
    // The service pages are generated children of the group whose `source` is "services" (`readers.getServicePages`);
    // their slug is `services/<slug>`, not a `pages[]` slug.
    const services = nav.header.find((item) => item.type === "group" && item.key === "services");
    assert.deepEqual(
      services?.type === "group" ? services.children.map((child) => child.slug) : null,
      ["services", "services/cystoscopy", "services/consultation"],
      locale,
    );
    assert.deepEqual(nav.header.flatMap((item) => (item.type === "group" ? [item.key] : [])), ["about", "services"], locale);
    assert.equal(nav.homeLink, true, locale);
    assert.equal(nav.homeLabel, home, locale);
    assert.deepEqual(nav.legal.map((link) => link.label), legal, locale);
    assert.deepEqual(nav.legal.map((link) => link.href), ["/privacy", "/terms", "/cookies"], locale);
  }
});

test("site chrome: a DoctorAnytime button that opens in a new tab, no tagline in the header, a blurb, no newsletter column, no location line, its own 404 copy", () => {
  const site = readers.getSite();
  const cta = headerCta(site.header.cta, "el");
  assert.deepEqual(cta, { label: "Ραντεβού", href: doc.presence.doctoranytime, external: true });
  assert.equal(headerCta(site.header.cta, "en")?.label, "Book");
  assert.equal(site.header.showBrandLine, false);
  text(site.footer.blurb);
  assert.equal(site.footer.newsletter, null);
  assert.equal(site.footer.showLocation, false);
  text(site.notFound.title);
  text(site.notFound.body);
});

test("identity: a placeholder domain (a production build refuses a document without one), the logo, the three icons, and noindex", () => {
  assert.equal(doc.identity.domain, "example-clinic.gr");
  assert.equal(doc.identity.noindex, true, "a fictional site must never be indexed if someone deploys it");
  assert.equal(doc.identity.logo, "content/media/logo.svg");
  const plan = planIconFiles(doc.identity.icons);
  assert.deepEqual(plan.warnings, []);
  assert.deepEqual(plan.files.map((file) => `${file.slot} -> ${file.to}`), [
    "icon -> src/app/icon.svg",
    "appleIcon -> src/app/apple-icon.png",
    "favicon -> src/app/favicon.ico",
  ]);
});

// The kicker was 500, a weight Manrope 300/400/700 does not load, so the browser showed 400 (A24): it says 400 now.
test("typography: Manrope for both roles with weights 300/400/700, body 400, headings 700, kicker 400 at 0.75rem, 106.25% root size", () => {
  assert.equal(doc.theme.baseFontSize, 106.25);
  for (const role of ["heading", "body"] as const) {
    assert.deepEqual(doc.theme.fonts[role], {
      family: "Manrope",
      source: "google",
      url: null,
      fallback: "sans-serif",
      weights: [300, 400, 700],
    });
  }
  assert.deepEqual(doc.theme.textStyles.body, { fontRef: "body", weight: 400, letterSpacing: 0 });
  for (const key of ["heading1", "heading2", "heading3"]) {
    assert.deepEqual(doc.theme.textStyles[key], { fontRef: "heading", weight: 700, letterSpacing: 0 }, key);
  }
  assert.deepEqual(doc.theme.textStyles.kicker, {
    fontRef: "body",
    weight: 400,
    sizeRem: { desktop: 0.75, tablet: 0.75, mobile: 0.75 },
    letterSpacing: 0,
  });

  const css = readers.getThemeStyleSheet();
  for (const rule of [
    "html{font-size:106.25%}",
    ":root body{font-weight:400",
    ":root h1{font-weight:700",
    ":root .kicker{font-weight:400;font-size:0.75rem",
  ]) {
    assert.ok(css.includes(rule), `the stylesheet lacks ${rule}: ${css}`);
  }
  const fonts = fontsModule(doc.theme.fonts, undefined);
  assert.ok(fonts.source.includes("Manrope") && fonts.source.includes('weight: ["300", "400", "700"]'), fonts.source);
});

test("the practice's facts the other suites pin stay as they are: two services, the specialty, DoctorAnytime-only booking, four https profiles", () => {
  assert.equal(doc.vertical === "doctor" && doc.practice.services.length, 2);
  assert.equal(readers.getPractice("en").specialty, "Urologist – Surgeon");
  assert.equal(readers.getPractice("el").specialty, "Ουρολόγος – Χειρουργός");
  assert.equal(doc.integrations.calcom.username, null);
  assert.equal(doc.integrations.analytics.beaconToken, null, "no analytics token: no consent banner, no beacon");
  for (const key of ["doctoranytime", "google", "googleMaps", "xrysosOdigos"] as const) {
    assert.equal(doc.presence[key]?.startsWith("https://"), true, key);
  }
  assert.equal(doc.contact.socials.linkedin?.startsWith("https://www.linkedin.com/"), true);
  assert.ok(doc.contact.coords, "coordinates draw the contact card's directions link");
});

test("socials: every platform of the footer row is set to a fictional https profile — the worst case for the layout — and none is a chat link", () => {
  for (const { key } of SOCIAL_PLATFORMS) {
    const url = doc.contact.socials[key];
    assert.ok(url?.startsWith("https://"), `${key}: ${url}`);
    assert.ok(!/wa\.me|viber|whatsapp/i.test(String(url)), `${key} must not be a chat link: chat apps come from contact.mobile`);
  }
  assert.deepEqual(readers.getContactFacts().social, { ...doc.contact.socials }, "the footer reads all of them");
});

test("ratings: two fictional featured reviews, each with a star count, a date, a link and the DoctorAnytime label", () => {
  const rating = doc.rating;
  assert.ok(rating);
  assert.equal(rating.featuredReviews.length, 2);
  for (const review of rating.featuredReviews) {
    assert.equal(review.source, "DoctorAnytime");
    assert.ok(review.stars >= 1 && review.stars <= 5);
    assert.ok(review.originalDate.trim() && review.text.trim() && review.author.trim());
    assert.ok(review.sourceUrl.startsWith("https://"));
  }
});

test("home: the hero's labels and portrait alt, the CV headings and credential labels, and the reviews strip and presence links of the fork", () => {
  const hero = sectionProps("home", "doctor-hero");
  for (const key of ["bookOnlineLabel", "bookDoctorAnytimeLabel", "bookDoctorAnytimeSecondaryLabel", "portraitAlt"]) text(hero[key]);
  assert.equal(hero.portrait, "content/media/portrait.svg");

  const cv = sectionProps("home", "cv");
  assert.deepEqual(Object.keys(cv.headings as Obj).sort(), ["collaborations", "education", "experience", "languages", "memberships", "publications"]);
  for (const heading of Object.values(cv.headings as Obj)) text(heading);
  const credentials = sectionProps("home", "credentials");
  text(credentials.registrationNoLabel);
  text(credentials.languagesLabel);

  const strip = sectionProps("home", "reviews-strip");
  assert.equal(strip.limit, 6);
  assert.equal(strip.rhythm, "compact");
  assert.deepEqual(strip.reviewSources, ["google", "doctoranytime"]);
  text(strip.kicker);
  text(strip.title);
  text(strip.note);
  text(strip.allOn);
  const basedOn = text(strip.basedOn);
  assert.ok(basedOn.includes("{count}") && !basedOn.includes("{date}"), "the fork's caption carries no date");
  assert.ok((strip.allOn as { el: string }).el.includes("{platform}"));

  const links = sectionProps("home", "presence-links");
  assert.equal(links.rhythm, "compact");
  assert.deepEqual((links.labels as { google: unknown }).google, { el: "Κριτικές Google", en: "Google Reviews" });
  text(links.title);
});

test("home: the hero is the centred brand layout over the stand-in background photo, under a veil inside the clamp band", () => {
  const hero = sectionProps("home", "doctor-hero");
  assert.equal(resolveHeroLayout(hero.layout), "centered");
  assert.equal(hero.background, "content/media/hero-bg.jpg");
  assert.equal(hero.backgroundVeil, 70);
  assert.equal(resolveHeroVeil(hero.backgroundVeil), hero.backgroundVeil, "the clamp leaves the authored veil alone");
  assert.ok(doc.identity.logo, "the centred hero draws identity.logo: it must be set");
  text(hero.trustLine);
  // The kicker and the portrait stay in the props (the centred layout ignores them; `layout: "split"` would show them again).
  assert.equal(hero.portrait, "content/media/portrait.svg");
});

test("about, services, contact and the legal pages carry the section props the new registry sections read", () => {
  const about = sectionProps("about", "about-doctor");
  for (const key of ["kicker", "title", "body", "portraitAlt"]) text(about[key]);
  assert.equal(about.portrait, "content/media/portrait.svg");
  assert.ok(pageOf("about").sections.some((s) => "type" in s && s.type === "cv"));

  assert.deepEqual(pageOf("services").sections.map((s) => ("type" in s ? s.type : "")), ["services", "expertise"]);

  const contact = sectionProps("contact", "contact-details");
  for (const key of ["kicker", "title", "intro", "addressTitle", "phoneTitle", "hoursTitle", "parkingTitle", "parkingBody"]) text(contact[key]);
  const map = sectionProps("contact", "map-embed");
  assert.match(String(map.embedUrl), /^https:\/\/maps\.google\.com\/maps\?/, "an embedUrl, which wins over the address-derived map");
  assert.deepEqual(pageOf("contact").sections.map((s) => ("type" in s ? s.type : "")), ["contact-details", "cta-band", "map-embed", "presence-links", "contact-form"]);

  for (const slug of ["privacy", "terms"]) {
    const legal = sectionProps(slug, "legal");
    text(legal.title);
    text(legal.lastUpdated);
    const clauses = legal.sections as { h: unknown; p: unknown }[];
    assert.ok(clauses.length >= 3, `${slug} has ${clauses.length} clauses`);
    for (const clause of clauses) {
      text(clause.h);
      text(clause.p);
    }
  }
});

test("the contact page ends with a contact-form section over the example's own form: name, email, an optional phone, a message that asks for no medical detail, a required consent — and delivery is off", () => {
  const sections = pageOf("contact").sections;
  const last = sections[sections.length - 1];
  assert.ok("type" in last && last.type === "contact-form", "the form is the contact page's last section");

  // The definition the section draws (its formId defaults to "contact"; the example writes it out).
  const props = sectionProps("contact", "contact-form");
  assert.equal(props.formId, "contact");
  for (const key of ["title", "intro", "consentText", "disabledNotice"]) text(props[key]);
  const form = readers.getFormDefinition("contact");
  assert.ok(form, "the section finds the forms[] entry it names: a formId with no entry draws nothing");
  assert.deepEqual(doc.forms.map((f) => f.id), ["contact"]);
  text(form.name);
  text(form.submitLabel);
  text(form.successMessage);
  assert.deepEqual(
    form.fields.map((field) => [field.id, field.type, field.required]),
    [["name", "text", true], ["email", "email", true], ["phone", "phone", false], ["message", "message", true], ["consent", "checkbox", true]],
  );
  for (const field of form.fields) text(field.label);

  // The message asks visitors not to write symptoms in a hint that stays visible under the label (UXF2-B6-E; interim wording: the GDPR Art. 9 decision, h23-20, supplies the final text).
  const message = form.fields.find((field) => field.id === "message");
  assert.ok(message?.hint);
  assert.match(text(message.hint), /Μην περιγράφετε ιατρικά συμπτώματα/);
  assert.match(message.hint.en, /do not describe medical symptoms/);

  // consentText REPLACES the required checkbox's own label on the page, so it must itself read as the act of consent.
  assert.match(text(props.consentText), /^Συναινώ/);
  assert.match((props.consentText as { en: string }).en, /^I consent/);
  assert.notEqual(text(props.consentText), text(form.fields[4].label), "the field's own label is the fallback for a site that clears consentText");

  // Sending is off and there is no Turnstile key: the form builds and shows, inert, until provisioning flips the flag (plan 23 section 5).
  assert.deepEqual((raw.integrations as Obj).formDelivery, { enabled: false }, "written out in the example, not left to the default");
  assert.equal(readers.getIntegrations().formDelivery.enabled, false);
  assert.equal(readers.getTurnstileSiteKey(), null);
});

test("every media file the example references is in content/examples/doctor/media/ — the missing cystoscopy.svg it used to reference is there, and so are the service-page hero and the shared placeholder pictogram", () => {
  const refs = collectMediaRefs(raw);
  assert.ok(refs.includes("content/media/services/cystoscopy.svg"));
  for (const ref of refs) {
    const file = join(mediaRoot, ref.slice(MEDIA_REF_PREFIX.length));
    assert.ok(existsSync(file), `${ref} has no file at content/examples/doctor/media/${ref.slice(MEDIA_REF_PREFIX.length)}`);
  }
  assert.deepEqual(refs, [
    // the gallery page's eight neutral tiles (p33-15)
    ...[1, 2, 3, 4, 5, 6, 7, 8].map((n) => `content/media/gallery/placeholder-${n}.svg`),
    "content/media/hero-bg.jpg",
    "content/media/icons/apple-icon.png",
    "content/media/icons/favicon.ico",
    "content/media/icons/icon.svg",
    "content/media/logo.svg",
    "content/media/og-el.png", // the home's share card: the default locale's, its -en twin rides along by name
    "content/media/portrait.svg",
    "content/media/services/cystoscopy-hero.svg",
    "content/media/services/cystoscopy.svg",
    "content/media/services/default.svg",
  ]);
});

test("the example's media are what their extensions say: SVG text (the placeholder portrait too), a PNG Apple icon, a JPEG hero photo, an ICO with PNG images", () => {
  const bytes = (rel: string) => readFileSync(join(mediaRoot, rel));
  const tiles = [1, 2, 3, 4, 5, 6, 7, 8].map((n) => `gallery/placeholder-${n}.svg`);
  for (const svg of ["logo.svg", "icons/icon.svg", "services/cystoscopy.svg", "services/cystoscopy-hero.svg", "services/default.svg", "portrait.svg", ...tiles]) {
    assert.match(bytes(svg).toString("utf8"), /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/, svg);
  }
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const png of ["icons/apple-icon.png"]) assert.ok(bytes(png).subarray(0, 8).equals(PNG), png);
  // The hero photo is a lowercase .jpg (the only extension the variant pipeline handles for sure) that really is a
  // JPEG (SOI + the first marker), and a small one: it ships in this repo.
  const jpg = bytes("hero-bg.jpg");
  assert.ok(jpg.subarray(0, 3).equals(Buffer.from([0xff, 0xd8, 0xff])), "hero-bg.jpg is a JPEG");
  assert.ok(jpg.length < 60_000, `hero-bg.jpg is ${jpg.length} bytes`);
  const ico = bytes("icons/favicon.ico");
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2)], [0, 1], "an ICO header: reserved 0, type 1");
  const images = ico.readUInt16LE(4);
  assert.ok(images >= 1);
  for (let index = 0; index < images; index++) {
    const entry = 6 + index * 16;
    const offset = ico.readUInt32LE(entry + 12);
    assert.ok(ico.subarray(offset, offset + 8).equals(PNG), `image ${index} of favicon.ico is a PNG`);
  }
});

test("seo: every page and service page has its own title (whole <title> <= 58 with the short suffix) and description (110-155), unique per language", () => {
  const chars = (value: string) => [...value].length;
  for (const locale of ["el", "en"] as const) {
    const template = titleTemplate(readers.getBrand(locale).name);
    const entries = [
      ...doc.pages.map((page) => {
        const seo = readers.getPage(page.slug, locale)!.seo;
        assert.ok(seo.title && seo.description, `${page.slug} ${locale}: seo`);
        // The home title is absolute (the layout's template is not applied to it); every other page gets the suffix.
        return {
          key: page.slug,
          title: page.slug === "home" ? seo.title : template.replace("%s", seo.title),
          description: seo.description,
          card: null as string | null,
        };
      }),
      ...readers.getServicePages(locale).map((service) => {
        assert.ok(service.seo.title && service.seo.description, `${service.slug} ${locale}: seo`);
        return {
          key: `services/${service.slug}`,
          title: template.replace("%s", service.seo.title),
          description: serviceMetaDescription(service.seo.description, service.description, service.paragraphs) ?? "",
          // h33-03: a medical site answers for what it says. The card text is the approved wording; the rest may not add claims.
          card: service.description as string | null,
        };
      }),
    ];
    assert.equal(entries.length, doc.pages.length + 2, "7 pages + the 2 services");
    for (const entry of entries) {
      assert.ok(chars(entry.title) <= 58, `${entry.key} ${locale}: ${chars(entry.title)} characters: ${entry.title}`);
      assert.ok(
        chars(entry.description) >= 110 && chars(entry.description) <= 155,
        `${entry.key} ${locale}: description is ${chars(entry.description)} characters: ${entry.description}`,
      );
      if (entry.card) assert.ok(entry.description.includes(entry.card), `${entry.key} ${locale}: keeps its approved card text`);
    }
    for (const field of ["title", "description"] as const) {
      const seen = new Map<string, string>();
      for (const entry of entries) {
        const value = entry[field].trim().toLowerCase();
        assert.ok(!seen.has(value), `${locale} ${field}: "${entry.key}" repeats "${seen.get(value)}"`);
        seen.set(value, entry.key);
      }
    }
  }
});

test("share cards: the home's seo.ogImage names the Greek card, both locales' 1200x630 PNGs exist beside it, and neither is the SVG logo", () => {
  const home = readers.getPage("home", "el");
  assert.equal(home?.seo.ogImage, "content/media/og-el.png", "the default locale's card; other locales take the -en twin (ogImageForLocale)");
  const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  for (const locale of ["el", "en"]) {
    const file = join(mediaRoot, `og-${locale}.png`);
    assert.ok(existsSync(file), `og-${locale}.png is next to the example's other media (npm run og:generate)`);
    const bytes = readFileSync(file);
    assert.ok(bytes.subarray(0, 8).equals(PNG), `og-${locale}.png is a PNG`);
    assert.deepEqual([bytes.readUInt32BE(16), bytes.readUInt32BE(20)], [1200, 630], `og-${locale}.png is 1200x630`);
    assert.ok(bytes.length < 200_000, `og-${locale}.png is ${bytes.length} bytes`);
  }
  assert.ok(existsSync(resolve(repoRoot, "scripts", "generate-og-images.mjs")));
  assert.equal(
    JSON.parse(readFileSync(resolve(repoRoot, "package.json"), "utf8")).scripts["og:generate"],
    "tsx scripts/generate-og-images.mjs",
  );
});

/** Only the Restoria repository has the control plane; there `content/content.json` is the template, in a site it is the client's. */
const IN_ENGINE = existsSync(join(repoRoot, "src", "app", "(control-plane)"));

const elMessages = JSON.parse(readFileSync(resolve(repoRoot, "src", "messages", "el.json"), "utf8")) as { cookieSettings: { link: string } };
const enMessages = JSON.parse(readFileSync(resolve(repoRoot, "src", "messages", "en.json"), "utf8")) as { cookieSettings: { link: string } };

/** The documents a new site can start from: the example and, in the engine, the committed template (`content/content.json`). */
const templateDocuments: (readonly [string, Obj])[] = [["the doctor example", raw]];
if (IN_ENGINE) templateDocuments.push(["content/content.json", JSON.parse(readFileSync(join(repoRoot, "content", "content.json"), "utf8")) as Obj]);

const pagesOf = (document: Obj): Obj[] => document.pages as Obj[];

for (const [name, document] of templateDocuments) {
  test(`UXF-39 (UX-001): ${name} stores no copy of the doctor's name or specialty in its hero; they follow the office details`, () => {
    const hero = pagesOf(document)[0].sections as Obj[];
    const props = hero.find((section) => section.type === "doctor-hero")?.props as Obj;
    assert.ok(props, "the home page has the hero");
    assert.ok(!("doctorName" in props), "no doctorName copy in the hero");
    assert.ok(!("specialty" in props), "no specialty copy in the hero");
  });

  test(`UXF-39 (A4-24, A6-02): ${name} privacy text names the forms, the newsletter and the Cloudflare Turnstile check`, () => {
    const privacy = pagesOf(document).find((page) => page.slug === "privacy");
    const legal = (privacy?.sections as Obj[]).find((section) => section.type === "legal");
    const sections = (legal?.props as { sections: { h: { el: string }; p: { el: string; en: string } }[] }).sections;
    const collected = sections.find((entry) => entry.h.el === "Ποια δεδομένα συλλέγουμε");
    assert.ok(collected, "the «what data we collect» section");
    assert.ok(!/δεν περιέχει φόρμες/.test(collected.p.el) && !/no forms/.test(collected.p.en), "it no longer says the site has no forms");
    const everything = JSON.stringify(sections);
    assert.ok(everything.includes("Ο ιστότοπος χρησιμοποιεί τον έλεγχο Cloudflare Turnstile στις φόρμες για προστασία από αυτόματα μηνύματα· ο έλεγχος δεν αποθηκεύει cookies διαφήμισης."));
    assert.ok(everything.includes("The site uses the Cloudflare Turnstile check on its forms to block automated messages; the check stores no advertising cookies."));
    assert.ok(/φόρμα επικοινωνίας/.test(collected.p.el) && /ενημερωτικό δελτίο/.test(collected.p.el), "it names the contact form and the newsletter");
    assert.ok(/contact form/.test(collected.p.en) && /newsletter/.test(collected.p.en));
    assert.ok(everything.includes("το όνομα, το email, το τηλέφωνο (αν το δώσετε) και το μήνυμα"), "the contact form's optional phone is named (el)");
    assert.ok(everything.includes("the name, email, phone (if you give it) and message"), "the contact form's optional phone is named (en)");
  });

  test(`AUD-16 (c-002, c-004, c-005): ${name} privacy and cookies texts state the processors and the keys the engine really stores`, () => {
    type LegalSection = { h: { el: string; en: string }; p: { el: string; en: string } };
    const legalSections = (slug: string): LegalSection[] => {
      const page = pagesOf(document).find((entry) => entry.slug === slug);
      const legal = (page?.sections as Obj[]).find((section) => section.type === "legal");
      return (legal?.props as { sections: LegalSection[] }).sections;
    };
    const cookies = legalSections("cookies");
    const which = cookies.find((entry) => entry.h.el === "Ποια cookies χρησιμοποιούμε");
    assert.ok(which, "the «which cookies we use» section");
    assert.ok(!which.p.el.includes("γλώσσα προτίμησης") && !which.p.en.includes("language preference"), "the engine sets no language cookie");
    const announcementPrefix = announcementDismissKey("x").split(":")[0];
    for (const key of [CONSENT_STORAGE_KEY, CHUNK_RECOVERY_KEY, announcementPrefix]) {
      assert.ok(which.p.el.includes(key), `el names ${key}`);
      assert.ok(which.p.en.includes(key), `en names ${key}`);
    }
    const managing = cookies.find((entry) => entry.h.el === "Διαχείριση cookies");
    assert.ok(managing, "the «managing cookies» section");
    assert.ok(managing.p.el.includes(elMessages.cookieSettings.link), "el names the cookie-settings link");
    assert.ok(managing.p.en.includes(enMessages.cookieSettings.link), "en names the cookie-settings link");
    const privacy = legalSections("privacy");
    for (const language of ["el", "en"] as const) {
      const text = privacy.map((entry) => entry.p[language]).join(" ");
      assert.ok(text.includes("Brevo"), `${language} privacy text names Brevo`);
      assert.ok(text.includes("Cloudflare Web Analytics"), `${language} privacy text names Cloudflare Web Analytics`);
    }
  });

  test(`UXF-39 (A8-20): ${name} names its template pages in sentence case`, () => {
    const labels = pagesOf(document).map((page) => (page.nav as { label: { el: string; en: string } } | undefined)?.label);
    const wanted = [
      { el: "Ο ιατρός", en: "The doctor" },
      { el: "Ο χώρος", en: "The office" },
      { el: "Πολιτική απορρήτου", en: "Privacy policy" },
      { el: "Όροι χρήσης", en: "Terms of use" },
      { el: "Πολιτική cookies", en: "Cookie policy" },
    ];
    for (const label of wanted) assert.ok(labels.some((own) => own?.el === label.el && own.en === label.en), `nav label ${label.el} / ${label.en}`);
    const titleCase = JSON.stringify(document).match(/"(Ο Ιατρός|Σχετικά με τον Ιατρό|Πολιτική Απορρήτου|Όροι Χρήσης|Πολιτική Cookies|Ο Χώρος|Privacy Policy|Terms of Use|Cookie Policy|The Office Space|The Office|Urologist Biography|Urology Services, Athens|Contact and Appointments)"/g);
    assert.equal(titleCase, null, "no title-case page name is left");
    const groups = (document as { site: { header: { groups: { label: { el: string } }[] } } }).site.header.groups;
    assert.ok(groups.some((group) => group.label.el === "Γνωρίστε μας"), "the About group is named «Γνωρίστε μας» (UXF2-B6-E)");
  });

  test(`UXF-39 (A6-05): ${name} itself keeps the mobile bar off: the bar is written when a site is created, not into the template`, () => {
    const site = (document as { site: Record<string, unknown> }).site;
    assert.ok(!("mobileBar" in site));
    assert.deepEqual(createReaders(parseContent(structuredClone(document)), { assertSample: false }).getMobileBar("el"), []);
  });

  test(`UXF2-B6-E (B6-01): ${name} shows no visible text about a domain, and its contact-form text does not ask to "write to us" while the form is off`, () => {
    const visible = JSON.stringify({ pages: document.pages, forms: document.forms });
    assert.ok(!/domain/i.test(visible), "no visible text mentions a domain");
    const contact = pagesOf(document).find((page) => page.slug === "contact");
    const form = (contact?.sections as Obj[]).find((section) => section.type === "contact-form")?.props as {
      intro: { el: string; en: string };
      disabledNotice: { el: string; en: string };
    };
    assert.ok(!form.intro.el.includes("γράψτε μας"));
    assert.equal(form.intro.el, "Για ραντεβού προτιμήστε το DoctorAnytime.");
    assert.equal(form.intro.en, "For appointments, please use DoctorAnytime.");
    assert.equal(form.disabledNotice.el, "Η φόρμα δεν είναι διαθέσιμη αυτή τη στιγμή. Καλέστε μας ή στείλτε μας email.");
    assert.equal(form.disabledNotice.en, "The form is not available at the moment. Please call us or send us an email.");
  });

  test(`UXF2-B6-E (B6-03): ${name} has a booking cta-band on the contact page, right after the contact details`, () => {
    const contact = pagesOf(document).find((page) => page.slug === "contact");
    const sections = contact?.sections as Obj[];
    const detailsIndex = sections.findIndex((section) => section.type === "contact-details");
    const band = sections[detailsIndex + 1];
    assert.equal(band?.type, "cta-band");
    const props = band.props as Obj;
    assert.deepEqual(props.title, { el: "Κλείστε ραντεβού", en: "Book an appointment" });
    assert.deepEqual(props.bookLabel, { el: "Κλείστε ραντεβού", en: "Book an appointment" });
  });

  test(`UXF2-B6-E (B6-05): ${name} message field keeps its safety note as a hint under the label and a short placeholder`, () => {
    const forms = document.forms as { fields: { id: string; hint?: { el: string; en: string }; placeholder?: { el: string; en: string } }[] }[];
    const message = forms[0].fields.find((field) => field.id === "message");
    assert.equal(
      message?.hint?.el,
      "Για ραντεβού ή γενικές ερωτήσεις. Μην περιγράφετε ιατρικά συμπτώματα εδώ. Σε επείγον περιστατικό καλέστε το 166 ή το 112.",
    );
    assert.equal(
      message?.hint?.en,
      "For appointments or general questions. Please do not describe medical symptoms here. In an emergency, call 166 or 112.",
    );
    assert.deepEqual(message?.placeholder, { el: "Το μήνυμά σας", en: "Your message" });
    const parsed = parseContent(structuredClone(document)).forms[0].fields.find((field) => field.id === "message");
    assert.deepEqual(parsed?.hint, message?.hint, "the schema keeps the hint");
  });

  test(`UXF2-B6-E (B6-25): ${name} calls its About menu group «Γνωρίστε μας» / "About us"`, () => {
    const groups = (document as { site: { header: { groups: { key: string; label: { el: string; en: string } }[] } } }).site.header.groups;
    assert.deepEqual(groups.find((group) => group.key === "about")?.label, { el: "Γνωρίστε μας", en: "About us" });
  });

  test(`UXF2-B6-E (B6-26): ${name} turns the photo viewer on for its gallery`, () => {
    const gallery = pagesOf(document).find((page) => page.slug === "gallery");
    const props = (gallery?.sections as Obj[]).find((section) => section.type === "photo-gallery")?.props as Obj;
    assert.equal(props.lightbox, true);
  });

  test(`UXF2-B6-E (B6-28): ${name} sets the body text weight to 400`, () => {
    const body = (document as { theme: { textStyles: { body: { weight: number } } } }).theme.textStyles.body;
    assert.equal(body.weight, 400);
  });
}
