import { FLOAT_NOTICE_MARGIN, floatingNoticePlace, type ScreenBox } from "@/app/admin/shell/use-notice";
import { TOAST_SUCCESS_MS } from "./toast-time";

/**
 * The rules of the editor's toast (RS-UI-E01): how long a result stays and where it stands. Pure, so the dashboard and the
 * editor draw the same toast the same way (`ui-kit/toast.tsx`).
 */

export { TOAST_SUCCESS_MS };

/** `ok`: done; `error`: it did not happen; `info`: it is going on. */
export type ToastTone = "ok" | "error" | "info";

/** The short bold title of each tone: callers put their existing sentence in `text`. */
export const TOAST_TITLES: Record<ToastTone, string> = { ok: "Έγινε", error: "Δεν έγινε", info: "Σε εξέλιξη" };

/** The widest a toast is, in px. */
export const TOAST_MAX_WIDTH = 500;

/** A fixed toast's distance from the window's right and bottom edges, and the widest it may be there, in px. */
interface ToastPlace {
  right: number;
  bottom: number;
  maxWidth: number;
}

/**
 * Where a toast stands: at the lower right of `area`, above every docked bottom layer there. The trays and sheets sit at
 * the same corner, so the toast is lifted over them instead of covering them (the same floor rule as the editor's floating
 * notice, `floatingNoticePlace`, applied to the column the toast takes at the area's right).
 */
export function toastPlace(area: ScreenBox, layers: readonly ScreenBox[], viewportWidth: number, viewportHeight: number): ToastPlace {
  const column = { left: Math.max(area.left, area.right - TOAST_MAX_WIDTH - 2 * FLOAT_NOTICE_MARGIN), right: area.right, top: area.top, bottom: area.bottom };
  const place = floatingNoticePlace(column, layers, viewportHeight);
  return { right: viewportWidth - area.right + FLOAT_NOTICE_MARGIN, bottom: place.bottom, maxWidth: Math.min(TOAST_MAX_WIDTH, place.maxWidth) };
}
