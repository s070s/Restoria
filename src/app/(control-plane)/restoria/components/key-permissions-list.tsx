"use client";

import { ui } from "@/lib/ui-text";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { NewTabNote } from "./new-tab-note";
import { keyPermissionReport, permissionClickPath, REQUIRED_KEY_PERMISSIONS, type PermissionScope, type PermissionTick } from "../lib/key-permissions";

/** The tick-list's own look: one line per permission, ✓ in the «ok» colour, ✗ in the danger colour. */
const KEY_PERMISSION_STYLES = `
.cp-key-permissions { margin: 0 0 0.9rem; font-size: 0.9rem; }
.cp-key-permissions-title { margin: 0 0 0.3rem; font-weight: 600; }
.cp-key-scope { margin: 0 0 0.5rem; }
.cp-key-scope-title { margin: 0 0 0.15rem; font-size: 0.8rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; color: ${P.muted}; }
.cp-key-permissions ul { list-style: none; margin: 0; padding: 0; display: grid; gap: 0.1rem; }
.cp-key-permissions li { display: flex; gap: 0.5rem; overflow-wrap: anywhere; }
.cp-key-permissions p { margin: 0.2rem 0; overflow-wrap: anywhere; }
.cp-key-mark { flex: none; width: 1.1rem; font-weight: 700; text-align: center; }
.cp-key-granted .cp-key-mark { color: ${P.ok}; }
.cp-key-missing { color: ${P.danger}; }
.cp-key-steps { margin: 0.3rem 0; padding-inline-start: 1.4rem; }
/* The steps keep their numbers: the list rule above makes every other line a flex row, which draws no marker. */
.cp-key-permissions .cp-key-step { display: list-item; overflow-wrap: anywhere; }
`;

const KEY_PERMISSIONS_TITLE = "Άδειες κλειδιού";
/** The title before any key is saved: the same list, said as what the key to be created needs. */
const KEY_NEEDS_TITLE = "Το κλειδί χρειάζεται αυτές τις άδειες:";
/** Where the Owner creates the key: Cloudflare's own page, one click instead of a path to follow by hand. */
export const CLOUDFLARE_TOKENS_URL = "https://dash.cloudflare.com/profile/api-tokens";
/** How the key is made in Cloudflare, in the words of the Owner guide (HUMAN-AND-HANDOVER-STEPS A5), shown before any key is saved. */
const KEY_CREATION_STEPS: readonly string[] = [
  "Πατήστε «Create Token» → «Create Custom Token».",
  "Token name: restoria-control-plane.",
  "Προσθέστε μία μία τις γραμμές της λίστας με «Add more».",
  "«Account Resources» και «Zone Resources»: All.",
  "«Continue to summary» → «Create Token», και επικολλήστε το κλειδί εδώ.",
];
const OPEN_TOKENS_PAGE = "Άνοιγμα της σελίδας API Tokens του Cloudflare";
/**
 * A key that may edit API tokens adds what it lacks itself through «Κλειδί για όλους τους πελάτες» (RS-AUTO, live run
 * 2026-12-10): no Cloudflare page, nothing pasted. Only a key without that permission needs the hand path below.
 */
const WIDEN_WORKFLOW_SENTENCE =
  "Ο επεξεργαστής τις προσθέτει μόνος του: κλείστε αυτό το παράθυρο και πατήστε «Λογαριασμοί και κλειδιά…» → «Κλειδί για όλους τους πελάτες». Η τιμή του κλειδιού δεν αλλάζει.";
/** Where a missing permission is added by hand: editing the key keeps its value, so nothing is pasted again. */
const KEY_PERMISSIONS_EDIT_PATH =
  "Στο Cloudflare: My Profile → API Tokens → restoria-control-plane → ⋯ → Edit → Add more → οι γραμμές με ✗ (πρώτη, δεύτερη, τρίτη επιλογή όπως γράφονται) → Continue to summary → Update token. Η τιμή του κλειδιού δεν αλλάζει· μετά πατήστε «Αποθήκευση» εδώ για νέο έλεγχο.";
const UNREAD_SENTENCE =
  "Οι άδειες του κλειδιού δεν διαβάστηκαν (χρειάζεται την άδεια «User → API Tokens → Edit»). Ελέγξτε τες στο Cloudflare με αυτή τη λίστα και πατήστε «Αποθήκευση» ξανά.";
const ALL_GRANTED_SENTENCE = "Το κλειδί έχει όλες τις άδειες που χρειάζεται ο επεξεργαστής.";
/**
 * The tick-list in the dashboard's three groups (plan 62 Phase 5): the Greek word first, then Cloudflare's own, which
 * is what the first dropdown shows when the key is edited.
 */
export const KEY_SCOPE_LABELS: Readonly<Record<PermissionScope, string>> = {
  Account: "Λογαριασμός (Account)",
  User: "Χρήστης (User)",
  Zone: "Τομέας (Zone)",
};
const SCOPE_ORDER: readonly PermissionScope[] = ["Account", "User", "Zone"];

/** The ticks of each scope, in the dashboard's order; a scope with none is left out. */
function ticksByScope(ticks: readonly PermissionTick[]): { scope: PermissionScope; ticks: PermissionTick[] }[] {
  const groups = SCOPE_ORDER.map((scope) => ({ scope, ticks: ticks.filter((tick) => tick.permission.scope === scope) }));
  return groups.filter((group) => group.ticks.length > 0);
}

function TickLine({ tick, known }: { tick: PermissionTick; known: boolean }) {
  // The group's title names the scope: the line keeps the other two dropdowns.
  const path = `${tick.permission.name} → ${tick.permission.level}`;
  if (!known) {
    return (
      <li>
        <span className="cp-key-mark" aria-hidden="true">
          •
        </span>
        <span>{path}</span>
      </li>
    );
  }
  const className = tick.granted ? "cp-key-granted" : "cp-key-missing";
  return (
    <li className={className}>
      <span className="cp-key-mark" aria-hidden="true">
        {tick.granted ? "✓" : "✗"}
      </span>
      <span>
        {path}
        <span className="cp-visually-hidden">{tick.granted ? ` ${ui("υπάρχει")}` : ` ${ui("λείπει")}`}</span>
      </span>
    </li>
  );
}

/**
 * «Άδειες κλειδιού» of «Ρυθμίσεις δημοσίευσης…» (plan 62, item 12): every permission the key needs, as Cloudflare's
 * dashboard names it, grouped Account / User / Zone as its first dropdown (plan 62 Phase 5), ticked from the groups
 * «Αποθήκευση» read; the Edit click path while one is missing, and the groups the editor no longer uses. Without a
 * read, the same list unticked; before any key is saved (`keySaved` false) it is the list the new key needs, with the
 * link to Cloudflare's token page.
 */
export function KeyPermissionsList({ groups, keySaved = true }: { groups: readonly string[] | undefined; keySaved?: boolean }) {
  const known = groups !== undefined;
  const report = keyPermissionReport(groups ?? [], REQUIRED_KEY_PERMISSIONS);
  const missing = report.ticks.filter((tick) => !tick.granted).length;
  const editsItself = report.ticks.some((tick) => tick.granted && tick.permission.scope === "User" && tick.permission.name === "API Tokens");
  return (
    <section className="cp-key-permissions" aria-label={ui(KEY_PERMISSIONS_TITLE)}>
      <style href="cp-key-permissions" precedence="default">
        {KEY_PERMISSION_STYLES}
      </style>
      <p className="cp-key-permissions-title">{ui(keySaved ? KEY_PERMISSIONS_TITLE : KEY_NEEDS_TITLE)}</p>
      {!known && keySaved ? <p>{ui(UNREAD_SENTENCE)}</p> : null}
      {ticksByScope(report.ticks).map((group) => (
        <div key={group.scope} className="cp-key-scope" role="group" aria-labelledby={`cp-key-scope-${group.scope}`}>
          <p id={`cp-key-scope-${group.scope}`} className="cp-key-scope-title">
            {ui(KEY_SCOPE_LABELS[group.scope])}
          </p>
          <ul>
            {group.ticks.map((tick) => (
              <TickLine key={permissionClickPath(tick.permission)} tick={tick} known={known} />
            ))}
          </ul>
        </div>
      ))}
      {/* The page first: step 1 is pressed there. */}
      {!keySaved ? (
        <p>
          <a href={CLOUDFLARE_TOKENS_URL} target="_blank" rel="noopener noreferrer">
            {ui(OPEN_TOKENS_PAGE)}
            <NewTabNote />
          </a>
        </p>
      ) : null}
      {!keySaved ? (
        <ol className="cp-key-steps">
          {KEY_CREATION_STEPS.map((step) => (
            <li key={step} className="cp-key-step">
              {ui(step)}
            </li>
          ))}
        </ol>
      ) : null}
      {known && missing === 0 ? <p>{ui(ALL_GRANTED_SENTENCE)}</p> : null}
      {known && missing > 0 ? (
        <p role="note">
          {ui("Λείπουν {count} από τις {total} άδειες.", { count: String(missing), total: String(report.ticks.length) })}{" "}
          {ui(editsItself ? WIDEN_WORKFLOW_SENTENCE : KEY_PERMISSIONS_EDIT_PATH)}
        </p>
      ) : null}
      {known && report.unused.length > 0 ? (
        <p>{ui("Δεν τις χρειάζεται ο επεξεργαστής, μπορούν να αφαιρεθούν από το κλειδί: {names}.", { names: report.unused.join(", ") })}</p>
      ) : null}
    </section>
  );
}
