/**
 * Test images for a test publish (plan 35, «Δοκιμαστική δημοσίευση»): where the document lacks a photo the site
 * would show — a service with no photo — the copy that is published gets a neutral placeholder from the engine's
 * own sample media, with the alt text «Δοκιμαστική εικόνα». Only the working copy pushed to the site repository is
 * changed (`publish-checkout.ts`'s `applyTestImages`), never the site's document under `data/sites`, and never in a
 * normal publish.
 *
 * Pure (document in → document and the filled places out), so the checks list the same places in the plan
 * («Δοκιμαστικές εικόνες σε N θέσεις: …») that the publish fills.
 */
import { isRecord } from "../lib/is-record";
import { ui } from "@/lib/ui-text";

/** The engine's neutral placeholder (the doctor example's gallery placeholder), relative to the engine folder. */
export const TEST_IMAGE_SOURCE = ["content", "examples", "doctor", "media", "gallery", "placeholder-1.svg"] as const;
/** Where the published copy holds it: its own folder, so it never replaces one of the site's files. */
export const TEST_IMAGE_REF = "content/media/restoria-test/placeholder.svg";
export const TEST_IMAGE_ALT = { el: "Δοκιμαστική εικόνα", en: "Test image" } as const;

interface FilledDocument {
  readonly document: unknown;
  /** Each filled place, in Greek: «υπηρεσία «slug»». */
  readonly filled: readonly string[];
}

/** A missing photo: no `image` key, `null` or an empty string. */
function lacksImage(service: Record<string, unknown>): boolean {
  return typeof service.image !== "string" || service.image.trim() === "";
}

/** `document` with a test image in every service that has no photo, and where; the input is never changed. */
export function fillTestImages(document: unknown): FilledDocument {
  if (!isRecord(document) || !isRecord(document.practice) || !Array.isArray(document.practice.services)) {
    return { document, filled: [] };
  }
  const filled: string[] = [];
  const services = document.practice.services.map((service: unknown, index: number) => {
    if (!isRecord(service) || !lacksImage(service)) return service;
    const name = typeof service.slug === "string" ? service.slug : String(index + 1);
    filled.push(ui("υπηρεσία «{name}»", { name }));
    return { ...service, image: TEST_IMAGE_REF, imageAlt: { ...TEST_IMAGE_ALT } };
  });
  if (filled.length === 0) return { document, filled };
  return { document: { ...document, practice: { ...document.practice, services } }, filled };
}

/** The plan's line about the filled places, or `null` when there are none. */
export function testImagesSentence(filled: readonly string[]): string | null {
  if (filled.length === 0) return null;
  const list = filled.join(", ");
  if (filled.length === 1) return ui("Δοκιμαστικές εικόνες σε 1 θέση: {list}.", { list });
  return ui("Δοκιμαστικές εικόνες σε {count} θέσεις: {list}.", { count: filled.length, list });
}
