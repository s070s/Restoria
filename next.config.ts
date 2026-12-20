import type { NextConfig } from "next";
import { PHASE_DEVELOPMENT_SERVER } from "next/constants";
import createNextIntlPlugin from "next-intl/plugin";
import {
  EDITOR_BUILD_FLAG,
  EDITOR_DIST_DIR,
  EDITOR_FLAG,
  EDITOR_TSCONFIG,
  editorFrameHeaders,
  SITE_BUILD_ROOT_VARIABLE,
  editorMarkerHeaders,
} from "./src/lib/editor-mode";

// `precompile` (plan 43): the message catalogues are turned into ready-to-format data when the site is built, so the
// browser no longer downloads the ICU message parser (≈27 KB of every page's JavaScript). The texts read the same:
// every message is plain text or a simple `{name}` slot.
const withNextIntl = createNextIntlPlugin({
  experimental: {
    messages: { path: "./src/messages", format: "json", locales: "infer", precompile: true },
  },
});

/**
 * A function config, not a plain object, so `output: "export"` can be left
 * off specifically under `next dev` — the officially documented way to vary
 * config by phase (node_modules/next/dist/docs/01-app/03-api-reference/
 * 05-config/01-next-config-js/index.md, "phase").
 *
 * Why: `src/app/(control-plane)/restoria/**` (plan 06, p06-01) is a
 * genuinely dynamic route — it reads the request's `Host` header per hit
 * (`./src/app/(control-plane)/restoria/lib/access-gate.ts`) and does local
 * SQLite I/O, both fundamentally incompatible with static export. Next
 * enforces `output: "export"`'s "every page must be statically renderable"
 * rule under `next dev` too, not just `next build` — confirmed empirically:
 * with `output: "export"` set unconditionally, `next dev` 500s that route
 * with "Page with `dynamic = 'force-dynamic'` couldn't be exported". Since
 * that route must genuinely run under `next dev` (todos/p06-01), `output:
 * "export"` is left off only for `PHASE_DEVELOPMENT_SERVER`.
 *
 * This has no effect on the public `[locale]` site's own dev experience — a
 * dev server always renders per-request regardless of `output`; the setting
 * only adds an extra static-export-compatibility check in dev, which this
 * removes in dev only (trade-off: a future `[locale]` page that accidentally
 * used a dynamic API would no longer be caught at `next dev` time, only at
 * `next build`/CI time — same as any other repo without `output: "export"`).
 *
 * The real client build (`npm run build` → `scripts/build-client.mjs`)
 * always runs as `PHASE_PRODUCTION_BUILD`, so it is unaffected — `output`
 * stays `"export"` there, same as before this change. By the time `next
 * build` actually runs, that script has already physically removed
 * `src/app/(control-plane)` from the tree anyway (see its own header
 * comment and the control-plane route's `layout.tsx`), so there is no
 * dynamic route left to conflict with the export in the first place —
 * this phase check is a second, independent safeguard, not the only one.
 *
 * The local editor's own build (plan 37, A-1): `npm run editor` runs `next
 * build` and `next start` with `RESTORIA_EDITOR_BUILD=1` (src/lib/
 * editor-mode.ts). That build is a server build like `next dev` (no
 * `output: "export"`, control plane kept), in its own `.next-editor` folder,
 * so it never touches the client build's `.next`/`out`. The client build
 * (`scripts/build-client.mjs`) removes the flag before its `next build`.
 */
export default function nextConfig(phase: string): NextConfig {
  const developmentServer = phase === PHASE_DEVELOPMENT_SERVER;
  const editorBuild = !developmentServer && process.env[EDITOR_BUILD_FLAG] === "1";
  const server = developmentServer || editorBuild;
  const siteBuildRoot = process.env[SITE_BUILD_ROOT_VARIABLE];

  const config: NextConfig = {
    // Static export (plan 14 task 5): no server, so `headers()` doesn't run
    // — the equivalent security headers are declared statically in
    // `public/_headers` (Cloudflare Pages' own header mechanism) instead.
    // Omitted under `next dev` and the editor build — see the docblock above.
    ...(server ? {} : { output: "export" as const }),
    // Static export has no Image Optimization server; serve originals as-is.
    // A custom Cloudflare Images loader is a future optimization, not v1.
    images: { unoptimized: true },
    // TypeScript 7 has no JS compiler API yet — run the project-local `tsc`
    // CLI instead of Next's built-in checker (node_modules/next/dist/docs/
    // .../useTypeScriptCli.md). Without this, `next typegen`/`next build`
    // hard-fail under TS7.
    // `globalNotFound`: the root 404 (`src/app/global-not-found.tsx`) is one whole HTML document instead of a
    // page nested inside Next's default root layout (a second <html> in `out/404.html`).
    experimental: { useTypeScriptCli: true, globalNotFound: true },
    // The editor's pages refuse other sites' frames (audit 37 D-5), and the
    // dashboard carries the marker the launcher looks for (plan 41). Only a
    // server sends headers, so the static export never gets this key. The
    // frame rules stay last: for one header, the last matching rule wins.
    ...(server ? { headers: async () => [...editorMarkerHeaders(), ...editorFrameHeaders()] } : {}),
    // «Αποστολή» of «Πελάτες» (plan 39 task 6): the optional email package is loaded by Node at send time, never
    // bundled, so the editor builds whether or not it is installed (`lib/mail-send.ts`).
    ...(server ? { serverExternalPackages: ["nodemailer"] } : {}),
    // `npm run editor:dev`: no floating "N" button over the editor (L-4).
    ...(developmentServer && process.env[EDITOR_FLAG] === "1" ? { devIndicators: false as const } : {}),
    ...(editorBuild ? editorBuildOptions() : {}),
    // The editor's check build of an engine upgrade links the engine's packages into the site's working copy
    // (`publish/site-build.ts`); Turbopack reads only below its root, so that build names a folder holding both.
    ...(siteBuildRoot && !server ? { turbopack: { root: siteBuildRoot } } : {}),
  };

  return withNextIntl(config);
}

/** What only the editor's production build changes (`npm run editor`, scripts/editor.mjs). */
function editorBuildOptions(): NextConfig {
  return {
    distDir: EDITOR_DIST_DIR,
    // Strict Mode's double renders exist only in development builds; off here so this build never does them.
    reactStrictMode: false,
    typescript: {
      // Types are checked by `npx tsc --noEmit` and CI; skipping them keeps the operator's first start shorter.
      ignoreBuildErrors: true,
      tsconfigPath: EDITOR_TSCONFIG,
    },
    turbopack: {
      // The control plane finds the sites folder at run time, so Next warns that a deployment would copy the whole
      // project. The editor is never deployed; without this the first start prints 16 alarming warnings.
      ignoreIssue: [{ path: /\(control-plane\)/, title: /Dynamic filesystem access/ }],
    },
  };
}
