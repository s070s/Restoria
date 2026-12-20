import { useId, type ReactNode } from "react";
import { useConsentLabels, type ConsentLabels } from "@/components/shared/consent-frames";
import { NO_SITE_DATA, type PartsData } from "@/lib/parts/parts-data";
import type { PresetTree, RecipeValue } from "@/lib/parts/recipes";
import type { Part } from "@/lib/parts/schema";
import type { FormErrorTexts } from "@/lib/submit";
import { drawTree, NO_WORDS } from "./draw-part";
import { useFormErrorTexts } from "./form-error-texts";
import { useListLabels } from "./list-labels";
import { ALL_PARTS } from "./render-part";

/** A tree the user built: every class comes from its tokens. */
const NO_RECIPES: Readonly<Record<string, RecipeValue>> = {};

/** A preset has no free grid, so its cells need no per-section id prefix (and the section calls no `useId`). */
const PRESET_SCOPE = "preset";

interface PartsSectionProps {
  /** The tree ready to draw (`partsTree`: components placed, lists expanded, binds replaced); null draws nothing. */
  tree: Part | null;
  /** "h1" when this is a page's first section: its first title is the page's h1. */
  as: "h1" | "h2";
  /** What the parts draw from besides their props (`partsData`, from the readers). */
  data: PartsData;
  /** A preset's recipes by part id (engine code only, never content). */
  recipes?: Readonly<Record<string, RecipeValue>>;
}

/**
 * A «Σύνθεση» section (plan 42 phase 2, DESIGN-PHASES-2-5 §2): its part tree drawn by plain render functions inside
 * this one sync component, which reads the consent wording once. Server markup only: a page loads client code just
 * for the video, map, form or reveal it really shows (today's small islands).
 */
export function PartsSection({ tree, as, data, recipes = NO_RECIPES }: PartsSectionProps) {
  const consent = useConsentLabels();
  const lists = useListLabels();
  const formErrors = useFormErrorTexts();
  // A prefix for the free grid's cell ids, unique per section, so two sections never place each other's cells.
  const scope = `parts${useId().replace(/[^A-Za-z0-9_-]/g, "")}`;
  if (!tree) return null;
  return drawTree(tree, as, { data, recipes, words: { consent, lists, formErrors }, scope, drawers: ALL_PARTS });
}

/**
 * A section drawn from its preset (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2), called by the section's own component:
 * a plain function (no hook), so the markup sits at the depth the old markup had and every generated id stays put.
 * A null preset (nothing to show) draws nothing. A preset of words alone (no picture, action, form or map) needs no
 * site data; one with a map passes the consent wording its component read (`useConsentLabels`), one with a form its
 * refusal texts (`useFormErrorTexts`).
 */
export function drawPreset(preset: PresetTree | null, as: "h1" | "h2", data: PartsData = NO_SITE_DATA, consent: ConsentLabels = NO_WORDS.consent, formErrors: FormErrorTexts = NO_WORDS.formErrors): ReactNode {
  if (!preset) return null;
  return drawTree(preset.tree, as, { data, recipes: preset.recipes, words: { ...NO_WORDS, consent, formErrors }, scope: PRESET_SCOPE, drawers: ALL_PARTS });
}
