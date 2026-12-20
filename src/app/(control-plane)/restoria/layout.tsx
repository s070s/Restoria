/**
 * Route boundary for the Restoria control-plane surface (plan 06 §1 —
 * pipeline dashboard, one-click provisioning, handover generation; this
 * scaffold only stands up the boundary itself, per todos/p06-01. The actual
 * surfaces are later p06-* todos, not built here).
 *
 * ── Why this lives under `(control-plane)/restoria/` ──────────────────────
 * `(control-plane)` is a route group (parens: no URL segment of its own),
 * so this renders at `/restoria`. It is a top-level sibling of `[locale]`
 * and `admin`, deliberately named so nobody mistakes it for public site
 * content — see `docs/developer/ACCESS-MODEL/` §3 ("Restoria control plane" is its
 * own row, distinct from any site's `/admin`).
 *
 * ── Why it must never reach a client site's static export ─────────────────
 * This repo's public build (`npm run build`, run verbatim for every client
 * site — see README.md "Deployment") is `output: "export"`
 * (`next.config.ts`): a fully static export with no server at runtime.
 * Every route under `src/app` is normally prerendered to static HTML during
 * that build, and that exact `out/` becomes a client site's live static
 * site. This route calls `headers()` (`./lib/access-gate.ts`) to read the
 * real request's `Host` header, and does real local SQLite reads/writes
 * (`./lib/db.ts`) — both are per-request, server-only behaviour that is
 * fundamentally incompatible with static prerendering. It cannot be "just
 * another page" under the same `next build` that produces a client site.
 *
 * ── The exclusion mechanism (chosen here, documented once) ────────────────
 * `scripts/build-client.mjs` is this package's `build` script (`package.
 * json`, replacing a bare `next build`). It physically moves this whole
 * `(control-plane)` directory out of `src/app` immediately before invoking
 * `next build`, and back again immediately after — always, success or
 * failure — the same "swap something around a build, then restore" shape
 * `scripts/use-example.mjs` already uses for `content/`. So the client
 * build (a developer's `npm run build`, CI, or a client repo's own
 * provisioned build) never has this directory on disk to scan, let alone
 * prerender: not a config flag that could be forgotten or a runtime check
 * that could be wrong, just — for the duration of that one build — the
 * route does not exist. This was chosen over gating `output: "export"`
 * itself behind an env var (the todo's other suggested option) because it
 * needs no next.config.ts changes at all and gives the same guarantee for
 * every build entry point (`npm run build`, CI's job, a future client
 * repo's own build) with one shared script, rather than trusting every
 * caller to set an env var correctly.
 *
 * Belt-and-suspenders: `export const dynamic = "force-dynamic"` below is
 * something `output: "export"` refuses to prerender by design. So even a
 * bare `next build` that bypasses `npm run build` (and therefore the
 * stash/restore above) fails the build loudly, instead of silently baking
 * a stale or broken copy of this route into `out/`.
 *
 * ── Under the editor's servers ──────────────────────────────────────────
 * Nothing strips this directory — it is a route like any other, reachable
 * at http://127.0.0.1:3200/restoria via `npm run editor` (the editor's own
 * production build, `RESTORIA_EDITOR_BUILD=1`, see next.config.ts) or
 * `npm run editor:dev` (`next dev`) — the `restoria-editor` and
 * `restoria-editor-dev` launch configs in `.claude/launch.json`; both bind
 * the loopback address only. That is the intended way to run it.
 *
 * ── Language and colours (plan 34, RS-EDITOR-EN) ────────────────────────
 * The surface is the sites workspace («Οι ιστότοποί μου») and the local editor, in the editor's interface
 * language: the setting stored with the editor (`./lib/editor-settings.ts`, English until chosen) is read here on
 * every request and applied to the server's `ui()`, and `UiLanguageProvider` hands it to the browser, so the first
 * render is already in it. The document's `lang` follows it, on the editor's light palette
 * (`ADMIN_PALETTE`, through the `--rs-*` variables of `ADMIN_TOKENS_CSS`, which follow the system's light or dark
 * scheme); the refusal below is English whatever the setting.
 *
 * ── Theme and kit (plan 62 Phase 5) ─────────────────────────────────────
 * The page sits on the `page` token; the Owner's light/dark choice (`admin-theme.ts`, the dashboard's and the
 * editor's theme switch) is applied by an inline script in `<head>` before the first paint, so a dark choice never
 * flashes light (`<html>` then differs from the server's: `suppressHydrationWarning`). The kit's stylesheet is
 * mounted once here for every page under `/restoria`.
 */
import type { ReactNode } from "react";
import { KitStyles } from "@/app/admin/ui-kit/kit-styles";
import { UiLanguageProvider } from "@/app/admin/ui-language-provider";
import { ADMIN_COLORS, ADMIN_TOKENS_CSS } from "@/lib/admin-palette";
import { ADMIN_THEME_BOOT_SCRIPT } from "@/lib/admin-theme";
import { timed } from "@/lib/slow-log";
import { controlPlaneAccess, REFUSED_PAGE } from "./lib/access-gate";
import { applyStoredUiLanguage, UNREADABLE_SETTINGS } from "./lib/editor-settings";

// See the note above: this route reads the request's Host header on every
// hit and must never be statically prerendered.
export const dynamic = "force-dynamic";

export const metadata = {
  title: "Restoria — control plane",
  robots: { index: false, follow: false },
};

/**
 * No shared root layout exists in this repo (see `src/app/(root-redirect)/layout.tsx`'s
 * own note) — `[locale]/layout.tsx` and `admin/(editor)/layout.tsx` each render their own
 * `<html>/<body>`, and this does the same rather than introducing one now.
 */
/** The name the slow-request log (`@/lib/slow-log`) gives this layout's steps. */
const LAYOUT_ROUTE = "layout /restoria";

export default async function ControlPlaneLayout({ children }: { children: ReactNode }) {
  const access = await controlPlaneAccess();
  // The stored setting is read only where the page opens (a refused request touches no store). A store that cannot
  // be read (locked) leaves the default, and `stored: true` so the old browser choice is never adopted over it.
  const settings = access.ok
    ? await timed(LAYOUT_ROUTE, "applyStoredUiLanguage", () => applyStoredUiLanguage()).catch(() => UNREADABLE_SETTINGS)
    : UNREADABLE_SETTINGS;

  return (
    <html lang={settings.uiLanguage} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: ADMIN_THEME_BOOT_SCRIPT }} />
        <style href="restoria-admin-tokens" precedence="default">
          {ADMIN_TOKENS_CSS}
        </style>
        <KitStyles />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          fontFamily: "var(--rs-font)",
          background: ADMIN_COLORS.page,
          color: ADMIN_COLORS.ink,
        }}
      >
        {access.ok ? (
          <UiLanguageProvider language={settings.uiLanguage} stored={settings.stored}>
            {children}
          </UiLanguageProvider>
        ) : (
          <main lang="el" style={{ maxWidth: "32rem", margin: "4rem auto", padding: "0 1.5rem" }}>
            <h1 style={{ fontSize: "1.25rem", fontWeight: 600 }}>Restoria</h1>
            <p style={{ marginTop: "1rem", opacity: 0.8 }}>{REFUSED_PAGE.el}</p>
            <p lang="en" style={{ marginTop: "1rem", opacity: 0.8 }}>
              {REFUSED_PAGE.en}
            </p>
            <p lang="en" style={{ opacity: 0.6, fontSize: "0.85rem" }}>
              {access.reason}
            </p>
          </main>
        )}
      </body>
    </html>
  );
}
