import {
  CONTACT_FORM_FORM_CLASS,
  CONTACT_FORM_INTRO_CLASS,
  CONTACT_FORM_SECTION_CLASS,
  CONTACT_FORM_TITLE_CLASS,
  type PresetTree,
  type RecipeValue,
} from "../recipes";
import type { Part } from "../schema";

/*
 * `contact-form` as a preset tree (plan 42 phase 3, DESIGN-PHASES-2-5 §3.2): a heading and a sentence over one form
 * part (today's `DefinitionForm` island, unchanged), in one fade-in block. Drawn byte for byte like the section's old
 * markup (`parts-equivalence-wave-c.test.ts` proves it).
 */

/** What the section reads: its props (the section draws nothing at all without the form they name). */
interface ContactFormInput {
  title?: string;
  intro?: string;
  /** The `forms[]` entry to draw (the registry's default is "contact"). */
  formId: string;
  consentText?: string;
  disabledNotice?: string;
}

/**
 * A text the old section drew only when set. An empty one keeps its place among the block's children with no recipe,
 * so it draws nothing and the parts after it keep their old place (the ids `useId` gives the form stay the same).
 */
function optionalText(id: string, role: "title" | "paragraph", text: string | undefined, className: string, recipes: Record<string, RecipeValue>): Part {
  if (text) recipes[id] = className;
  return { id, kind: "text", props: { role, text: text ?? "" } };
}

/** The section as a part tree. */
export function contactFormPreset({ title, intro, formId, consentText, disabledNotice }: ContactFormInput): PresetTree {
  const recipes: Record<string, RecipeValue> = {
    // The block alone, as the old markup held it: the Turnstile box keeps its `useId` id.
    "contact-form": { className: CONTACT_FORM_SECTION_CLASS, onlyChild: true },
    "contact-form-block": { className: "", tag: "reveal" },
    "contact-form-form": CONTACT_FORM_FORM_CLASS,
  };
  const form: Part = { id: "contact-form-form", kind: "form", props: { formId, consentText, disabledNotice } };
  const block: Part = {
    id: "contact-form-block",
    kind: "box",
    children: [
      optionalText("contact-form-title", "title", title, CONTACT_FORM_TITLE_CLASS, recipes),
      optionalText("contact-form-intro", "paragraph", intro, CONTACT_FORM_INTRO_CLASS, recipes),
      form,
    ],
  };
  return { tree: { id: "contact-form", kind: "box", children: [block] }, recipes };
}
