import { resolveKeyword } from "./keyword";

/**
 * The layout keywords of two people sections (plan 34, DESIGN §5.2), shared by the renderer (through the
 * registry) and the field specs, so both read one list. The doctor hero's live in `doctor-hero.ts` and the
 * services' in `services-layout.ts`.
 */

/** about-doctor: "photo-left" = today's portrait beside the text; "photo-right" = the text first, the portrait
 * after it; "stacked" = a wide photo above centred text; "text-only" = centred text, no portrait (a short bio);
 * "story" = the photo in a tilted frame with a caption beside the text (RS-UI-V03). */
export const ABOUT_DOCTOR_LAYOUTS = ["photo-left", "photo-right", "stacked", "text-only", "story"] as const;
export type AboutDoctorLayout = (typeof ABOUT_DOCTOR_LAYOUTS)[number];

export function resolveAboutLayout(value: unknown): AboutDoctorLayout {
  return resolveKeyword(value, ABOUT_DOCTOR_LAYOUTS, "photo-left");
}

/** intro-video: "stacked" = today's heading above the player; "split" = heading and intro beside the player. */
export const INTRO_VIDEO_LAYOUTS = ["stacked", "split"] as const;
export type IntroVideoLayout = (typeof INTRO_VIDEO_LAYOUTS)[number];

export function resolveIntroVideoLayout(value: unknown): IntroVideoLayout {
  return resolveKeyword(value, INTRO_VIDEO_LAYOUTS, "stacked");
}
