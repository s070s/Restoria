import type { FieldSpec, VariantOption } from "../field-spec";
import {
  PHONE_SIZE_DEFAULT,
  PHONE_SIZES,
  SECTION_SIZES,
  SIZE_DEFAULT,
  SIZE_PHONE_PROP,
  SIZE_PROP,
  type PhoneSize,
  type SectionSize,
} from "../section-size";
import { GRAIN_PROP, GRAIN_TONES, SECTION_TONES, type SectionTone } from "../tone";

/**
 * The field builders the spec files share (plan 34, DESIGN §3.4): the four plain kinds almost every section
 * uses, and the two fields nearly every section opens with — its kicker and its title. One definition, so a
 * kicker is labelled and introduced the same way in every section's form; what differs per section — what
 * happens when the field is left empty — is the builder's argument.
 */

/** A bilingual pair, as a spec's `defaults` hold their copy. */
export type Pair = { el: string; en: string };

/** An empty bilingual text — a fresh object each time, so a new row's texts never share one. */
export const emptyText = (): Pair => ({ el: "", en: "" });

/** A bilingual one-line text. */
export const text = (name: string, label: string, description: string): FieldSpec => ({ name, kind: "text", localized: true, label, description });

/** A bilingual paragraph. */
export const paragraph = (name: string, label: string, description: string): FieldSpec => ({
  name,
  kind: "text",
  localized: true,
  multiline: true,
  label,
  description,
});

/** A bilingual long text the site draws as rich text (`RichText`): bold, italic, links, lists, a sub-heading. */
export const richParagraph = (name: string, label: string, description: string): FieldSpec => ({
  name,
  kind: "text",
  localized: true,
  multiline: true,
  rich: true,
  label,
  description,
});

/** A text stored as one plain string: a link, a name, one language of a per-language bag. */
export const plain = (name: string, label: string, description: string): FieldSpec => ({ name, kind: "text", localized: false, label, description });

/** A `content/media` photo. `frame`: its picker also offers «Ελεύθερη» (stored as `<name>Frame`). */
export const image = (name: string, label: string, description: string, frame?: "photo" | "icon"): FieldSpec => ({
  name,
  kind: "media",
  label,
  description,
  ...(frame ? { frame } : {}),
});

/**
 * The small line over a section's title; `description` is the whole hint, in one piece. It opens with «Η σύντομη
 * φράση, με κεφαλαία γράμματα, πάνω από τον τίτλο.» and says what the site shows when the kicker is left empty.
 * Every hint is written out in full at its call site, not glued from shared sentences, because a text built when
 * the spec loads is no literal and so cannot have an English entry (`ui-text`). A section whose title has no
 * fallback promotes its kicker to the heading when the title is empty (`SectionHeading`, ported from the
 * dr-deigmatias fork): the kicker's and the title's hints say so.
 */
export const kicker = (description: string): FieldSpec => text("kicker", "Υπέρτιτλος", description);

/** A section's title; `description` says which title it is and what an empty one does (also written out in full). */
export const title = (description: string): FieldSpec => text("title", "Τίτλος", description);

/**
 * The fields a section's heading opens with, in the order every form shows them: the kicker, the title and, when
 * `introDescription` is given, the short intro line under the title. Each hint is written out in full at the call
 * site (see `kicker`). A renderer without a kicker fallback (the cv, ported from the dr-deigmatias fork) says so in
 * its kicker hint.
 */
export function headingFields(kickerDescription: string, titleDescription: string, introDescription?: string): FieldSpec[] {
  const fields = [kicker(kickerDescription), title(titleDescription)];
  if (introDescription !== undefined) fields.push(text("intro", "Πρόλογος", introDescription));
  return fields;
}

const TONE_LABELS: Record<SectionTone, string> = {
  plain: "Χωρίς φόντο",
  surface: "Απαλό φόντο",
  tint: "Απαλό χρώμα",
  fade: "Ήπια διαβάθμιση",
  glow: "Χρωματική διαβάθμιση",
};

/**
 * A section's background (`tone.ts`), with that section's own default (the one that renders its markup before plan
 * 34). One label set for every section, so the owner meets the same words wherever the setting appears.
 */
function toneField(fallback: SectionTone): FieldSpec {
  return {
    name: "tone",
    kind: "choice",
    group: "style",
    options: SECTION_TONES.map((value) => ({ value, label: TONE_LABELS[value] })),
    default: fallback,
    label: "Φόντο",
    description:
      "Το χρώμα πίσω από την ενότητα. Απαλό φόντο: ξεχωρίζει ελαφρά από τις διπλανές. Χωρίς φόντο: όπως η σελίδα. Απαλό χρώμα και διαβαθμίσεις: από τα χρώματα του ιστότοπου, πάντα ευανάγνωστα, σε φωτεινό και σκούρο θέμα.",
  };
}

/** The faint fabric grain over a flat colour background (`section-grain.ts`), offered while the background is one of `GRAIN_TONES`. */
export function grainField(unset: SectionTone): FieldSpec {
  return {
    name: GRAIN_PROP,
    kind: "toggle",
    group: "style",
    default: false,
    showIf: { prop: "tone", values: GRAIN_TONES, unset },
    label: "Υφή",
    description:
      "Μια απαλή υφή υφάσματος πάνω στο χρώμα της ενότητας, αντί για επίπεδο χρώμα. Ισχύει για «Απαλό φόντο» και «Απαλό χρώμα». Στην εκτύπωση φαίνεται το επίπεδο χρώμα.",
  };
}

/** The background choice and its grain switch, as every section that offers a background draws them. */
export function toneFields(fallback: SectionTone): FieldSpec[] {
  return [toneField(fallback), grainField(fallback)];
}

const SIZE_LABELS: Record<SectionSize, string> = {
  small: "Μικρό",
  normal: "Κανονικό",
  large: "Μεγάλο",
};
const PHONE_SIZE_LABELS: Record<PhoneSize, string> = { same: "Όπως παραπάνω", ...SIZE_LABELS };

/**
 * A section's «Μέγεθος» and its phone value (plan 42, `section-size.ts`): how big the section's cards, icons, texts
 * and gaps are. One pair of fields for every section that offers it, so the owner meets the same words everywhere.
 */
export function sizeFields(): FieldSpec[] {
  return [
    {
      name: SIZE_PROP,
      kind: "choice",
      group: "style",
      subgroup: "size",
      options: SECTION_SIZES.map((value) => ({ value, label: SIZE_LABELS[value] })),
      default: SIZE_DEFAULT,
      label: "Μέγεθος",
      description:
        "Πόσο μεγάλα δείχνουν οι κάρτες, τα εικονίδια, οι φωτογραφίες, τα κείμενα και τα κενά της ενότητας. Μικρό: πιο πυκνά. Μεγάλο: πιο αραιά. Ο τίτλος δεν αλλάζει.",
    },
    {
      name: SIZE_PHONE_PROP,
      kind: "choice",
      group: "style",
      subgroup: "size",
      options: PHONE_SIZES.map((value) => ({ value, label: PHONE_SIZE_LABELS[value] })),
      default: PHONE_SIZE_DEFAULT,
      label: "Στο κινητό",
      description:
        "Όπως παραπάνω: το ίδιο μέγεθος με το «Μέγεθος». Με «Μικρό» οι κάρτες και οι φωτογραφίες μπαίνουν πιο πυκνά, όπου η ενότητα τις έχει (π.χ. οι κάρτες υπηρεσιών δύο σε κάθε σειρά). Δείτε το στην προεπισκόπηση «Κινητό».",
    },
  ];
}

/**
 * A variant's options from a table keyed by every keyword (a missing one fails `tsc`), in `order` — the section's
 * keyword list where the field spec has one, otherwise the table's own order.
 */
export function variantOptions<K extends string>(
  table: Record<K, Omit<VariantOption, "value">>,
  order: readonly K[] = Object.keys(table) as K[],
): VariantOption[] {
  return order.map((value) => ({ value, ...table[value] }));
}
