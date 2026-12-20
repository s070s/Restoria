/**
 * The blurred copy of a photo of a local site (DRK1112, RS-HERO-BLUR-BG): the editor's route
 * `POST /restoria/sites/<slug>/api/media/blur` and the quick-start file's `practice.heroBlur` both make it here.
 * `hero-blur.ts` holds the picture work (sharp, the sizes, the file name); this module reads the photo from the site's
 * media and writes the copy back, and settles the top section's three props after the photo or the strength changed.
 */
import { HERO_BACKGROUND_BLUR_PROP, HERO_BACKGROUND_SOURCE_PROP, resolveHeroBlur } from "@/lib/doctor-hero";
import type { MediaLibraryEntry } from "@/lib/media-library";
import { ui } from "@/lib/ui-text";
import { isPhotoBytes } from "./client-form";
import { blurredCopy, heroBlurPath, type HeroBlurLevel } from "./hero-blur";
import { propsOf, sectionsOfType, type Doc } from "./quickstart-smart";
import { QUICKSTART_LIMITS } from "./quickstart-types";
import { SiteError } from "./site-error";
import { readSiteMediaFile, replaceSiteMedia } from "./sites";

/** What a blur makes: the path of the copy (a `content/media/hero/…` file) and the site's media list with it. */
interface BlurResult {
  path: string;
  media: MediaLibraryEntry[];
}

const unreadablePhoto = () => new SiteError("invalid_media", 400, ui("Η φωτογραφία δεν διαβάζεται, οπότε δεν μπορεί να θολώσει. Δοκιμάστε μια άλλη."));

/**
 * The copy of `source` (a `content/media/…` photo of the site) at `level`, written into the site's media. The photo is
 * checked before `sharp` works on it, with the bounds of the file import: at most `QUICKSTART_LIMITS.maxPhotoBytes`
 * bytes, the first bytes of a JPEG, PNG or WebP, and at most `QUICKSTART_LIMITS.maxImagePixels` pixels.
 */
export async function blurSitePhoto(slug: string, source: string, level: HeroBlurLevel): Promise<BlurResult> {
  const target = heroBlurPath(source, level);
  if (target === null) {
    throw new SiteError("invalid_media", 400, ui("Αυτό το αρχείο δεν μπορεί να θολώσει: διαλέξτε μια φωτογραφία JPG, PNG ή WebP από τα «Πολυμέσα»."));
  }
  const photo = readSiteMediaFile(slug, source);
  if (photo === null) throw new SiteError("not_found", 404, ui("Η φωτογραφία δεν βρέθηκε στα «Πολυμέσα» του ιστότοπου."));
  if (photo.byteLength > QUICKSTART_LIMITS.maxPhotoBytes || !isPhotoBytes(photo)) throw unreadablePhoto();
  let copy: Buffer;
  try {
    copy = await blurredCopy(photo, level, QUICKSTART_LIMITS.maxImagePixels);
  } catch {
    throw unreadablePhoto();
  }
  return { path: target, media: replaceSiteMedia(slug, target, copy) };
}

/** Gives the section's sharp photo back and drops the strength and the source: the section claims no blur it does not show. */
function dropBlur(props: Doc): void {
  const kept = props[HERO_BACKGROUND_SOURCE_PROP];
  if (typeof kept === "string" && kept !== "") props.background = kept;
  delete props[HERO_BACKGROUND_SOURCE_PROP];
  delete props[HERO_BACKGROUND_BLUR_PROP];
}

/** `dropBlur` for every top section of `content`, in place: a blur that could not be made is not claimed. */
export function dropHeroBlur(content: Doc): void {
  for (const { section } of sectionsOfType(content, "doctor-hero")) dropBlur(propsOf(section));
}

/**
 * Makes the top sections' background match their `backgroundBlur`, after a quick-start file set the photo, the strength or
 * both (the file cannot hold the copy itself): a strength writes the copy of the section's source photo and points
 * `background` at it; `none` points `background` back at the source photo. A section whose strength is already
 * `none`, or whose photo is gone, is left as it is. `content` is changed in place; the paths of the copies this call
 * newly created (not one that was there already: another revision may use it) are returned, for a caller that has to
 * take them back when its save fails. A copy that cannot be made throws, unless `onFailure` is given: then that
 * section drops its strength (the sharp photo is drawn), `onFailure` hears the error, and the other sections go on.
 */
export async function settleHeroBlur(slug: string, content: Doc, onFailure?: (error: unknown) => void): Promise<string[]> {
  const written: string[] = [];
  for (const { section } of sectionsOfType(content, "doctor-hero")) {
    const props = propsOf(section);
    const level = resolveHeroBlur(props[HERO_BACKGROUND_BLUR_PROP]);
    const background = typeof props.background === "string" ? props.background : "";
    const kept = props[HERO_BACKGROUND_SOURCE_PROP];
    const source = typeof kept === "string" && kept !== "" ? kept : background;
    // No photo drawn: a strength and a source have nothing to describe.
    if (background === "") {
      delete props[HERO_BACKGROUND_SOURCE_PROP];
      delete props[HERO_BACKGROUND_BLUR_PROP];
      continue;
    }
    if (level === "none") {
      if (HERO_BACKGROUND_SOURCE_PROP in props) props.background = source;
      delete props[HERO_BACKGROUND_SOURCE_PROP];
      delete props[HERO_BACKGROUND_BLUR_PROP];
      continue;
    }
    // Already pointing at the copy of this photo at this strength: nothing to make.
    if (background === heroBlurPath(source, level) && props[HERO_BACKGROUND_SOURCE_PROP] === source) continue;
    const target = heroBlurPath(source, level);
    const isNew = target !== null && readSiteMediaFile(slug, target) === null;
    try {
      const copy = await blurSitePhoto(slug, source, level);
      if (isNew) written.push(copy.path);
      props.background = copy.path;
      props[HERO_BACKGROUND_SOURCE_PROP] = source;
    } catch (err) {
      if (onFailure === undefined) throw err;
      props.background = source;
      dropBlur(props);
      onFailure(err);
    }
  }
  return written;
}
