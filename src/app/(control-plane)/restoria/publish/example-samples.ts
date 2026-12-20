/**
 * The example doctor's made-up figures and texts that no web address, name or phone number gives away (plan 62 H2):
 * its rating (4,9 from 87 reviews), its featured reviews and its two services. A site made from the example (an older
 * one, or a prospect's sample) that still carries them would show invented reviews to real patients, so the
 * pre-publish check `example_details` finds them. Pure: the checks pass the raw documents.
 *
 * Each rule asks for a whole match, never a single common word: a real rating is not exactly 4,9 from exactly 87
 * reviews, a real review is not word for word an example review, and a real service is not an example service with the
 * same name and the same description.
 */
import { resolveHeroLayout } from "@/lib/doctor-hero";
import { matchKey } from "@/lib/starter-copy";
import { exampleHeroBackgrounds } from "../lib/split-hero-background";
import { isRecord } from "../lib/is-record";
import type { PathPart } from "./field-places";

/** The example's aggregate rating. */
interface ExampleRating {
  readonly average: number;
  readonly count: number;
  readonly asOf: string;
}

/** An example review: its text, and its author with the date it was written. */
interface ExampleReview {
  readonly text: string;
  readonly author: string;
  readonly date: string;
}

/** An example service by its Greek name and Greek description. */
interface ExampleService {
  readonly name: string;
  readonly description: string;
}

interface ExampleSampleMarkers {
  readonly ratings: readonly ExampleRating[];
  readonly reviews: readonly ExampleReview[];
  readonly services: readonly ExampleService[];
}

/** A text compared without accents, case or surrounding spaces; `""` for anything that is not text. */
function keyOf(value: unknown): string {
  return typeof value === "string" ? matchKey(value.trim()) : "";
}

function greekKey(value: unknown): string {
  return isRecord(value) ? keyOf(value.el) : "";
}

function listOf(value: unknown): Record<string, unknown>[] {
  return Array.isArray(value) ? value.filter(isRecord) : [];
}

function ratingOf(example: Record<string, unknown>): ExampleRating[] {
  const rating = example.rating;
  if (!isRecord(rating) || typeof rating.average !== "number" || typeof rating.count !== "number") return [];
  return [{ average: rating.average, count: rating.count, asOf: typeof rating.asOf === "string" ? rating.asOf : "" }];
}

function reviewsOf(example: Record<string, unknown>): ExampleReview[] {
  const rating = isRecord(example.rating) ? example.rating : {};
  return listOf(rating.featuredReviews).map((review) => ({ text: keyOf(review.text), author: keyOf(review.author), date: keyOf(review.originalDate) }));
}

function servicesOf(example: Record<string, unknown>): ExampleService[] {
  const practice = isRecord(example.practice) ? example.practice : {};
  return listOf(practice.services).map((service) => ({ name: greekKey(service.name), description: greekKey(service.description) }));
}

/** What the example documents say about their rating, featured reviews and services. */
export function exampleSampleMarkers(examples: readonly unknown[]): ExampleSampleMarkers {
  const records = examples.filter(isRecord);
  return {
    ratings: records.flatMap(ratingOf),
    reviews: records.flatMap(reviewsOf).filter((review) => review.text !== ""),
    services: records.flatMap(servicesOf).filter((service) => service.name !== "" && service.description !== ""),
  };
}

/** The rating's fields when the figure is exactly an example's: average and count, and the date when it too matches. */
function ratingPaths(raw: Record<string, unknown>, markers: ExampleSampleMarkers): PathPart[][] {
  const rating = raw.rating;
  if (!isRecord(rating)) return [];
  const match = markers.ratings.find((example) => example.average === rating.average && example.count === rating.count);
  if (!match) return [];
  const paths: PathPart[][] = [["rating", "average"], ["rating", "count"]];
  if (match.asOf !== "" && rating.asOf === match.asOf) paths.push(["rating", "asOf"]);
  return paths;
}

/** Whether a featured review is an example's: the same text, or the same author on the same date. */
function isExampleReview(review: Record<string, unknown>, markers: ExampleSampleMarkers): boolean {
  const text = keyOf(review.text);
  const author = keyOf(review.author);
  const date = keyOf(review.originalDate);
  return markers.reviews.some((example) => (text !== "" && text === example.text) || (author !== "" && author === example.author && date === example.date));
}

/** The rows of `rating.featuredReviews` that are an example's. */
function reviewPaths(raw: Record<string, unknown>, markers: ExampleSampleMarkers): PathPart[][] {
  const rating = isRecord(raw.rating) ? raw.rating : {};
  const paths: PathPart[][] = [];
  const reviews = Array.isArray(rating.featuredReviews) ? rating.featuredReviews : [];
  reviews.forEach((review, index) => {
    if (isRecord(review) && isExampleReview(review, markers)) paths.push(["rating", "featuredReviews", index]);
  });
  return paths;
}

/** The services that are an example's, whole: the same Greek name and the same Greek description (the path names the service by its name). */
function servicePaths(raw: Record<string, unknown>, markers: ExampleSampleMarkers): PathPart[][] {
  const practice = isRecord(raw.practice) ? raw.practice : {};
  const paths: PathPart[][] = [];
  const services = Array.isArray(practice.services) ? practice.services : [];
  services.forEach((service, index) => {
    if (!isRecord(service)) return;
    const name = greekKey(service.name);
    const description = greekKey(service.description);
    if (markers.services.some((example) => example.name === name && example.description === description)) paths.push(["practice", "services", index, "name"]);
  });
  return paths;
}

/** The places in `raw` that still hold the example's rating, featured reviews or services. */
export function exampleSamplePaths(raw: unknown, markers: ExampleSampleMarkers): PathPart[][] {
  if (!isRecord(raw)) return [];
  return [...ratingPaths(raw, markers), ...reviewPaths(raw, markers), ...servicePaths(raw, markers)];
}

/**
 * The «Φωτογραφία φόντου» of every split doctor hero on a page that still holds the example's stock photo (RS-HERO-SPLIT-BG): a site
 * made before split drew its background may store it there, and an engine upgrade would suddenly show it.
 */
export function splitStockBackgroundPaths(raw: unknown, examples: readonly unknown[]): PathPart[][] {
  const stockPhotos = exampleHeroBackgrounds(examples);
  const pages = isRecord(raw) && Array.isArray(raw.pages) ? raw.pages : [];
  const paths: PathPart[][] = [];
  pages.forEach((page, pageIndex) => {
    const sections = isRecord(page) && Array.isArray(page.sections) ? page.sections : [];
    sections.forEach((section, sectionIndex) => {
      if (!isRecord(section) || section.type !== "doctor-hero" || !isRecord(section.props)) return;
      const { background, layout } = section.props;
      if (resolveHeroLayout(layout) === "split" && typeof background === "string" && stockPhotos.includes(background)) {
        paths.push(["pages", pageIndex, "sections", sectionIndex, "props", "background"]);
      }
    });
  });
  return paths;
}
