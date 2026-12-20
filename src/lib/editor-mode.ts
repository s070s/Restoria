/**
 * How the local editor's server is built and served (plan 34; production build since plan 37, A-1/L-1/D-5).
 *
 * `npm run editor` (`scripts/editor.mjs`) builds the editor with `RESTORIA_EDITOR_BUILD=1` into its own folder and
 * serves it with `next start`: minified React, no Strict Mode double renders, no development overlay. `npm run
 * editor:dev` keeps the development server for engine work. The client build (`npm run build`) sets neither flag
 * and stays a static export (`next.config.ts`).
 *
 * Constants and one pure function only, with no imports: `next.config.ts`, `src/lib/root-target.ts` and the plain
 * node scripts (`scripts/editor.mjs`, `scripts/build-client.mjs`) all read this one file.
 */

/** Set to `1` by `npm run editor` and `npm run editor:dev`: the bare address `/` opens the dashboard. */
export const EDITOR_FLAG = "RESTORIA_EDITOR";

/** Set to `1` by `npm run editor` only: `next build`/`next start` make the editor's server build, not the export. */
export const EDITOR_BUILD_FLAG = "RESTORIA_EDITOR_BUILD";

/**
 * Set only by the editor's check build before an engine upgrade is pushed (plan 45, E2, `publish/site-build.ts`): a
 * folder holding both the site's working copy and the engine's packages linked into it. Turbopack reads files only
 * below its root, so `next.config.ts` names this folder as that root; Cloudflare's build never sets it.
 */
export const SITE_BUILD_ROOT_VARIABLE = "RESTORIA_SITE_BUILD_ROOT";

/** The editor build's own folder, so it never mixes with the client build's `.next`/`out` (gitignored). */
export const EDITOR_DIST_DIR = ".next-editor";

/**
 * The tsconfig the editor build hands Next. Next writes its build folder's type paths into the tsconfig it uses,
 * unless that file `extends` another one, so this small file keeps the committed `tsconfig.json` unchanged.
 */
export const EDITOR_TSCONFIG = "tsconfig.editor.json";

type HeaderRule = { source: string; headers: { key: string; value: string }[] };

/**
 * Sent with every dashboard page, so the double-click launcher (scripts/launch-editor.ps1) can tell that the
 * program answering on port 3200 is this editor, and not some other program it must not open.
 */
export const EDITOR_MARKER_HEADER = "X-Restoria-Editor";

/** The marker header, for `next.config.ts`'s `headers()` (server modes only, like the frame headers). */
export function editorMarkerHeaders(): HeaderRule[] {
  return [{ source: "/restoria/:path*", headers: [{ key: EDITOR_MARKER_HEADER, value: "1" }] }];
}

/** No other page may show the editor in a frame (clickjacking, audit 37 D-5). */
const NO_FRAMES = [
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'none'" },
];

/** Only the editor's own pages may frame this page. */
const SAME_ORIGIN_FRAMES = [
  { key: "X-Frame-Options", value: "SAMEORIGIN" },
  { key: "Content-Security-Policy", value: "frame-ancestors 'self'" },
];

/**
 * The anti-framing headers of the editor's own pages and routes, for `next.config.ts`'s `headers()` (server modes
 * only: a static export has no server to send them; a published site has `public/_headers`).
 */
export function editorFrameHeaders(): HeaderRule[] {
  return [
    { source: "/restoria/:path*", headers: NO_FRAMES },
    { source: "/admin/:path*", headers: NO_FRAMES },
    // The live preview is the editor's own frame. Listed last because the last matching rule wins for a header.
    { source: "/admin/preview", headers: SAME_ORIGIN_FRAMES },
  ];
}
