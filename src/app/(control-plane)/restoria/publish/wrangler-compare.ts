/**
 * What an engine upgrade would do to a site's `wrangler.jsonc` (plan 37, C-8). The upgrade writes the file again
 * from the engine's reference copy with the site's ids (`upgrade.ts`); this module compares the site's current file
 * with that result value by value — comments and layout aside — so the upgrade can:
 * - refuse when the site has a setting the result lacks (`dropped`: a route, `workers_dev`, another var or binding),
 *   which the push to `main` would otherwise remove from production;
 * - list in its plan every value that changes (`changed`) or is added (`added`), not only `git diff --stat`;
 * - tell apart the settings only the retired `/admin` editor used (`retired`, `retired-settings.ts`): leaving
 *   one of those out removes nothing the site still needs, so it is not `dropped`.
 *
 * A setting is named by its path: `vars.GITHUB_REPO`, `kv_namespaces[0].id`. Nothing here reads a file.
 */
import { isRecord } from "../lib/is-record";
import { isInsideSetting, retiredSettings } from "./retired-settings";

/** One value the upgrade changes: its path, the site's value and the new one (both as JSON). */
interface WranglerChange {
  readonly path: string;
  readonly from: string;
  readonly to: string;
}

/** One value the upgrade adds that the site's file lacks: its path and the new value (as JSON). */
interface WranglerAddition {
  readonly path: string;
  readonly to: string;
}

interface WranglerComparison {
  /** Settings the site has and the generated file lacks (the retired ones aside). */
  readonly dropped: readonly string[];
  readonly changed: readonly WranglerChange[];
  /** Settings the generated file has and the site's lacks (`triggers.crons[0]` for a site made before the keep-alive). */
  readonly added: readonly WranglerAddition[];
  /** Retired settings the site has and the generated file lacks (`retired-settings.ts`). */
  readonly retired: readonly string[];
}

/** JSONC as a value: `//` and `/* *\/` comments and trailing commas removed, the contents of strings left alone. */
export function parseJsonc(text: string): unknown {
  let json = "";
  let index = 0;
  while (index < text.length) {
    const char = text[index];
    if (char === '"') {
      let end = index + 1;
      while (end < text.length && text[end] !== '"') end += text[end] === "\\" ? 2 : 1;
      json += text.slice(index, end + 1);
      index = end + 1;
    } else if (char === "/" && text[index + 1] === "/") {
      while (index < text.length && text[index] !== "\n") index++;
    } else if (char === "/" && text[index + 1] === "*") {
      const end = text.indexOf("*/", index + 2);
      index = end < 0 ? text.length : end + 2;
    } else {
      json += char;
      index++;
    }
  }
  return JSON.parse(json.replace(/,(\s*[}\]])/g, "$1")) as unknown;
}

function childPath(path: string, key: string): string {
  return path === "" ? key : `${path}.${key}`;
}

/** Every leaf value of `value` by its path (an empty object or list is a leaf of its own). */
function leafValues(value: unknown, path: string, into: Map<string, string>): Map<string, string> {
  if (Array.isArray(value) && value.length > 0) {
    value.forEach((item, index) => leafValues(item, `${path}[${index}]`, into));
    return into;
  }
  if (isRecord(value) && Object.keys(value).length > 0) {
    for (const [key, item] of Object.entries(value)) leafValues(item, childPath(path, key), into);
    return into;
  }
  into.set(path, JSON.stringify(value));
  return into;
}

/**
 * The site's current file against the one the upgrade generated; `null` when the current file is not JSONC this
 * module can read (the caller refuses then: what would change is unknown).
 */
export function compareWranglerConfigs(current: string, generated: string): WranglerComparison | null {
  let currentValue: unknown;
  try {
    currentValue = parseJsonc(current);
  } catch {
    return null;
  }
  const before = leafValues(currentValue, "", new Map());
  const after = leafValues(parseJsonc(generated), "", new Map());
  const retiredHere = retiredSettings(currentValue);
  const isRetired = (path: string) => retiredHere.some((setting) => isInsideSetting(path, setting));
  const dropped: string[] = [];
  const changed: WranglerChange[] = [];
  const retired: string[] = [];
  for (const [path, from] of before) {
    const to = after.get(path);
    if (to === undefined && isRetired(path)) retired.push(path);
    else if (to === undefined) dropped.push(path);
    else if (to !== from) changed.push({ path, from, to });
  }
  const added = [...after].filter(([path]) => !before.has(path)).map(([path, to]) => ({ path, to }));
  return { dropped, changed, added, retired };
}
