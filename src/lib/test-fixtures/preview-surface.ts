import { BOOKING_PLACEHOLDER, TURNSTILE_PLACEHOLDER } from "@/app/admin/preview/surface";
import type { EditorSurface } from "@/components/shared/editor-surface";

/** The preview's placeholders in Greek, the value the editor-surface tests expect (the preview itself uses `previewSurface()`). */
export const PREVIEW_SURFACE: EditorSurface = { booking: BOOKING_PLACEHOLDER, turnstile: TURNSTILE_PLACEHOLDER };
