export interface MapPoint {
  lat: number;
  lng: number;
}

const MAX_LATITUDE = 90;
const MAX_LONGITUDE = 180;

// Two dot-decimal numbers, split by a comma and/or spaces. A Greek decimal comma ("37,97598") never matches.
const MAP_POINT_PATTERN = /^(-?\d+(?:\.\d+)?)(?:\s*,\s*|\s+)(-?\d+(?:\.\d+)?)$/;

/** The text of the «Σημείο στον χάρτη» box: empty gives `null`, "37.97598, 23.73464" the point, anything else "invalid". */
export function parseMapPoint(text: string): MapPoint | null | "invalid" {
  const trimmed = text.trim();
  if (trimmed === "") return null;
  const match = MAP_POINT_PATTERN.exec(trimmed);
  if (!match) return "invalid";
  const lat = Number(match[1]);
  const lng = Number(match[2]);
  if (Math.abs(lat) > MAX_LATITUDE || Math.abs(lng) > MAX_LONGITUDE) return "invalid";
  return { lat, lng };
}

/** The box's text for a stored point: what `parseMapPoint` reads back. */
export function mapPointText(point: MapPoint | null): string {
  return point ? `${point.lat}, ${point.lng}` : "";
}

/**
 * What a keystroke in the box stores at once: the new point (or `null` for an emptied box) when it reads and differs from
 * the stored one, else `undefined` (unreadable text waits for the box to lose focus). Storing it while typing means a
 * save pressed inside the box saves what the box shows (RS-AUD-03 z2-003).
 */
export function mapPointToStore(text: string, stored: MapPoint | null): MapPoint | null | undefined {
  const parsed = parseMapPoint(text);
  if (parsed === "invalid" || mapPointText(parsed) === mapPointText(stored)) return undefined;
  return parsed;
}
