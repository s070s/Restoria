/**
 * Where the bare address `/` leads (plan 34, operator 2026-09-30): the local editor's dashboard when the server
 * was started by `npm run editor` or `npm run editor:dev` (`scripts/editor.mjs` sets `RESTORIA_EDITOR=1`),
 * otherwise the default locale's home, as a client site's static export and its own `npm run dev` always did.
 *
 * Pure on purpose: `src/app/(root-redirect)/root-redirect.ts` passes `process.env`, the test passes plain objects.
 */
import { EDITOR_BUILD_FLAG, EDITOR_FLAG } from "./editor-mode";

/** The environment flag `scripts/editor.mjs` sets for its server (defined with the editor's other settings). */
export { EDITOR_FLAG };

/** The local editor's dashboard (the control plane's `/restoria`). */
export const EDITOR_HOME = "/restoria";

/**
 * The path `/` sends a visitor to. The dashboard exists only under the development server and the editor's own
 * build (`RESTORIA_EDITOR_BUILD=1`); the client build strips the control plane, so a flag left set during that
 * `next build` must not send the export to a page it does not have.
 */
export function rootTarget(environment: Readonly<Record<string, string | undefined>>, defaultLocale: string): string {
  const editor = environment[EDITOR_FLAG] === "1";
  const development = environment.NODE_ENV === "development";
  const editorBuild = environment[EDITOR_BUILD_FLAG] === "1";
  if (editor && (development || editorBuild)) return EDITOR_HOME;
  return `/${defaultLocale}`;
}
