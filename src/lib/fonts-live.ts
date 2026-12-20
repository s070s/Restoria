import { bundledFont, bundledFontUrl, bundledWeightRange } from "@/lib/bundled-fonts";
import { FONT_ROLES, FONT_ROLE_VARIABLES, googleFamilyName } from "@/lib/fonts-codegen";
import type { Content } from "@/lib/schema";

/**
 * The local editor's live fonts (plan 34, DESIGN §3.5 "Live fonts"). A built site gets its typefaces from
 * `next/font` calls generated at build time (`fonts-codegen.ts`), so the preview of a workspace site — which
 * is not the engine's own document — would otherwise show the engine's fonts. With `liveFonts` the preview
 * frame loads the draft's Google fonts from a stylesheet link and points the two role variables at them.
 *
 * Pure: `googleFontsHref` builds the Google Fonts CSS URL, `bundledFontsCss` the `@font-face` rules of the fonts
 * the engine carries (`bundled-fonts.ts`, loaded from the editor's own `public/fonts/`, never from Google),
 * `fontVariables` the values of `--font-display` (heading) and `--font-inter` (body) — the same roles and
 * variables as the generated module. Only what is safe reaches any of them: a family must be a plain Google family
 * name (`fonts-codegen`'s own rule) or, for a `system` font, letters, digits, spaces and hyphens; a fallback stack
 * only CSS family characters. A `custom` font (a file under `content/media/fonts/`) is not loaded live; its role
 * keeps the engine's typeface.
 */

type Fonts = Content["theme"]["fonts"];

export const GOOGLE_FONTS_CSS = "https://fonts.googleapis.com/css2";
/** The `id` of the preview's live-fonts `<link>`. */
export const LIVE_FONTS_LINK_ID = "restoria-live-fonts";
/** The `id` of the preview's `<style>` with the `@font-face` rules of the fonts the engine carries. */
export const LIVE_BUNDLED_FONTS_ID = "restoria-live-bundled-fonts";

/** A `system` family the preview can name: letters, digits, spaces and hyphens. `font-check.ts` warns on others. */
export const SYSTEM_FAMILY = /^[A-Za-z0-9][A-Za-z0-9 -]*$/;
/** A fallback stack the preview uses: CSS family characters only. `font-check.ts` warns on others. */
export const FALLBACK_STACK = /^[A-Za-z0-9 ,"'-]+$/;

function familyName(font: Fonts[string]): string | null {
  if (font.source === "google") return googleFamilyName(font.family);
  const name = font.family.trim().replace(/\s+/g, " ");
  if (font.source === "system") return SYSTEM_FAMILY.test(name) ? name : null;
  return null;
}

/** The Google Fonts stylesheet URL for the heading and body roles (one `family=` per family, its weights
 *  merged and sorted), or null when neither role is a usable Google font. */
export function googleFontsHref(fonts: Fonts): string | null {
  const families = new Map<string, Set<number>>();
  for (const role of FONT_ROLES) {
    const font = fonts[role];
    if (!font || font.source !== "google") continue;
    const name = familyName(font);
    // A font the engine carries is not on Google: asking for it would fail the whole stylesheet (`bundledFontsCss`).
    if (!name || bundledFont(name)) continue;
    const weights = families.get(name) ?? new Set<number>();
    for (const weight of font.weights) if (Number.isInteger(weight) && weight >= 100 && weight <= 900) weights.add(weight);
    families.set(name, weights);
  }
  if (families.size === 0) return null;
  const params = [...families].map(([name, weights]) => {
    const list = [...weights].sort((a, b) => a - b);
    return `family=${name.replace(/ /g, "+")}${list.length > 0 ? `:wght@${list.join(";")}` : ""}`;
  });
  return `${GOOGLE_FONTS_CSS}?${params.join("&")}&display=swap`;
}

/**
 * The `@font-face` rules of the heading and body fonts the engine carries (`bundled-fonts.ts`), each once, or null
 * when neither is one: the preview loads the editor's own copy of the file the site's build uses, under the family's
 * name, so `fontVariables` points the role at it as at a Google font.
 */
export function bundledFontsCss(fonts: Fonts): string | null {
  const rules = new Map<string, string>();
  for (const role of FONT_ROLES) {
    const font = fonts[role];
    const name = font?.source === "google" ? familyName(font) : null;
    const bundled = name === null ? undefined : bundledFont(name);
    if (!bundled) continue;
    const descriptors = [
      `font-family: "${bundled.family}"`,
      `src: url("${bundledFontUrl(bundled)}") format("woff2")`,
      `font-weight: ${bundledWeightRange(bundled)}`,
      "font-style: normal",
      "font-display: swap",
    ];
    rules.set(bundled.family, `@font-face { ${descriptors.join("; ")}; }`);
  }
  return rules.size === 0 ? null : [...rules.values()].join("\n");
}

/** `--font-display` / `--font-inter` → `"Family", fallback` for each role the draft sets to a Google or
 *  system font. A role left out keeps the engine's typeface (the caller removes its inline value). */
export function fontVariables(fonts: Fonts): Record<string, string> {
  const variables: Record<string, string> = {};
  for (const role of FONT_ROLES) {
    const font = fonts[role];
    if (!font) continue;
    const name = familyName(font);
    if (!name) continue;
    const fallback = font.fallback.trim();
    variables[FONT_ROLE_VARIABLES[role]] = `"${name}", ${FALLBACK_STACK.test(fallback) ? fallback : "sans-serif"}`;
  }
  return variables;
}
