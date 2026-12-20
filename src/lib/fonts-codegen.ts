/**
 * The generated fonts module (engine-doctor-parity spec §3.1, p17-34) — the
 * pure half.
 *
 * `next/font` only accepts literal loader calls at module scope, and declaring
 * every typeface a client might pick would preload all of them, so
 * `scripts/generate-fonts.mjs` writes the gitignored `src/generated/fonts.ts`
 * from `content.json`'s `theme.fonts` (at `predev` and `prebuild`). This file
 * turns the parsed `theme.fonts` into that module's source text. It touches no
 * disk and no network, so it is unit-tested as a string.
 *
 * Two roles are read, `heading` and `body`; any other key is ignored. Each
 * keeps the CSS variable `globals.css`'s `@theme` block already maps —
 * `heading` → `--font-display`, `body` → `--font-inter` (the name predates
 * `theme.fonts`; keeping it means that block does not change):
 *
 * - `google` → a `next/font/google` call named after the family (`Playfair
 *   Display` → `Playfair_Display`), with `weight` from `weights` (left out
 *   when empty, which is only right for a variable family) and the `latin` +
 *   `greek` subsets — narrowed to the ones the family has, see `GoogleSubsets`.
 *   When the site stores that font (the editor writes it to `content/fonts/`
 *   at publish, `stored-fonts.ts`), a `next/font/local` call on the stored
 *   files instead, so the build never asks Google for it (plan 39 A4); a font
 *   the site does not store still comes from Google, as before. A family the
 *   engine carries itself (`bundled-fonts.ts`, e.g. Unageo, plan 40 F8) is a
 *   `next/font/local` call on the engine's own file in `public/fonts/`, with
 *   its whole weight range, whatever `weights` lists: never Google.
 * - `custom` → a `next/font/local` call on the file `url` names, always
 *   resolved inside `content/media/fonts/` (only the file name is used).
 * - `system` → nothing is loaded, and this module defines no CSS variable for
 *   the role either.
 *
 * When both roles load exactly the same font (the same Google family and
 * weights, the same font the engine carries, or the same custom file — the
 * doctor sites' Manrope), it is declared once, as `heading`'s `--font-display`, and `fontClassNames` adds
 * `SHARED_FONT_CLASS`, for which `globals.css` points `--font-inter` at it
 * (plan 39 A17): one set of `@font-face` rules instead of two identical ones.
 *
 * A document that sets neither role (and stores neither default font) gets `export * from "@/app/fonts"`. Those
 * calls stay in `src/app/fonts.ts`, so the class idents next/font puts on
 * `<html>` — they derive from the calling file's path — stay byte-identical
 * for a site with no fonts of its own. A role the document leaves
 * unset while the other is set keeps the engine's typeface (Inter for `body`,
 * EB Garamond for `heading`, the two `fonts.ts` declares): repeated as a call
 * here rather than imported, because importing `fonts.ts` would load both
 * fonts, used or not.
 *
 * A role that is present but incomplete — a `google` font with a blank family,
 * a `custom` one with no `url` — is what the `/admin` style editor's "add
 * font" button leaves behind until it is filled in, so it counts as unset (and
 * is reported in `warnings`) instead of failing the build. A value that is
 * present but cannot be used — a family that is not a Google family name, a
 * `url` that names no file — throws, naming the field.
 */
import { bundledFont, bundledWeightRange, type BundledFont } from "@/lib/bundled-fonts";
import type { Content } from "@/lib/schema";

type Fonts = Content["theme"]["fonts"];
type FontRef = Fonts[string];

/** Where `scripts/generate-fonts.mjs` writes the module. `scripts/ensure-generated-fonts.mjs`
 * repeats this literal (it runs as `postinstall` under plain `node`, which
 * cannot import a `.ts` module) — keep the two in step; a mismatch fails `tsc`
 * on the next fresh clone, since nothing else resolves `@/generated/fonts`. */
export const GENERATED_FONTS_FILE = "src/generated/fonts.ts";

/** The module for a document that sets no fonts. `scripts/ensure-generated-fonts.mjs`
 * repeats this exact text (plain `node`, no `.ts` imports); `fonts-codegen.test.ts`
 * fails when the two drift. */
export const DEFAULT_FONTS_MODULE = 'export * from "@/app/fonts";\n';

/** The two roles that are read, in the order they are declared. */
export const FONT_ROLES = ["heading", "body"] as const;
export type FontRole = (typeof FONT_ROLES)[number];

/** The CSS variable `globals.css` reads for each role. */
export const FONT_ROLE_VARIABLES: Record<FontRole, string> = {
  heading: "--font-display",
  body: "--font-inter",
};

/** The class on `<html>` when one loader serves both roles: `globals.css` repeats it in the rule that sets
 * `--font-inter` to `var(--font-display)` — `fonts-codegen.test.ts` fails when the two drift. */
export const SHARED_FONT_CLASS = "restoria-shared-font";

/** Where a site stores its Google fonts (`stored-fonts.ts`), from the site's root. */
export const STORED_FONTS_FOLDER = "content/fonts";

/** A Google font the site stores: loaded with `next/font/local` from `STORED_FONTS_FOLDER`. */
export interface LocalFontFiles {
  /** One face per weight: its file in `STORED_FONTS_FOLDER`, and its weight as `next/font/local` declares it
   *  ("400", or "200 800" for a variable family's whole range). */
  readonly faces: readonly { readonly file: string; readonly weight: string }[];
  /** A serif family: its fallback font is measured against Times New Roman, as `next/font/google` does. */
  readonly serif: boolean;
}

/** The site's stored copy of a Google family with these weights, or `undefined` when it has none. */
export type StoredFontLookup = (family: string, weights: readonly number[]) => LocalFontFiles | undefined;

/** A Google font the generated module asks for. */
export interface GoogleFontRequest {
  readonly family: string;
  /** The weights to load; `[]` for every weight of a variable family. */
  readonly weights: readonly number[];
}

/** What a role uses when the document does not set it — the two typefaces
 * `src/app/fonts.ts` declares. */
const DEFAULT_FAMILIES: Record<FontRole, string> = {
  heading: "EB Garamond",
  body: "Inter",
};

/** The subsets requested for every Google font: the site is Greek and English. */
const WANTED_SUBSETS = ["latin", "greek"] as const;

/** The subsets a Google family offers, or `undefined` when it is not one.
 *
 * `next/font/google` fails the build on a subset the family does not have, and
 * most families have no Greek (1,824 of the 1,942 in Next 16.3.2's own metadata,
 * Playfair Display, Lora and Montserrat among them). With a lookup the call
 * asks only for the wanted subsets the family has, so such a family builds and
 * its Greek text falls back to the fallback stack (`warnings` says so). Without
 * a lookup, or for a family it does not know, both subsets are requested and
 * next reports the unknown family itself. */
type GoogleSubsets = (family: string) => readonly string[] | undefined;

type Loader =
  | { kind: "google"; family: string; weights: readonly number[] }
  | { kind: "bundled"; font: BundledFont }
  | { kind: "custom"; file: string }
  | { kind: "system" };

interface ResolvedRole {
  role: FontRole;
  loader: Loader;
  /** False when the role is unset (or incomplete) and the engine default fills in. */
  fromDocument: boolean;
  warnings: string[];
}

/** The result of generating the module. */
interface FontsModule {
  /** The full text of `src/generated/fonts.ts`. */
  source: string;
  /** One human-readable line per role, for the generator's log. */
  summary: string[];
  /** Things worth telling the operator that do not stop the build. */
  warnings: string[];
}

/** A plain Google Fonts family name, spaces collapsed, or `null`: only letters,
 * digits and single spaces, starting with a letter — every one of the 1,942
 * families in Next 16.3.2's metadata passes. The one rule for the build
 * (`googleFamily`) and the local editor's live fonts (`fonts-live.ts`). */
export function googleFamilyName(family: string): string | null {
  const name = family.trim().replace(/\s+/g, " ");
  return /^[A-Za-z][A-Za-z0-9]*(?: [A-Za-z0-9]+)*$/.test(name) ? name : null;
}

/** `Playfair Display` → `Playfair_Display`, the name `next/font/google` exports
 * it under. Only a `googleFamilyName` passes, so the result is always a plain
 * identifier and nothing a content file wrote can become code. */
function googleFamily(role: FontRole, family: string): { name: string; identifier: string } {
  const name = googleFamilyName(family);
  if (name === null) {
    throw new Error(
      `theme.fonts.${role}.family ${JSON.stringify(family)} is not a Google Fonts family name ` +
        `(letters, digits and single spaces only, starting with a letter)`,
    );
  }
  return { name, identifier: name.replace(/ /g, "_") };
}

/** The file a `custom` font's `url` names: its last path segment, which is
 * looked up in `content/media/fonts/` whatever directory the value spells. */
function customFile(role: FontRole, url: string): string {
  const file = url.trim().split("/").pop() ?? "";
  if (file === "" || file === "." || file === ".." || /[\\?#]/.test(file)) {
    throw new Error(
      `theme.fonts.${role}.url ${JSON.stringify(url)} does not name a font file under content/media/fonts/`,
    );
  }
  return file;
}

function resolveRole(role: FontRole, ref: FontRef | undefined): ResolvedRole {
  const engineDefault = (warnings: string[]): ResolvedRole => ({
    role,
    loader: { kind: "google", family: DEFAULT_FAMILIES[role], weights: [] },
    fromDocument: false,
    warnings,
  });
  if (!ref) return engineDefault([]);

  const incomplete = (what: string): ResolvedRole =>
    engineDefault([`theme.fonts.${role} is incomplete (${what}) — using the engine default, ${DEFAULT_FAMILIES[role]}.`]);

  switch (ref.source) {
    case "system":
      return { role, loader: { kind: "system" }, fromDocument: true, warnings: [] };
    case "custom": {
      const url = ref.url;
      if (url == null || url.trim() === "") return incomplete('source "custom" with no url');
      return { role, loader: { kind: "custom", file: customFile(role, url) }, fromDocument: true, warnings: [] };
    }
    case "google": {
      if (ref.family.trim() === "") return incomplete('source "google" with no family');
      const family = googleFamily(role, ref.family).name;
      // A family the engine carries is loaded from the engine's own file, never from Google (plan 40 F8).
      const bundled = bundledFont(family);
      if (bundled) return { role, loader: { kind: "bundled", font: bundled }, fromDocument: true, warnings: [] };
      return { role, loader: { kind: "google", family, weights: ref.weights ?? [] }, fromDocument: true, warnings: [] };
    }
    default:
      throw new Error(`theme.fonts.${role}.source ${JSON.stringify(ref.source)} is not "google", "custom" or "system"`);
  }
}

/** `["a", "b"]` with a space after the comma — the formatting the module's tests pin. */
const list = (items: readonly string[]): string => `[${items.map((item) => JSON.stringify(item)).join(", ")}]`;

/** A `next/font/local` call on font files: one `src` entry per face, in `folder` (from the repository's root; the
 * path is written from `src/generated/`), and Times New Roman as the fallback's measure for a serif, as
 * `next/font/google` picks. A stored Google font's files are in `STORED_FONTS_FOLDER`; a font the engine carries
 * has its own folder. */
function localCallSource(name: string, variable: string, folder: string, files: LocalFontFiles): string {
  const faces = files.faces.map((face) => {
    const path = JSON.stringify(`../../${folder}/${face.file}`);
    return `    { path: ${path}, weight: ${JSON.stringify(face.weight)}, style: "normal" },`;
  });
  const lines = [`const ${name} = localFont({`, "  src: [", ...faces, "  ],", `  ${variable},`];
  if (files.serif) lines.push('  adjustFontFallback: "Times New Roman",');
  lines.push("});");
  return lines.join("\n");
}

/** A font the engine carries as local files: its one file, with its whole weight range. */
function bundledFiles(font: BundledFont): LocalFontFiles {
  return { faces: [{ file: font.file, weight: bundledWeightRange(font) }], serif: false };
}

function callSource(
  resolved: ResolvedRole,
  subsetsOf: GoogleSubsets | undefined,
  stored: LocalFontFiles | undefined,
): { declaration: string; imports: "google" | "local"; identifier?: string } {
  const variable = `variable: ${JSON.stringify(FONT_ROLE_VARIABLES[resolved.role])}`;
  const name = `${resolved.role}Font`;
  const { loader } = resolved;

  if (loader.kind === "custom") {
    const src = `src: ${JSON.stringify(`../../content/media/fonts/${loader.file}`)}`;
    return { declaration: `const ${name} = localFont({\n  ${src},\n  ${variable},\n});`, imports: "local" };
  }

  if (loader.kind === "bundled") {
    return { declaration: localCallSource(name, variable, loader.font.folder, bundledFiles(loader.font)), imports: "local" };
  }

  if (loader.kind !== "google") throw new Error("a system font has no loader call");
  if (stored) return { declaration: localCallSource(name, variable, STORED_FONTS_FOLDER, stored), imports: "local" };
  const { name: family, identifier } = googleFamily(resolved.role, loader.family);
  const available = subsetsOf?.(family);
  const subsets = available ? WANTED_SUBSETS.filter((subset) => available.includes(subset)) : WANTED_SUBSETS;
  const args = [variable, `subsets: ${list(subsets)}`];
  if (loader.weights.length > 0) args.push(`weight: ${list(loader.weights.map(String))}`);
  return {
    declaration: `const ${name} = ${identifier}({\n${args.map((arg) => `  ${arg},`).join("\n")}\n});`,
    imports: "google",
    identifier,
  };
}

/** The weights as a set: `[700, 400]` and `[400, 700, 400]` load the same faces. */
export function weightsKey(weights: readonly number[]): string {
  return [...new Set(weights)].sort((first, second) => first - second).join(" ");
}

/** Two loaders that load exactly the same thing: the same Google family and weights, the same font the engine
 *  carries (its one file, whatever weights each role lists), or the same custom file. */
function sameLoader(first: Loader, second: Loader): boolean {
  if (first.kind === "google" && second.kind === "google") {
    return first.family === second.family && weightsKey(first.weights) === weightsKey(second.weights);
  }
  if (first.kind === "bundled" && second.kind === "bundled") return first.font.family === second.font.family;
  if (first.kind === "custom" && second.kind === "custom") return first.file === second.file;
  return false;
}

/** A role as the module declares it: what it loads, whether heading's loader serves it (A17), and the site's
 * stored copy of its Google font (A4). */
interface PlannedRole {
  readonly resolved: ResolvedRole;
  readonly sharesHeading: boolean;
  readonly stored: LocalFontFiles | undefined;
}

function describe({ resolved, sharesHeading, stored }: PlannedRole): string {
  const { role, loader, fromDocument } = resolved;
  if (sharesHeading) return `${role}: the same font as heading (one loader)`;
  if (loader.kind === "system") return `${role}: system font (nothing loaded)`;
  if (loader.kind === "custom") return `${role}: ${loader.file} (custom file)`;
  if (loader.kind === "bundled") return `${role}: ${loader.font.family} (carried by the engine, ${loader.font.folder}/)`;
  const where = stored ? `stored in ${STORED_FONTS_FOLDER}/` : "google";
  if (!fromDocument) return `${role}: ${loader.family} (engine default${stored ? `, ${where}` : ""})`;
  const weights = loader.weights.length > 0 ? `, weights ${loader.weights.join("/")}` : "";
  return `${role}: ${loader.family} (${where}${weights})`;
}

/** Each role with what decides its declaration: one loader for the same font twice, and the stored copy. */
function planRoles(roles: readonly ResolvedRole[], storedFonts: StoredFontLookup | undefined): PlannedRole[] {
  const [heading, body] = roles;
  const shared = sameLoader(heading.loader, body.loader);
  return roles.map((resolved) => {
    const { loader } = resolved;
    const stored = loader.kind === "google" ? storedFonts?.(loader.family, loader.weights) : undefined;
    return { resolved, sharesHeading: shared && resolved.role === "body", stored };
  });
}

/** What the generator's log says beyond the roles' own warnings: a family without Greek, and, on a site that
 * stores its fonts, a Google font it does not store (its build asks Google for it, as before). */
function plannedWarnings(planned: readonly PlannedRole[], subsetsOf: GoogleSubsets | undefined, storedFonts: StoredFontLookup | undefined): string[] {
  const warnings = planned.flatMap(({ resolved }) => resolved.warnings);
  for (const { resolved, sharesHeading, stored } of planned) {
    if (resolved.loader.kind !== "google") continue;
    const family = googleFamily(resolved.role, resolved.loader.family).name;
    if (resolved.fromDocument && subsetsOf?.(family)?.includes("greek") === false) {
      warnings.push(`theme.fonts.${resolved.role}: ${family} has no Greek subset — Greek text will use the fallback stack instead.`);
    }
    if (storedFonts && !stored && !sharesHeading) {
      warnings.push(`theme.fonts.${resolved.role}: ${family} is not stored in ${STORED_FONTS_FOLDER}/ — the build downloads it from Google.`);
    }
  }
  return warnings;
}

/** The `fontClassNames` expression: the declared loaders' variable classes, plus `SHARED_FONT_CLASS` when one
 * loader serves both roles. */
function classNamesSource(variables: readonly string[], shared: boolean): string {
  if (!shared && variables.length === 0) return '""';
  if (!shared && variables.length === 1) return variables[0];
  const parts = variables.map((variable) => `\${${variable}}`);
  if (shared) parts.push(SHARED_FONT_CLASS);
  return `\`${parts.join(" ")}\``;
}

/** The resolved `heading` and `body` roles, in `FONT_ROLES` order. */
function resolveRoles(fonts: Fonts): ResolvedRole[] {
  return FONT_ROLES.map((role) => resolveRole(role, Object.hasOwn(fonts, role) ? fonts[role] : undefined));
}

/**
 * The generated module for a parsed `theme.fonts`, with a log summary and any
 * warnings. `subsetsOf` narrows each Google font's subsets to the ones it has
 * (`GoogleSubsets`); `scripts/generate-fonts.mjs` builds it from Next's font
 * metadata. `storedFonts` answers which Google fonts the site stores in
 * `content/fonts/` (`stored-fonts.ts`); the script builds it from the site's
 * `content/fonts/fonts.json` when there is one.
 *
 * @throws when a role names a family or file that cannot be used
 */
export function fontsModule(fonts: Fonts, subsetsOf?: GoogleSubsets, storedFonts?: StoredFontLookup): FontsModule {
  const planned = planRoles(resolveRoles(fonts), storedFonts);
  const summary = planned.map(describe);
  const warnings = plannedWarnings(planned, subsetsOf, storedFonts);

  // Nothing of the document's own and nothing stored: the engine's src/app/fonts.ts, byte-identical idents.
  if (planned.every(({ resolved, stored }) => !resolved.fromDocument && !stored)) {
    return { source: DEFAULT_FONTS_MODULE, summary: ["theme.fonts sets no heading or body font — using src/app/fonts.ts"], warnings };
  }
  return { source: moduleSource(planned, subsetsOf), summary, warnings };
}

/** The module's text: the imports, one declaration per loader (none for a `system` role or a role heading's
 * loader serves), and `fontClassNames`. */
function moduleSource(planned: readonly PlannedRole[], subsetsOf: GoogleSubsets | undefined): string {
  const googleImports: string[] = [];
  let usesLocal = false;
  const declarations: string[] = [];
  const variables: string[] = [];
  for (const { resolved, sharesHeading, stored } of planned) {
    if (resolved.loader.kind === "system" || sharesHeading) continue;
    const call = callSource(resolved, subsetsOf, stored);
    declarations.push(call.declaration);
    variables.push(`${resolved.role}Font.variable`);
    if (call.identifier && !googleImports.includes(call.identifier)) googleImports.push(call.identifier);
    if (call.imports === "local") usesLocal = true;
  }

  const imports: string[] = [];
  if (googleImports.length > 0) imports.push(`import { ${googleImports.join(", ")} } from "next/font/google";`);
  if (usesLocal) imports.push('import localFont from "next/font/local";');

  const shared = planned.some((role) => role.sharesHeading);
  const classNames = classNamesSource(variables, shared);

  const blocks = [
    [
      "// Generated by scripts/generate-fonts.mjs from content/content.json (theme.fonts).",
      "// Gitignored and rewritten by `predev` and `prebuild` — edit theme.fonts, not this file.",
    ],
    imports,
    declarations,
    [
      "/** For `<html className>`: exposes the loaded fonts' CSS variables to the whole document. */",
      `export const fontClassNames = ${classNames};`,
    ],
  ];
  return `${blocks
    .filter((block) => block.length > 0)
    .map((block) => block.join(block === declarations ? "\n\n" : "\n"))
    .join("\n\n")}\n`;
}

/**
 * Every Google font the generated module asks for, once each (the same family and weights for both roles is one
 * font, A17), the engine's default for a role the document leaves unset included: what the editor stores in the
 * site (`publish/store-fonts.ts`), so each of them becomes a `next/font/local` call. A font the engine carries
 * (`bundled-fonts.ts`) is not one of them: its build already has its file.
 *
 * @throws when a role names a family or file that cannot be used, as `fontsModule` does
 */
export function googleFontRequests(fonts: Fonts): GoogleFontRequest[] {
  const requests: GoogleFontRequest[] = [];
  for (const { loader } of resolveRoles(fonts)) {
    if (loader.kind !== "google") continue;
    const known = requests.some((request) => sameLoader({ kind: "google", ...request }, loader));
    if (!known) requests.push({ family: loader.family, weights: loader.weights });
  }
  return requests;
}
