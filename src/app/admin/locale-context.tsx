"use client";

import { createContext, useContext, useMemo, useState, type ReactNode } from "react";
import { textLocaleFor } from "@/lib/text-language-shown";

export type EditorLocale = "el" | "en";

/**
 * The page-level EL/EN toggle (plan 15 task 7 / §3.7.1) — switches which
 * locale of every bilingual field is shown at once. A `LocalizedField`
 * reads this as its default, but keeps its own override so a single field
 * can still be flipped independently ("per-field EL/EN tabs as the
 * underlying mechanism").
 */
const LocaleContext = createContext<[EditorLocale, (next: EditorLocale) => void] | null>(null);

export function LocaleProvider({ children }: { children: ReactNode }) {
  const state = useState<EditorLocale>("el");
  return <LocaleContext.Provider value={state}>{children}</LocaleContext.Provider>;
}

interface TextLocaleScopeProps {
  /** The Owner's pick of the texts' language (the provider's own state). */
  pick: EditorLocale;
  setPick: (next: EditorLocale) => void;
  /** Whether the site has English on (`textLanguageShown`). */
  englishShown: boolean;
  children?: ReactNode;
}

/**
 * Hands everything below the language of the texts being edited: the Owner's pick, but Greek while the site has English off
 * (UXF2 V3-5), from the first render on. The pick itself is kept, so ticking English again gives it back; nothing stored in
 * the site changes.
 */
export function TextLocaleScope({ pick, setPick, englishShown, children }: TextLocaleScopeProps) {
  const locale = textLocaleFor(pick, englishShown);
  const value = useMemo<[EditorLocale, (next: EditorLocale) => void]>(() => [locale, setPick], [locale, setPick]);
  return <LocaleContext.Provider value={value}>{children}</LocaleContext.Provider>;
}

/**
 * Whether the site shows English (`identity.englishEnabled`). A Greek-only site is not asked for English, so the field kit says
 * «Λείπει το EN» only where English is on (UXF-35 review M3). Outside a provider English counts as on.
 */
export const EnglishEnabledContext = createContext<boolean>(true);

export function useEditorLocale(): [EditorLocale, (next: EditorLocale) => void] {
  const ctx = useContext(LocaleContext);
  if (!ctx) throw new Error("useEditorLocale must be used within a LocaleProvider");
  return ctx;
}
