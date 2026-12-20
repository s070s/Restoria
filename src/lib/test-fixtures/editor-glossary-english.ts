import { EDITOR_GLOSSARY, type GlossaryEntry } from "@/lib/editor-glossary";

/** Lint oracle (UXF3-C6-05): `ui-text-lint.test.ts` checks every English value with it; the shipped code never reads English back. A retired English name an English value still uses (any case), with the glossary name it belonged to, or `null`. */
export function retiredEnglishIn(english: string, glossary: readonly GlossaryEntry[] = EDITOR_GLOSSARY): { retired: string; use: string } | null {
  const lowered = english.toLowerCase();
  for (const entry of glossary) {
    const retired = (entry.retiredEnglish ?? []).find((name) => lowered.includes(name.toLowerCase()));
    if (retired) return { retired, use: entry.english };
  }
  return null;
}
