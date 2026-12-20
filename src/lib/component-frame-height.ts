/**
 * The height of a «Ενημέρωση» component frame (plan 43 follow-up FR-001). The frame used to be a fixed 260 px, so a
 * small component sat in empty space and a tall one was clipped. The preview inside the frame now reports how tall
 * its component is (in the device's own pixels) and the frame is that height, scaled like the picture, between a
 * minimum and a maximum.
 */

/** Shortest frame, in CSS pixels: a one-line component still shows as a visible box. */
export const MIN_FRAME_HEIGHT_PX = 48;
/** Tallest frame, in CSS pixels: a very tall component is cut here instead of pushing the other version away. */
export const MAX_FRAME_HEIGHT_PX = 480;
/** The height shown until the preview has said how tall its component is. */
export const DEFAULT_FRAME_HEIGHT_PX = 260;

/** The frame's shown height for a component `contentHeight` px tall, drawn at `scale` of its device's width. */
export function frameHeight(contentHeight: number | null, scale: number): number {
  if (contentHeight === null || !Number.isFinite(contentHeight) || contentHeight < 0) return DEFAULT_FRAME_HEIGHT_PX;
  const shown = Math.ceil(contentHeight * scale);
  return Math.min(MAX_FRAME_HEIGHT_PX, Math.max(MIN_FRAME_HEIGHT_PX, shown));
}
