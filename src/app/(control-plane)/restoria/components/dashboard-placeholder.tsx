import { KitStyles, PlaceholderBlocks } from "@/app/admin/ui-kit";
import { ui } from "@/lib/ui-text";
import { DASHBOARD_STYLES } from "./dashboard-styles";

/** How many grey rows stand for the site list while it is read. */
const PLACEHOLDER_ROWS = 3;

/** «Οι ιστότοποί μου» while the server reads the workspace: grey rows in the site list's shape. No hooks: the server page draws it. */
export function DashboardPlaceholder() {
  return (
    <div className="cp-dashboard">
      <KitStyles />
      <style href="cp-dashboard" precedence="default">
        {DASHBOARD_STYLES}
      </style>
      <main>
        <p role="status" className="kit-visually-hidden">
          {ui("Φόρτωση…")}
        </p>
        <ul className="cp-site-list">
          <PlaceholderBlocks count={PLACEHOLDER_ROWS} shape="row" item="li" />
        </ul>
      </main>
    </div>
  );
}
