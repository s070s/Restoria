/**
 * Pure crop and rotate math behind the media library's crop editor (`src/app/admin/media-crop-editor.tsx`),
 * here so `node:test` can pin it. A crop is a rectangle in fractions (0–1) of the upright (already rotated)
 * image. Content-free and zod-free: safe in the `/admin` bundle.
 */

export interface CropRect {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** What a pointer drag changes: the whole box, or one corner. */
export type CropDragMode = "move" | "nw" | "ne" | "sw" | "se";

export type Rotation = 0 | 90 | 180 | 270;

export const FULL_CROP: CropRect = { x: 0, y: 0, w: 1, h: 1 };

/** The smallest crop side, as a fraction of the image (2 %), so the box never collapses. */
export const MIN_CROP_SIZE = 0.02;

/** The longest side of the on-screen preview, in pixels: the box shows at most 480 px wide, twice that on a sharp screen. */
export const PREVIEW_MAX_SIDE = 960;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

/** `rect` moved and sized back inside the image. */
export function clampCrop(rect: CropRect): CropRect {
  const w = clamp(rect.w, MIN_CROP_SIZE, 1);
  const h = clamp(rect.h, MIN_CROP_SIZE, 1);
  const x = clamp(rect.x, 0, 1 - w);
  const y = clamp(rect.y, 0, 1 - h);
  return { x, y, w, h };
}

/** A kept shape (audit 38 MEDIA-08): the box's width / height in pixels, for an upright image of `imageWidth` × `imageHeight`. */
interface AspectLock {
  ratio: number;
  imageWidth: number;
  imageHeight: number;
}

/**
 * A corner drag with a kept shape: the opposite corner stays, the box grows or shrinks from it with the pointer
 * (the width and the height the pointer asks for are averaged) and keeps its ratio, stopping at the image's edges
 * and `MIN_CROP_SIZE`.
 */
function lockedCornerDrag(start: CropRect, mode: CropDragMode, dx: number, dy: number, lock: AspectLock): CropRect {
  const heightPerWidth = lock.imageWidth / (lock.ratio * lock.imageHeight); // a box fraction w gives h = w × this
  const movesLeft = mode === "nw" || mode === "sw";
  const movesUp = mode === "nw" || mode === "ne";
  const anchorX = movesLeft ? start.x + start.w : start.x;
  const anchorY = movesUp ? start.y + start.h : start.y;
  const widthChange = movesLeft ? -dx : dx;
  const heightChange = movesUp ? -dy : dy;
  const asked = start.w + (widthChange + heightChange / heightPerWidth) / 2;
  const roomWidth = movesLeft ? anchorX : 1 - anchorX;
  const roomHeight = movesUp ? anchorY : 1 - anchorY;
  const smallest = Math.max(MIN_CROP_SIZE, MIN_CROP_SIZE / heightPerWidth);
  const largest = Math.max(smallest, Math.min(roomWidth, roomHeight / heightPerWidth));
  const w = clamp(asked, smallest, largest);
  const h = w * heightPerWidth;
  return { x: movesLeft ? anchorX - w : anchorX, y: movesUp ? anchorY - h : anchorY, w, h };
}

/**
 * The box after a drag of (`dx`, `dy`) — fractions of the image — from `start`. «move» slides the whole box and
 * stops at the image's edges. A corner moves only its own two edges: the opposite edges stay where they are,
 * and the moving edge stops at the image's edge or `MIN_CROP_SIZE` before the opposite one, so dragging past
 * an edge never pushes the other side of the box. With `lock` a corner keeps the chosen ratio (1:1, 4:3…).
 */
export function dragCrop(start: CropRect, mode: CropDragMode, dx: number, dy: number, lock: AspectLock | null = null): CropRect {
  if (mode === "move") {
    return { ...start, x: clamp(start.x + dx, 0, 1 - start.w), y: clamp(start.y + dy, 0, 1 - start.h) };
  }
  if (lock) return lockedCornerDrag(start, mode, dx, dy, lock);
  let left = start.x;
  let top = start.y;
  let right = start.x + start.w;
  let bottom = start.y + start.h;
  if (mode === "nw" || mode === "sw") left = clamp(left + dx, 0, right - MIN_CROP_SIZE);
  if (mode === "ne" || mode === "se") right = clamp(right + dx, left + MIN_CROP_SIZE, 1);
  if (mode === "nw" || mode === "ne") top = clamp(top + dy, 0, bottom - MIN_CROP_SIZE);
  if (mode === "sw" || mode === "se") bottom = clamp(bottom + dy, top + MIN_CROP_SIZE, 1);
  return { x: left, y: top, w: right - left, h: bottom - top };
}

/**
 * The box after one of its percentage boxes is set to `fraction`. A position stops where the box still fits;
 * a size stops at the image's edge, so typing a width never moves the box's left side.
 */
export function setCropValue(crop: CropRect, key: keyof CropRect, fraction: number): CropRect {
  if (key === "x") return { ...crop, x: clamp(fraction, 0, 1 - crop.w) };
  if (key === "y") return { ...crop, y: clamp(fraction, 0, 1 - crop.h) };
  if (key === "w") return { ...crop, w: clamp(fraction, MIN_CROP_SIZE, 1 - crop.x) };
  return { ...crop, h: clamp(fraction, MIN_CROP_SIZE, 1 - crop.y) };
}

/** The biggest centred box of `ratio` (width / height) inside an image of `width` × `height`; the whole image for `null`. */
export function aspectCrop(ratio: number | null, width: number, height: number): CropRect {
  if (ratio === null) return FULL_CROP;
  const imageRatio = width / height;
  const w = ratio > imageRatio ? 1 : (height * ratio) / width;
  const h = ratio > imageRatio ? width / ratio / height : 1;
  return clampCrop({ x: (1 - w) / 2, y: (1 - h) / 2, w, h });
}

/** The upright image's size after `rotation`: a quarter turn swaps width and height. */
export function rotatedSize(width: number, height: number, rotation: Rotation): { w: number; h: number } {
  const swapped = rotation === 90 || rotation === 270;
  return swapped ? { w: height, h: width } : { w: width, h: height };
}

/** The scale (at most 1) that fits an image of `width` × `height` into `maxSide` on its longest side. */
export function previewScale(width: number, height: number, maxSide: number = PREVIEW_MAX_SIDE): number {
  const longest = Math.max(width, height);
  if (longest <= maxSide) return 1;
  return maxSide / longest;
}

/** The crop in whole pixels of an upright image of `size`: at least 1 × 1, never past its edges. */
export function cropPixels(crop: CropRect, size: { w: number; h: number }): { sx: number; sy: number; sw: number; sh: number } {
  // Rounding can land a tiny box on the far edge itself: keep at least one pixel column and row inside.
  const sx = clamp(Math.round(crop.x * size.w), 0, size.w - 1);
  const sy = clamp(Math.round(crop.y * size.h), 0, size.h - 1);
  const sw = clamp(Math.round(crop.w * size.w), 1, size.w - sx);
  const sh = clamp(Math.round(crop.h * size.h), 1, size.h - sy);
  return { sx, sy, sw, sh };
}

/** The quality a JPEG or WebP crop is encoded at. */
export const CROP_JPEG_QUALITY = 0.92;

/** The image type of a file by its extension, when the crop editor can work on it (JPEG, PNG, WebP, GIF); else `null`. */
export function croppableType(path: string): "image/jpeg" | "image/png" | "image/webp" | "image/gif" | null {
  const extension = /.([a-z0-9]+)$/i.exec(path)?.[1]?.toLowerCase();
  if (extension === "jpg" || extension === "jpeg") return "image/jpeg";
  if (extension === "png") return "image/png";
  if (extension === "webp") return "image/webp";
  if (extension === "gif") return "image/gif";
  return null;
}

/**
 * The format a crop is saved in: PNG stays PNG, WebP stays WebP, a GIF becomes a still PNG (a canvas has no
 * animation; the crop editor says so), every other image becomes JPEG (audit 38 MEDIA-14).
 */
export function cropOutputType(sourceType: string): "image/png" | "image/jpeg" | "image/webp" {
  if (sourceType === "image/png" || sourceType === "image/gif") return "image/png";
  if (sourceType === "image/webp") return "image/webp";
  return "image/jpeg";
}
