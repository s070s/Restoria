import { EB_Garamond, Inter } from "next/font/google";

/**
 * The engine's default typefaces — Inter for the body, EB Garamond for
 * headings — declared once. `[locale]/layout.tsx` (the built site) and
 * `(control-plane)/admin/preview/layout.tsx` (the live preview — Unit 3 of the 2026-09-12
 * preview-fidelity design) do not import this file directly: they import
 * `@/generated/fonts`, which `scripts/generate-fonts.mjs` writes from
 * content.json's `theme.fonts` at `predev`/`prebuild` (the generator is
 * `src/lib/fonts-codegen.ts`; docs/developer/CONTENT-SCHEMA/ has the rules). When
 * `theme.fonts` sets neither a `heading` nor a `body` font, that
 * module is exactly `export * from "@/app/fonts"`, so these calls stay in this
 * file and the next/font class idents on `<html>`, which derive from the
 * calling file's path, are byte-identical to before the generator existed.
 * Either way both hosts mount the same loaders, subsets and CSS variables,
 * which `globals.css`'s `@theme` block maps to `--font-sans` / `--font-display`.
 *
 * `next/font/google` calls must be module-scope constants (Next's font
 * plugin rewrites them at build time), which is why this is a module and
 * not a function — and why a client's own fonts are a generated module of
 * literal calls, not a run-time lookup.
 *
 * `fonts-codegen.ts` repeats these two calls as the default for a role a
 * document leaves unset (importing this module there would load both fonts,
 * used or not) — keep the families and variable names in step with it.
 */
export const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin", "greek"],
});

const ebGaramond = EB_Garamond({
  variable: "--font-display",
  subsets: ["latin", "greek"],
});

/** For `<html className>`: exposes both variables to the whole document. */
export const fontClassNames = `${inter.variable} ${ebGaramond.variable}`;
