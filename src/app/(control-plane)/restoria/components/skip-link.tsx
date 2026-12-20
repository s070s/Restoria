import { ui } from "@/lib/ui-text";
import { CONTENT_ID, SKIP_LINK_LABEL } from "../lib/dashboard-copy";

/**
 * «Μετάβαση στο περιεχόμενο» (UXF-26): the first stop of Tab on the dashboard and on «Πελάτες». It is hidden above the
 * window until it has the focus (`.cp-skip-link` in `dashboard-styles.ts`) and jumps over the header's commands to the
 * `<main id={CONTENT_ID}>`.
 */
export function SkipLink() {
  return (
    <a className="cp-skip-link" href={`#${CONTENT_ID}`}>
      {ui(SKIP_LINK_LABEL)}
    </a>
  );
}
