/** How a short list of names (fields of expertise, accepted insurers) is drawn. `chips` renders today's markup. */
export const CHIP_LIST_VARIANTS = ["chips", "checklist"] as const;

/**
 * `chips` (default): centred rounded chips that fade in. `checklist`: a one / two-column list with a check mark per
 * name. Both are drawn from the expertise and insurance presets (`chipListBox`, plan 42 phase 3).
 */
export type ChipListVariant = (typeof CHIP_LIST_VARIANTS)[number];
