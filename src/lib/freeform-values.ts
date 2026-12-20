import { isFreeFrame } from "@/lib/image-frame";
import { pageLabel } from "@/lib/page-labels";
import type { Localized } from "@/lib/schema";
import { routePath } from "@/lib/seo";
import { isRecord } from "@/lib/is-record";

/*
 * How a freeform element's own props are read (audit 38 FREE-3, FREE-6, link pickers). Shared by the editor
 * (`src/app/admin/freeform-fields.tsx`) and the renderer (its preset, `src/lib/parts/presets/freeform.ts`), so both
 * read the shapes stored before and after these fixes the same way. Pure, so `npm test` pins them.
 */

/**
 * A freeform text, button label or image description as the `{el, en}` pair `LocalizedField` edits. A plain
 * string — what an element stored before it had ΕΛ and EN — is its Greek half, and the English half starts
 * empty, so its EN tab shows the «κενό» dot; until it is translated the English site keeps showing that Greek
 * text, exactly as before (`L()` falls back to `el`).
 */
export function asElementText(value: unknown): Localized {
  if (typeof value === "string") return { el: value, en: "" };
  if (isRecord(value) && typeof value.el === "string" && typeof value.en === "string") return { el: value.el, en: value.en };
  return { el: "", en: "" };
}

/** One gallery picture as the editor's list edits it: its file and its description. */
interface GalleryRow {
  src: string | null;
  alt: Localized;
}

/** The empty row «Προσθήκη: εικόνα» adds. */
export const NEW_GALLERY_ROW: GalleryRow = { src: null, alt: { el: "", en: "" } };

/**
 * A gallery's stored `images` as the list's rows. A plain path — the only shape before the pictures had
 * descriptions (FREE-6) — becomes a row with that file and no description; a row already stored comes back as
 * the same object, so the list keeps its keys (and the keyboard its place) while it is edited.
 */
export function galleryRows(images: unknown): unknown[] {
  if (!Array.isArray(images)) return [];
  return images.map((image) => (typeof image === "string" ? { ...NEW_GALLERY_ROW, src: image } : image));
}

/**
 * One gallery picture as the site draws it, its description already resolved to the page's language
 * (`resolveLocale`): `{src, alt}` from a row, or from an old plain path (no description); `null` for an entry
 * without a file. `free` (`srcFrame: "free"`, «Ελεύθερη») is set only when free, so a row without it reads as before.
 */
export function galleryPicture(image: unknown): { src: string; alt: string; free?: true } | null {
  if (typeof image === "string") return image ? { src: image, alt: "" } : null;
  if (!isRecord(image) || typeof image.src !== "string" || image.src === "") return null;
  return { src: image.src, alt: typeof image.alt === "string" ? image.alt : "", ...(isFreeFrame(image.srcFrame) ? { free: true as const } : {}) };
}

/** A page of the site a button or link can lead to: its address (locale-relative) and its Greek name. */
export interface PageLinkOption {
  value: string;
  label: string;
}

/**
 * The pages a button or link can be pointed at, in the document's order: every enabled page, by its Greek
 * name (`pageLabel`), at its address without the language (`/contact`, `/` for the home page), which the
 * site's locale-aware `Link` completes (`localized-href.ts`).
 */
export function pageLinkOptions(pages: readonly { slug: string; enabled: boolean; nav?: { label?: { el?: string } } | null }[]): PageLinkOption[] {
  return pages.filter((page) => page.enabled).map((page) => ({ value: routePath(page.slug) || "/", label: pageLabel(page) }));
}

/** The picker's choice for «Εξωτερικός σύνδεσμος»: an address typed by hand. */
export const EXTERNAL_LINK = "external";

/** Which choice of the link picker `href` is: the page it names, «—» (`""`) for none, else `EXTERNAL_LINK`. */
export function linkChoice(href: string, options: readonly PageLinkOption[]): string {
  if (href.trim() === "") return "";
  return options.some((option) => option.value === href) ? href : EXTERNAL_LINK;
}

/** The three effect choices of an element (`ElementLayout.animations`), as the renderer reads them. */
interface ElementEffects {
  hover: "none" | "lift" | "glow";
  entrance: "none" | "fade" | "slide-up";
  scroll: "none" | "fade-in";
}

/**
 * The classes of an element's grid cell (audit 38 FREE-2): always `freeform-el`, plus `ff-hover-<choice>` and
 * `ff-enter-<choice>` for a hover and an entrance effect other than «Καμία». `globals.css` draws them, with the
 * movement only for a visitor who has not asked for less motion. An element without effects keeps exactly the
 * one class it always had. The scroll effect is `Reveal`'s, not a class.
 */
export function freeformEffectClasses(effects: ElementEffects): string {
  const classes = ["freeform-el"];
  if (effects.hover !== "none") classes.push(`ff-hover-${effects.hover}`);
  if (effects.entrance !== "none") classes.push(`ff-enter-${effects.entrance}`);
  return classes.join(" ");
}
