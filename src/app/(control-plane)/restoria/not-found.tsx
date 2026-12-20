/**
 * The control plane's 404, in Greek (plan 34, DESIGN §2.1): what `notFound()` renders under `/restoria` — an
 * unknown site in `/restoria/sites/<slug>`, or a page whose gate refused (`requireControlPlane()`, which says
 * nothing about why). It reads nothing, so it needs no gate of its own.
 */
import Link from "next/link";
import { loadFailureMessage } from "@/app/admin/host";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { ui } from "@/lib/ui-text";
import { TabTitle } from "./components/tab-title";
import { DASHBOARD_PATH, DASHBOARD_TITLE, NOT_FOUND_TITLE } from "./lib/dashboard-copy";

export default function ControlPlaneNotFound() {
  return (
    <main style={{ boxSizing: "border-box", maxWidth: "36rem", margin: "4rem auto", padding: "0 16px", color: P.ink }}>
      <TabTitle screen="notFound" />
      <h1 style={{ margin: 0, fontSize: "1.4rem" }}>{ui(NOT_FOUND_TITLE)}</h1>
      <p style={{ margin: "0.75rem 0 1rem" }}>{loadFailureMessage({ kind: "not-found" })}</p>
      <p style={{ margin: 0 }}>
        <Link href={DASHBOARD_PATH} style={{ color: P.focus }}>
          {ui(DASHBOARD_TITLE)}
        </Link>
      </p>
    </main>
  );
}
