import { partHoverIsOff, withoutPartHover } from "@/lib/animation/edit";
import { PART_SPECS, type PartStyleField } from "@/lib/field-specs/parts";
import { backgroundShortfall, textColorShortfall, type ContrastShortfall } from "./role-contrast";
import type { Part } from "./schema";
import type { Background, TextColor } from "./tokens";
import { childrenOf, deviceValue, resetDeviceValue, setBoxLayout, setDeviceValue, type StyleDevice } from "./tree-edit";

/*
 * Writing a part's style tokens for the preview's device (D2), and «Γρήγορα» (plan 42 phase 4, DESIGN §4.2): ready
 * style sets that set several tokens of a box at once. A set writes each token by the same device rule as its own
 * chip (`writeDeviceOf`), and a set whose colours would not read is refused with the reason (§2.5,
 * `role-contrast.ts`). Pure, so the chips, the sets and the tests share one rule.
 */

type ThemeTokens = Record<string, { light: string; dark: string }>;

/** Where a style field's value is written when the preview shows `device`: its own device, or the desktop base. */
export function writeDeviceOf(field: PartStyleField, device: StyleDevice): StyleDevice {
  if (field.devices === "all") return device;
  if (field.devices === "desktop-phone" && device !== "tablet") return device;
  if (field.devices === "phone-only") return "phone";
  return "desktop";
}

/** The device whose value `device` inherits (phone ← tablet ← desktop). */
function previousDevice(device: StyleDevice): StyleDevice {
  return device === "phone" ? "tablet" : "desktop";
}

/** The value a style field shows on `device`, its default when nothing is stored. */
export function shownStyleValue(part: Part, field: PartStyleField, device: StyleDevice): unknown {
  const stored = deviceValue(part, field.name, field.home, device).value;
  return stored ?? field.default;
}

/**
 * The part with a style field set for `device`. A value the device would inherit anyway removes its own (only what
 * differs is stored, D2); a box's layout goes through `setBoxLayout` (the free grid's rule).
 */
export function withStyleValue(part: Part, field: PartStyleField, device: StyleDevice, value: unknown): Part {
  if (field.name === "layout" && part.kind === "box") return setBoxLayout(part, device, String(value));
  if (device !== "desktop" && value === shownStyleValue(part, field, previousDevice(device))) return resetDeviceValue(part, field.name, device);
  // A switch turned off on the desktop is no value at all: the part's markup stays the plainest.
  if (device === "desktop" && field.kind === "toggle" && value === false) return setDeviceValue(part, field.name, field.home, device, undefined);
  return setDeviceValue(part, field.name, field.home, device, value);
}

/** A ready style set of a box: its name (≤ 2 words), what it does, and the tokens it sets. */
export interface StyleSet {
  id: string;
  label: string;
  description: string;
  /** Box style token → value; a token left out keeps what the box has. `hover: "none"` is no chip any more: it takes the box's hover effect away (the old key and the animation's hover group, RS-ANIM-05). */
  values: Readonly<Record<string, string>>;
}

export const STYLE_SETS: readonly StyleSet[] = [
  {
    id: "card",
    label: "Κάρτα",
    description: "Επιφάνεια με λεπτή γραμμή, στρογγυλές γωνίες, απαλή σκιά και άνετο εσωτερικό κενό.",
    values: { background: "surface", border: "line", radius: "m", shadow: "soft", padding: "l", gap: "s" },
  },
  {
    id: "band",
    label: "Λωρίδα",
    description: "Απαλό φόντο σε όλο το πλάτος, χωρίς γραμμή και σκιά, με μεγάλο εσωτερικό κενό.",
    values: { background: "subtle", border: "none", radius: "none", shadow: "none", width: "full", padding: "xl", gap: "m" },
  },
  {
    id: "quiet",
    label: "Ήσυχο",
    description: "Χωρίς φόντο, γραμμή, σκιά και εφέ: μόνο τα στοιχεία του κουτιού.",
    values: { background: "none", border: "none", radius: "none", shadow: "none", hover: "none" },
  },
  {
    id: "frame",
    label: "Πλαίσιο",
    description: "Χωρίς φόντο, με λεπτή γραμμή, λίγο στρογγυλές γωνίες και μεσαίο εσωτερικό κενό.",
    values: { background: "none", border: "line", radius: "s", shadow: "none", padding: "m" },
  },
  {
    id: "accent",
    label: "Έμφαση",
    description: "Το χρώμα έμφασης του θέματος, με στρογγυλές γωνίες και άνετο εσωτερικό κενό.",
    values: { background: "accent", border: "none", radius: "m", shadow: "none", padding: "l" },
  },
];

/** The set token that is the box's hover effect (the animation panel's now, not a chip). */
const HOVER_TOKEN = "hover";

/** A box's style field by its token name (every token a set names is one of them, but `HOVER_TOKEN`). */
function boxField(name: string): PartStyleField | undefined {
  return PART_SPECS.box.style.find((field) => field.name === name);
}

/** The box with every token of `set` written for `device`, each by its own field's device rule (one change). */
export function applyStyleSet(box: Part, set: StyleSet, device: StyleDevice): Part {
  let next = box;
  for (const [name, value] of Object.entries(set.values)) {
    if (name === HOVER_TOKEN) {
      if (value === "none") next = withoutPartHover(next);
      continue;
    }
    const field = boxField(name);
    if (field) next = withStyleValue(next, field, writeDeviceOf(field, device), value);
  }
  return next;
}

/** Whether the box already shows every token of `set` on `device` (its button is then pressed). */
export function styleSetMatches(box: Part, set: StyleSet, device: StyleDevice): boolean {
  return Object.entries(set.values).every(([name, value]) => {
    if (name === HOVER_TOKEN) return value !== "none" || partHoverIsOff(box);
    const field = boxField(name);
    return field !== undefined && shownStyleValue(box, field, writeDeviceOf(field, device)) === value;
  });
}

/** Why a set is not offered: its own background, or a coloured text inside that would not read on it. */
export type StyleSetRefusal = { why: "background"; shortfall: ContrastShortfall } | { why: "inner-text"; shortfall: ContrastShortfall | "on-accent" };

/** The texts and icons that sit right on `box`'s background: not those inside a box with a background of its own. */
function partsOnBackground(box: Part): Part[] {
  const found: Part[] = [];
  for (const child of childrenOf(box)) {
    const ownBackground = child.kind === "box" ? child.style?.background : undefined;
    if (ownBackground && ownBackground !== "none") continue;
    found.push(child, ...partsOnBackground(child));
  }
  return found;
}

/** A part's chosen text colour (`auto` when it has none). */
function textColorOf(part: Part): TextColor {
  const style = part.style as Record<string, unknown> | undefined;
  const color = style?.textColor;
  return color === "muted" || color === "accent" ? color : "auto";
}

/** A title, a subtitle or an icon: large text, 3:1 (`role-contrast.ts`). */
function isLarge(part: Part): boolean {
  return part.kind === "icon" || (part.kind === "text" && (part.props.role === "title" || part.props.role === "subtitle"));
}

/**
 * Why `set` cannot be applied to `box` in the site's theme, or null. A set without a background of its own keeps
 * what is behind the box, so only its new background is checked, with the coloured texts that would sit on it.
 */
export function styleSetRefusal(themeTokens: ThemeTokens, box: Part, set: StyleSet): StyleSetRefusal | null {
  const background = set.values.background as Background | undefined;
  if (!background || background === "none") return null;
  const own = backgroundShortfall(themeTokens, background);
  if (own) return { why: "background", shortfall: own };
  for (const part of partsOnBackground(box)) {
    const color = textColorOf(part);
    const shortfall = textColorShortfall(themeTokens, color, background, isLarge(part));
    if (shortfall) return { why: "inner-text", shortfall };
  }
  return null;
}
