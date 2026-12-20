import type { CtaBandLayout } from "@/lib/cta-band";
import type { RowPhoto } from "@/lib/row-photo";
import type { SiteActions } from "@/lib/site-actions";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  CTA_BAND_ACTIONS_CLASS,
  CTA_BAND_BUTTON_CLASS,
  CTA_BAND_INNER_CLASS,
  CTA_BAND_TEXT_CLASS,
  CTA_BAND_TITLE_CLASS,
  CTA_PHOTO_ACTIONS_CLASS,
  CTA_PHOTO_CARD_CLASS,
  CTA_PHOTO_IMAGE_CLASS,
  CTA_PHOTO_IMAGE_SIZES,
  CTA_PHOTO_OUTER_CLASS,
  CTA_PHOTO_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox } from "./inline-parts";
import { photoFadeLayer, type RecipeMap } from "./shared";

/*
 * `cta-band` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): the same props the section reads, drawn by
 * the part renderer byte for byte like the band's old markup (`parts-equivalence.test.ts` proves it). `CtaBand`
 * draws the site's bands from it.
 */

/** What the section reads: its props, the site's actions, and its `ctaBand.*` messages (read once by the caller). */
export interface CtaBandInput {
  title?: string;
  text?: string;
  callLabel?: string;
  bookLabel?: string;
  tone: SectionTone;
  actions: Pick<SiteActions, "call" | "book">;
  messages: { title: string; book: string; call: string };
  /** «Φωτογραφία με φράση» (RS-UI-V04), with its photo; without one the band keeps its present look. */
  layout?: CtaBandLayout;
  photo?: RowPhoto | null;
}

/** The band's buttons: book (the header's link, else DoctorAnytime) then call, each only when the site has it. */
function actionButtons({ actions, bookLabel, callLabel, messages }: CtaBandInput): Part[] {
  const buttons: Part[] = [];
  if (actions.book) {
    const label = bookLabel || actions.book.label || messages.book;
    buttons.push({ id: "cta-book", kind: "button", props: { label, target: { type: "action", action: "book" }, icon: "lucide:calendar-days" } });
  }
  if (actions.call) {
    const label = callLabel || messages.call;
    buttons.push({ id: "cta-call", kind: "button", props: { label, target: { type: "action", action: "call" }, look: "outline", icon: "lucide:phone" } });
  }
  return buttons;
}

/** The photo look's one button: the band's first (booking, else the call), drawn as the primary one so it reads on the fade. */
function photoButtonBox(input: CtaBandInput, recipes: RecipeMap): Part | null {
  const [first] = actionButtons(input);
  if (!first) return null;
  const props: Record<string, unknown> = { ...first.props };
  delete props.look;
  recipes[first.id] = CTA_BAND_BUTTON_CLASS;
  return taggedBox("cta-actions", "div", CTA_PHOTO_ACTIONS_CLASS, [{ ...first, props } as Part], recipes);
}

/**
 * «Φωτογραφία με φράση» (RS-UI-V04): the photo under the shared dark fade, the title as the band's one large line and one
 * button. The photo is decorative, and the band's `text` is not drawn.
 */
export function ctaPhotoPreset(input: CtaBandInput, photo: RowPhoto): PresetTree {
  const recipes: RecipeMap = { cta: toneClass(input.tone), "cta-title": CTA_PHOTO_TITLE_CLASS };
  recipes["cta-photo-image"] = {
    className: CTA_PHOTO_IMAGE_CLASS,
    sizes: CTA_PHOTO_IMAGE_SIZES,
    picture: { url: photo.url, width: photo.width, height: photo.height, fill: true },
  };
  const image: Part = { id: "cta-photo-image", kind: "image", props: { src: photo.src, alt: "", decorative: true } };
  const fade = photoFadeLayer("cta-photo-fade", recipes);
  const title: Part = { id: "cta-title", kind: "text", props: { role: "title", text: input.title || input.messages.title } };
  const actions = photoButtonBox(input, recipes);
  const content = actions ? [image, fade, title, actions] : [image, fade, title];
  const card = taggedBox("cta-photo", "div", CTA_PHOTO_CARD_CLASS, content, recipes);
  const inner = taggedBox("cta-inner", "div", CTA_PHOTO_OUTER_CLASS, [card], recipes);
  return { tree: { id: "cta", kind: "box", children: [inner] }, recipes };
}

/** The band as a part tree, or null when it has nothing to show (the section then draws nothing, as today). */
export function ctaBandPreset(input: CtaBandInput): PresetTree | null {
  const { title, text, actions, tone, messages } = input;
  if (input.layout === "photo" && input.photo) return ctaPhotoPreset(input, input.photo);
  if (!title && !text && !actions.call && !actions.book) return null;
  const buttons = actionButtons(input);
  const inner: Part[] = [{ id: "cta-title", kind: "text", props: { role: "title", text: title || messages.title } }];
  if (text) inner.push({ id: "cta-text", kind: "text", props: { role: "paragraph", text } });
  if (buttons.length > 0) inner.push({ id: "cta-actions", kind: "box", children: buttons });
  return {
    tree: { id: "cta", kind: "box", children: [{ id: "cta-inner", kind: "box", children: inner }] },
    recipes: {
      cta: toneClass(tone),
      "cta-inner": CTA_BAND_INNER_CLASS,
      "cta-title": CTA_BAND_TITLE_CLASS,
      "cta-text": CTA_BAND_TEXT_CLASS,
      "cta-actions": CTA_BAND_ACTIONS_CLASS,
      "cta-book": CTA_BAND_BUTTON_CLASS,
      "cta-call": CTA_BAND_BUTTON_CLASS,
    },
  };
}
