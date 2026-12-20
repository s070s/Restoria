import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { ctaKind, ServiceDetail } from "@/components/services/service-detail";
import type { ServicePage } from "@/lib/readers";
import messages from "../messages/el.json";
import enMessages from "../messages/en.json";

// NextIntlClientProvider types `children` as required, but react/no-children-prop forbids it in a props literal, so the
// children go in as createElement's third argument and the props are cast.
const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;

const svc = (over: Partial<ServicePage> = {}): ServicePage => ({
  slug: "cystoscopy",
  path: "/services/cystoscopy",
  name: "Κυστεοσκόπηση",
  description: "Ενδοσκοπικός έλεγχος της ουροδόχου κύστης.",
  paragraphs: [],
  duration: null,
  image: null,
  imageUrl: null,
  imageWidth: null,
  imageHeight: null,
  imageAlt: "",
  placeholderUrl: "/media/services/default.svg",
  seo: { title: undefined, description: undefined },
  ...over,
});
const OTHERS = [
  svc({ slug: "consultation", path: "/services/consultation", name: "Ουρολογική εξέταση", description: "Αρχική εκτίμηση." }),
  svc({ slug: "rezum", path: "/services/rezum", name: "Θεραπεία Rezūm", description: "" }),
];
const props: ComponentProps<typeof ServiceDetail> = {
  service: svc(),
  related: OTHERS,
  homeLabel: "Αρχική",
  indexLabel: "Υπηρεσίες",
  indexHref: "/services",
  durationLabel: null,
  cta: { label: "Ραντεβού", href: "https://www.doctoranytime.gr/d/x" },
  phone: { display: "+30 210 1234567", href: "tel:+302101234567" },
  labels: { breadcrumb: "Διαδρομή πλοήγησης", other: "Άλλες υπηρεσίες", bookTitle: "Κλείστε το ραντεβού σας" },
};
const html = (over: Partial<typeof props> = {}) =>
  renderToStaticMarkup(createElement(NextIntlClientProvider, intl, createElement(ServiceDetail, { ...props, ...over })));
test("«Σε αυτή τη σελίδα» (RS-UI-C15) stands under the lede in place of the contents box, and the sub-headings take its anchors", () => {
  const parts = ["Α", "Β", "Γ"].map((heading) => ({ heading, paragraphs: ["κείμενο"] }));
  const extras = { parts, faq: [], note: null, reviewed: null, labels: { contents: "Περιεχόμενα", faq: "Ερωτήσεις", reviewed: "Έλεγχος" } };
  const entries = [{ id: "service-text-1", text: "Εισαγωγή" }, { id: "service-part-1", text: "Α" }, { id: "service-part-2", text: "Β" }];
  const service = svc({ paragraphs: ["### Εισαγωγή", "λόγια"] });
  const out = html({ service, extras, easyContents: { title: "Σε αυτή τη σελίδα", entries } });
  assert.match(out, /<nav aria-label="Σε αυτή τη σελίδα" [^>]*><p [^>]*>Σε αυτή τη σελίδα<[/]p><ul /);
  for (const { id } of entries) assert.ok(out.includes(`href="#${id}"`), id);
  assert.ok(out.indexOf("<h1") < out.indexOf('aria-label="Σε αυτή τη σελίδα"'));
  assert.ok(!out.includes('aria-label="Περιεχόμενα"'), "the old box is not drawn");
  assert.match(out, /<h2 id="service-text-1" /);
  const off = html({ service, extras });
  assert.ok(off.includes('aria-label="Περιεχόμενα"') && !off.includes("service-text-1"));
});

const count = (s: string, re: RegExp) => (s.match(re) ?? []).length;
const levels = (s: string) => [...s.matchAll(/<h([1-6])[\s>]/g)].map((m) => Number(m[1]));

test("a photo-less service renders the tinted placeholder panel with the pictogram, and one <h1>", () => {
  const out = html();
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.ok(out.includes("Κυστεοσκόπηση") && out.includes("Ενδοσκοπικός έλεγχος"));
  assert.ok(out.includes("aspect-3/2") && out.includes("md:aspect-21/10") && out.includes("rounded-3xl") && out.includes("bg-gold/10"));
  assert.ok(out.includes('src="/media/services/default.svg"') && out.includes("size-24 md:size-32"));
  assert.ok(/<img [^>]*alt=""/.test(out), "the pictogram is decorative");
  // Live test 2026-10-07: the pictogram is the page's first image, so it is its one high-priority image (A18).
  assert.equal(count(out, /<img [^>]*fetchPriority="high"/g), 1);
  assert.ok(/<img [^>]*loading="eager"[^>]*default\.svg|<img [^>]*default\.svg[^>]*loading="eager"/.test(out));
});

test("a photo replaces the panel: eager high-priority image, real alt, no pictogram", () => {
  const out = html({
    service: svc({ image: "content/media/services/cystoscopy.jpg", imageUrl: "/media/services/cystoscopy.jpg", imageWidth: 1600, imageHeight: 900, imageAlt: "Εξεταστήριο" }),
  });
  assert.ok(out.includes('alt="Εξεταστήριο"'));
  assert.ok(out.includes('fetchPriority="high"') && out.includes('loading="eager"'));
  assert.ok(out.includes('sizes="(max-width: 1024px) 100vw, 1024px"'));
  assert.ok(out.includes("/media-optimized/services/cystoscopy-800.webp"), "the pipeline variants are used");
  assert.ok(!out.includes("size-24"), "no pictogram next to a photo");
});

test("no photo and no placeholder art: no hero block at all (no empty box)", () => {
  const out = html({ service: svc({ placeholderUrl: null }) });
  assert.ok(!out.includes("aspect-3/2"));
  assert.equal(count(out, /<h1[\s>]/g), 1);
});

test("the lede is the description; body paragraphs and the duration are optional", () => {
  const bare = html();
  assert.ok(!bare.includes("space-y-6") && !bare.includes("tracking-widest text-gold case-labels"));
  const full = html({ service: svc({ paragraphs: ["Πρώτη παράγραφος.", "Δεύτερη παράγραφος."] }), durationLabel: "30′" });
  assert.equal(count(full, /<p>(?:Πρώτη|Δεύτερη) παράγραφος\.<\/p>/g), 2);
  assert.ok(full.includes("30′"));
  assert.ok(!html({ service: svc({ description: "" }) }).includes("text-lg leading-relaxed"), "an empty description leaves no empty lede");
});

test("heading outline is h1, h2, h3 — never a skipped level", () => {
  assert.deepEqual(levels(html()), [1, 2, 3, 3]);
  assert.deepEqual(levels(html({ related: [] })), [1]);
});

test("breadcrumb with a hub page: home › Υπηρεσίες (a link) › the service (aria-current), plus the back link", () => {
  const out = html(); // indexHref "/services"
  assert.ok(out.includes('<nav aria-label="Διαδρομή πλοήγησης">'));
  assert.ok(out.includes('href="/el"') && out.includes(">Αρχική</a>"));
  assert.ok(out.includes('href="/el/services"') && out.includes(">Υπηρεσίες</a>"), "the middle crumb is a link");
  assert.equal(count(out, /<li[\s>]/g), 3);
  assert.ok(out.includes('<span aria-current="page"'));
  assert.equal(count(out, /aria-current="page"/g), 1);
  assert.equal(count(out, /<svg[^>]*aria-hidden="true"/g), 3, "two crumb chevrons and the back-link arrow are decorative");
  assert.equal(count(out, /<h1[\s>]/g), 1);
});

test("breadcrumb WITHOUT a hub page (indexHref null): the middle crumb is plain text, not a link; no back link; still one h1", () => {
  const out = html({ indexHref: null });
  assert.ok(!out.includes('href="/el/services"') && !out.includes('href="/services"'), "nothing links to a /services page that does not exist");
  assert.equal(count(out, /<li[\s>]/g), 3, "home, the group label, the service");
  const nav = out.slice(out.indexOf("<nav"), out.indexOf("</nav>"));
  assert.equal(count(nav, /<a[\s>]/g), 1, "only the home crumb is a link");
  assert.ok(/<span class="inline-flex min-h-6 items-center">Υπηρεσίες<\/span>/.test(nav), "the group label is plain text");
  assert.ok(out.includes('<span aria-current="page"') && count(out, /aria-current="page"/g) === 1);
  assert.equal(count(out, /<svg[^>]*aria-hidden="true"/g), 2, "two chevrons, and no back-link arrow");
  assert.ok(out.includes('class="kicker">Υπηρεσίες</p>'), "the kicker keeps the label");
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.deepEqual(levels(out), [1, 2, 3, 3], "the outline is unchanged");
});

test("booking panel: an https CTA opens a new tab safely, an internal one keeps the locale prefix, tel: stays a plain link", () => {
  const external = html();
  assert.ok(external.includes('href="https://www.doctoranytime.gr/d/x" target="_blank" rel="noopener noreferrer"'));
  assert.ok(external.includes("Κλείστε το ραντεβού σας") && external.includes('href="tel:+302101234567"'));
  assert.ok(external.includes('Ραντεβού<span class="sr-only"> (ανοίγει σε νέα καρτέλα)</span></a>'), "the external booking button says it opens a new tab (UXF-37 review M2)");
  const internal = html({ cta: { label: "Επικοινωνία", href: "/contact" } });
  assert.ok(internal.includes('href="/el/contact"') && !internal.includes('href="/contact"'));
  const tel = html({ cta: { label: "Κλήση", href: "tel:+302101234567" }, phone: null });
  assert.ok(tel.includes('href="tel:+302101234567"') && !tel.includes('target="_blank"'));
  assert.deepEqual(["https://x.gr/a", "HTTP://x.gr", "/contact", "//evil.example", "tel:+30", "mailto:a@b.gr", "#book", ""].map(ctaKind),
    ["external", "external", "internal", "plain", "plain", "plain", "plain", "plain"]);
});

test("no CTA and no phone: no booking panel; only the phone: the panel with one button", () => {
  assert.ok(!html({ cta: null, phone: null }).includes("Κλείστε το ραντεβού σας"));
  const phoneOnly = html({ cta: null });
  assert.ok(phoneOnly.includes("Κλείστε το ραντεβού σας") && count(phoneOnly, /data-slot="button"/g) === 1);
});

test("the CTA buttons may wrap: a long label must not overflow a 360 px screen", () => {
  const out = html({ cta: { label: "Κλείστε ραντεβού στο DoctorAnytime", href: "https://x.gr/a" } });
  assert.ok(out.includes("whitespace-normal") && out.includes("h-auto min-h-12"));
});

test("other services: links to their pages, the description is optional; the hero and the h1 are not inside a Reveal", () => {
  const out = html();
  assert.ok(out.includes('href="/el/services/consultation"') && out.includes('href="/el/services/rezum"'));
  assert.ok(out.includes('aria-labelledby="related-services"') && out.includes('id="related-services"'));
  assert.equal(count(out, /line-clamp-2/g), 1, "the empty description of the second card renders no paragraph");
  const above = out.slice(0, out.indexOf("related-services"));
  assert.ok(!/opacity:0/.test(above), "the LCP block is visible in the static HTML");
});

// ---------------------------------------------------------------------------------------------------------------
// Plan 36 WP3: the procedure-page fields (`extras`)

const LABELS = { contents: "Περιεχόμενα", faq: "Συχνές ερωτήσεις", reviewed: "Τελευταίος έλεγχος" };
const NO_EXTRAS = { parts: [], faq: [], note: null, reviewed: null, labels: LABELS };
const PARTS = [
  { heading: "Σε ποιους απευθύνεται", paragraphs: ["Σε άνδρες και γυναίκες."] },
  { heading: "Πώς γίνεται", paragraphs: ["Με τοπική αναισθησία.", "Διαρκεί λίγα λεπτά."] },
  { heading: "Προετοιμασία", paragraphs: ["Καμία ιδιαίτερη."] },
];
const FULL = {
  parts: PARTS,
  faq: [{ q: "Πονάει;", paragraphs: ["Ελάχιστα."], group: null }],
  note: "Οι πληροφορίες δεν αντικαθιστούν την ιατρική εξέταση.",
  reviewed: { iso: "2026-10-04", date: "4 Οκτωβρίου 2026" },
  labels: LABELS,
};

test("extras with nothing in them render exactly as no extras at all", () => {
  assert.equal(html({ extras: NO_EXTRAS }), html());
  assert.equal(html({ extras: NO_EXTRAS, related: [], indexHref: null }), html({ related: [], indexHref: null }));
});

test("every field: contents, titled parts, questions, the reviewed date and the note, under one h1", () => {
  const out = html({ extras: FULL, service: svc({ paragraphs: ["Εισαγωγή."] }) });
  assert.equal(count(out, /<h1[\s>]/g), 1);
  assert.deepEqual(levels(out), [1, 2, 2, 2, 2, 2, 3, 3], "three parts, the questions and the other services are h2");
  assert.ok(out.includes('<nav aria-label="Περιεχόμενα"'));
  for (const index of [1, 2, 3]) {
    assert.ok(out.includes(`href="#service-part-${index}"`) && out.includes(`id="service-part-${index}"`), `part ${index}`);
  }
  assert.ok(out.includes(">Σε ποιους απευθύνεται</h2>") && out.includes("<p>Διαρκεί λίγα λεπτά.</p>"));
  assert.ok(out.indexOf("Εισαγωγή.") < out.indexOf('id="service-part-1"'), "the long text comes before the titled parts");
  assert.ok(out.indexOf("Περιεχόμενα") < out.indexOf("Εισαγωγή."), "the contents come before the text");
  assert.equal(count(out, /<details[\s>]/g), 1);
  assert.ok(/<summary[^>]*>Πονάει;/.test(out) && out.includes("Ελάχιστα."));
  assert.ok(out.includes('<section aria-labelledby="service-faq"') && out.includes('id="service-faq"'));
  assert.match(out, /<p class="mt-10 text-sm text-muted-foreground">Τελευταίος έλεγχος(?:<!-- -->)?: <time dateTime="2026-10-04">4 Οκτωβρίου 2026<\/time><\/p>/);
  const note = out.indexOf("Οι πληροφορίες δεν αντικαθιστούν");
  assert.ok(note > out.indexOf("Κλείστε το ραντεβού σας"), "the note sits under the booking panel");
  assert.ok(note < out.indexOf("related-services"), "and above the other services");
});

test("a table of contents only from three titled parts; an untitled part has no h2 and no contents entry", () => {
  const two = html({ extras: { ...NO_EXTRAS, parts: PARTS.slice(0, 2) } });
  assert.ok(!two.includes('aria-label="Περιεχόμενα"') && two.includes('id="service-part-2"'));
  const untitled = html({ extras: { ...NO_EXTRAS, parts: [...PARTS.slice(0, 2), { heading: "", paragraphs: ["Χωρίς τίτλο."] }] } });
  assert.ok(!untitled.includes('aria-label="Περιεχόμενα"'), "two titled parts are not enough");
  assert.ok(untitled.includes("<p>Χωρίς τίτλο.</p>") && untitled.includes('id="service-part-3"'));
  assert.deepEqual(levels(untitled), [1, 2, 2, 2, 3, 3]);
});

test("each extra is independent: only the note, only the date, only the questions", () => {
  const noteOnly = html({ extras: { ...NO_EXTRAS, note: "Σημείωση." }, cta: null, phone: null });
  assert.ok(noteOnly.includes('<p class="mt-8 text-sm text-muted-foreground">Σημείωση.</p>'));
  const dateOnly = html({ extras: { ...NO_EXTRAS, reviewed: FULL.reviewed } });
  assert.ok(dateOnly.includes("<time") && !dateOnly.includes("<details"));
  const faqOnly = html({ extras: { ...NO_EXTRAS, faq: FULL.faq } });
  assert.ok(faqOnly.includes("<details") && !faqOnly.includes("<time") && !faqOnly.includes("service-part-"));
});

test("UXF2-B6-D (B6-09): the duration reads «30 λεπτά» / «30 min», words a screen reader says, not a bare prime mark", () => {
  const label = (locale: "el" | "en", catalogue: typeof messages, minutes = 30) => createTranslator({ locale, messages: catalogue, namespace: "services" })("duration", { minutes });
  assert.equal(label("el", messages), "30 λεπτά");
  assert.equal(label("en", enMessages), "30 min");
  // UXF2-B6-D review (R9): one minute is «1 λεπτό», not «1 λεπτά»; a long duration keeps its plain digits.
  assert.equal(label("el", messages, 1), "1 λεπτό");
  assert.equal(label("el", messages, 120), "120 λεπτά");
  assert.equal(label("en", enMessages, 1), "1 min");
  const out = html({ durationLabel: label("el", messages) });
  assert.ok(out.includes(">30 λεπτά</p>"), "the label is printed as the page's duration line");
});
