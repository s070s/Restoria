import type { Readers } from "@/lib/readers";

/** A list row's photo as a preset draws it: the stored media path, its URL and its size when the site knows it. */
export interface RowPhoto {
  src: string;
  url: string;
  width: number | null;
  height: number | null;
}

export type RowPhotoReaders = Pick<Readers, "mediaUrl" | "mediaDimensions">;

/** The picture of a row's stored media path, or null for no path or one the site has no file for. */
export function rowPhoto(value: unknown, readers: RowPhotoReaders): RowPhoto | null {
  if (typeof value !== "string" || value.trim() === "") return null;
  const url = readers.mediaUrl(value);
  if (!url) return null;
  const dimensions = readers.mediaDimensions(value);
  return { src: value, url, width: dimensions?.width ?? null, height: dimensions?.height ?? null };
}
