import assert from "node:assert/strict";
import { test } from "node:test";
import { buildBlogPostJsonLd, type BlogPostJsonLdInput } from "@/lib/blog-structured-data";
import { buildBusinessJsonLd, businessNodeId, type BusinessFacts } from "@/lib/structured-data";

/** Audit 14 (AUD-14-a-002): a blog post's BlogPosting, with only the values the post holds. */

const BUSINESS_URL = "https://dr-example.gr/el";
const PUBLISHER_ID = businessNodeId(BUSINESS_URL, "doctor");

const FACTS: BusinessFacts = {
  vertical: "doctor",
  url: BUSINESS_URL,
  locale: "el",
  name: "Test Business",
  telephone: "+30 210 1234567",
  address: { street: "Odos 1", zip: "16345", area: "Ilioupoli", city: "Athens", full: "Odos 1, Ilioupoli" },
  coords: { lat: 37.9, lng: 23.7 },
  hours: [],
  image: "https://dr-example.gr/logo.png",
  sameAs: [],
};

const INPUT: BlogPostJsonLdInput = {
  serverUrl: "https://dr-example.gr",
  locale: "el",
  path: "/blog/first-post",
  headline: "Το πρώτο άρθρο",
  description: "Μια σύντομη περιγραφή.",
  datePublished: "2026-03-01",
  dateModified: "2026-03-05",
  image: "https://dr-example.gr/media/cover.jpg",
  publisherId: PUBLISHER_ID,
};

test("a post with a cover and both dates gives the full BlogPosting", () => {
  assert.deepEqual(buildBlogPostJsonLd(INPUT), {
    "@context": "https://schema.org",
    "@type": "BlogPosting",
    "@id": "https://dr-example.gr/el/blog/first-post#article",
    headline: "Το πρώτο άρθρο",
    url: "https://dr-example.gr/el/blog/first-post",
    mainEntityOfPage: "https://dr-example.gr/el/blog/first-post",
    inLanguage: "el",
    description: "Μια σύντομη περιγραφή.",
    datePublished: "2026-03-01",
    dateModified: "2026-03-05",
    image: "https://dr-example.gr/media/cover.jpg",
    author: { "@id": PUBLISHER_ID },
    publisher: { "@id": PUBLISHER_ID },
  });
});

test("without a cover or a publish date those keys are absent", () => {
  const data = buildBlogPostJsonLd({ ...INPUT, image: null, datePublished: null });
  assert.equal("image" in data, false);
  assert.equal("datePublished" in data, false);
  assert.equal(data.dateModified, "2026-03-05");
});

test("an empty excerpt gives no description", () => {
  assert.equal("description" in buildBlogPostJsonLd({ ...INPUT, description: "  " }), false);
});

test("the publisher id equals the id the business node gets for the same URL and vertical", () => {
  const node = buildBusinessJsonLd(FACTS)["@graph"][0];
  assert.equal(PUBLISHER_ID, node["@id"]);
});
