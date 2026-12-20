import { LoaderCircle } from "lucide-react";
import type { ReactNode } from "react";
import { KitStyles } from "./kit-styles";

/**
 * A working button's contract (every button that starts a job follows it, the rows that use it come after):
 * - `aria-busy="true"` and `aria-disabled="true"` while it works, never `disabled`, so the focus stays on it;
 * - the click handler returns early while it works;
 * - the label text does not change;
 * - `<WorkingIcon working={busy} icon={…} />` sits where the icon is (before the label when the button has no icon).
 * A button that cannot act at all is `aria-disabled="true"` plus `aria-describedby` to a visible reason.
 */

/** A turning ring, decorative: the button's `aria-busy` tells a screen reader it works. */
export function Spinner({ size = 16 }: { size?: number }) {
  return (
    <>
      <KitStyles />
      <LoaderCircle className="kit-spinner" aria-hidden="true" size={size} />
    </>
  );
}

/** The button's icon slot: the spinner while `working`, else the button's own icon (or nothing). */
export function WorkingIcon({ working, icon }: { working: boolean; icon?: ReactNode }) {
  if (working) return <Spinner />;
  return icon ?? null;
}
