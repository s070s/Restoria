import assert from "node:assert/strict";
import { test } from "node:test";
import { Children, type ReactElement, type ReactNode } from "react";
import { PostGrid } from "@/components/blog/post-grid";
import { ServiceDetail } from "@/components/services/service-detail";
import { Reveal } from "@/components/shared/reveal";
import { credentialsPreset } from "@/lib/parts/presets/credentials";
import { reviewsStripPreset } from "@/lib/parts/presets/reviews-strip";
import { servicesPreset, type ServiceCard } from "@/lib/parts/presets/services";
import type { ServicePage } from "@/lib/readers";
import { MAX_STAGGER_SECONDS, staggerDelay } from "@/lib/reveal-delay";

test("staggerDelay (ENGINE2-05): the step per position, never more than the cap, so item 40 does not wait 4 s", () => {
  assert.equal(MAX_STAGGER_SECONDS, 0.5);
  assert.equal(staggerDelay(0, 0.1), 0);
  assert.equal(staggerDelay(3, 0.1), 0.1 * 3, "the early items keep today's delay");
  assert.equal(staggerDelay(5, 0.1), 0.5, "a blog row of six keeps today's delays");
  assert.equal(staggerDelay(6, 0.08), 0.08 * 6, "a credentials list up to seven keeps today's delays");
  assert.equal(staggerDelay(40, 0.1), 0.5);
  assert.equal(staggerDelay(40, 0.08), 0.5);
});

/** The first `<Reveal>` elements under `node` (not inside another Reveal), in order. */
function revealsIn(node: ReactNode): Array<ReactElement<{ delay?: number }>> {
  const found: Array<ReactElement<{ delay?: number }>> = [];
  for (const child of Children.toArray(node)) {
    const element = child as ReactElement<{ children?: ReactNode; delay?: number }>;
    if (element.type === Reveal) found.push(element);
    else if (element.props && typeof element.props === "object") found.push(...revealsIn(element.props.children));
  }
  return found;
}

test("PostGrid (real consumer): the 8th card of a blog fades in after 0.5 s, not 0.7 s", () => {
  const posts = Array.from({ length: 8 }, (_, index) => ({
    slug: `post-${index}`,
    title: { el: `Άρθρο ${index}`, en: `Post ${index}` },
    excerpt: { el: "Περίληψη", en: "Summary" },
    coverImage: null,
    tags: [],
    categories: [],
    status: "published" as const,
    publishedAt: "2026-01-01",
    updatedAt: "2026-01-01",
  }));
  const grid = PostGrid({ posts, covers: {}, locale: "el", emptyMessage: "", readMoreLabel: "Διαβάστε" });
  const delays = revealsIn(grid).map((reveal) => reveal.props.delay);
  assert.equal(delays.length, 8);
  assert.equal(delays[5], 0.5, "a row of six keeps today's delays");
  assert.equal(delays[7], 0.5, "the 8th is capped");
});

test("credentialsPreset (real producer): the 8th qualification of the timeline fades in after 0.5 s, the 7th keeps its 0.48 s", () => {
  const credentials = Array.from({ length: 8 }, (_, index) => ({ title: `Τίτλος ${index}`, year: 2000 + index, institution: null }));
  const preset = credentialsPreset({
    credentials: credentials as never,
    registrationNo: null,
    spoken: [],
    layout: "timeline",
    tone: "default" as never,
    size: null,
    messages: { kicker: "Σπουδές", title: "Τίτλοι" },
  });
  assert.ok(preset);
  const delayOf = (index: number) => (preset.recipes[`credentials-${index}`] as { delay?: number }).delay;
  assert.equal(delayOf(0), 0);
  assert.equal(delayOf(6), 0.08 * 6, "up to seven entries keep today's delays");
  assert.equal(delayOf(7), 0.5);
});

/** RES-ENG-03: the three remaining lists, through their real producers, stop growing at the cap too. */
test("servicesPreset (real producer): the 25th service card fades in after 0.5 s; the first three keep 0, 0.04 and 0.08 s", () => {
  const services: ServiceCard[] = Array.from({ length: 25 }, (_, index) => ({
    slug: `s-${index}`,
    name: `Υπηρεσία ${index}`,
    description: "Περιγραφή",
    duration: null,
    iconSrc: null,
  }));
  const messages = { kicker: "Υπηρεσίες", learnMore: "Περισσότερα", fullPage: "Σελίδα", allServices: "Όλες", duration: () => "", fullPageLabel: () => "" };
  const preset = servicesPreset({ services, layout: "grid" as never, phoneLayout: "cards" as never, accordionName: "a", messages });
  assert.ok(preset);
  const delayOf = (index: number) => (preset.recipes[`services-cards-${index}-reveal`] as { delay?: number }).delay;
  assert.deepEqual([delayOf(0), delayOf(1), delayOf(2)], [0, 0.04, 0.04 * 2]);
  assert.equal(delayOf(12), 0.04 * 12);
  assert.equal(delayOf(13), 0.5);
  assert.equal(delayOf(24), 0.5, "not 0.96 s");
});

test("reviewsStripPreset (real producer): the 12th quote of the grid fades in after 0.5 s, the first five keep their delays", () => {
  const testimonials = Array.from({ length: 12 }, (_, index) => ({ quote: `Σχόλιο ${index}`, author: `Ασθενής ${index}` }));
  const preset = reviewsStripPreset({
    locale: "el",
    rating: null,
    testimonials: testimonials as never,
    presence: {} as never,
    reviewsRoutable: false,
    limit: 12,
    rhythm: "classic",
    layout: "grid",
    tone: "plain",
    size: null,
    words: {
      kicker: "Κριτικές",
      carousel: {} as never,
      goToPage: (n) => `Σελίδα ${n}`,
      moreReviews: "",
    quote: { more: "Περισσότερα", less: "Λιγότερα", open: "«", close: "»" },
      platformName: () => "Google",
      starsLabel: (score) => `${score} στα 5`,
      ratingLabel: (score, count) => `${score} στα 5, ${count}`,
      sourceLink: (source, author) => `${source}, ${author}`,
      sourceProfile: (source) => source,
    },
  });
  assert.ok(preset);
  const delayOf = (index: number) => (preset.recipes[`reviews-quote-${index}-reveal`] as { delay?: number }).delay;
  assert.deepEqual([delayOf(0), delayOf(1), delayOf(2), delayOf(3), delayOf(4)], [0, 0.12, 0.12 * 2, 0.12 * 3, 0.12 * 4]);
  assert.equal(delayOf(5), 0.5);
  assert.equal(delayOf(11), 0.5, "not 1.32 s");
});

test("ServiceDetail (real consumer): the 8th related service fades in after 0.5 s; the first three keep 0, 0.08 and 0.16 s", () => {
  const page = (index: number): ServicePage => ({
    slug: `other-${index}`,
    path: `/services/other-${index}`,
    name: `Άλλη ${index}`,
    description: "",
    paragraphs: [],
    duration: null,
    image: null,
    imageUrl: null,
    imageWidth: null,
    imageHeight: null,
    imageAlt: "",
    placeholderUrl: null,
    seo: { title: undefined, description: undefined },
  });
  const detail = ServiceDetail({
    service: page(100),
    related: Array.from({ length: 8 }, (_, index) => page(index)),
    homeLabel: "Αρχική",
    indexLabel: "Υπηρεσίες",
    indexHref: "/services",
    durationLabel: null,
    cta: null,
    phone: null,
    labels: { breadcrumb: "Διαδρομή", other: "Άλλες υπηρεσίες", bookTitle: "Κλείστε" },
  });
  const delays = revealsIn(detail).map((reveal) => reveal.props.delay);
  assert.deepEqual(delays.slice(0, 3), [0, 0.08, 0.08 * 2]);
  assert.equal(delays.at(-1), 0.5);
  assert.equal(delays.length, 8, "only the related cards sit in a Reveal");
});
