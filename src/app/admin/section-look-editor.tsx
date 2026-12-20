"use client";

import { BASE_PALETTE } from "@/lib/base-palette";
import { SECTION_BAND_COLOR_NAMES } from "@/lib/color-token-names";
import { bandColorValue } from "@/lib/contrast";
import type { Content } from "@/lib/schema";
import { useId, useState, type ReactNode } from "react";
import {
  BLEND_LENGTH_RANGE,
  DEFAULT_BLEND_LENGTH,
  DEFAULT_SECTION_BACKGROUND,
  effectiveFocusFloor,
  effectiveFocusReach,
  FOCUS_FLOOR_RANGE,
  FOCUS_REACH_RANGE,
  FOCUS_STRENGTHS,
  resolveFocusFloor,
  resolveFocusReach,
  resolveFocusStrength,
  resolveSectionBackground,
  resolveSectionFocus,
  resolveTintAmount,
  resolveTintStrength,
  SECTION_BAND_COLORS,
  SECTION_BAND_EDGES,
  SECTION_BAND_MAX_COLORS,
  tintAmountPercent,
  TINT_COLOR,
  TINT_PERCENT_RANGE,
  TINT_STRENGTHS,
  withBandColor,
  withBlendLength,
  withFocusFloor,
  withFocusReach,
  withFocusStrength,
  withSectionBackground,
  withSectionFocus,
  withTintPercent,
  withTintStrength,
  type NumberRange,
  type SectionBackground,
  type SectionBandColor,
  type SectionBandEdge,
  type FocusStrength,
  type SectionBandPattern,
  type SectionFocusMode,
  type TintAmount,
  type TintStrength,
} from "@/lib/section-look";
import { SECTION_LOOK_HINTS, type LookHint } from "@/lib/section-look-hints";
import { ui } from "@/lib/ui-text";
import { ResetField } from "./animation-panel";
import { MoreHint } from "./more-hint";
import { NumberSliderField } from "./number-slider-field";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

type Theme = Content["theme"];

/** The list value that removes a setting: the site keeps the look it has today. */
const NONE = "none";

/** The words of each choice: its keyword and the Greek text the list shows (the English is in `ui-text/en/site-look.ts`). */
const PATTERN_WORDS: Readonly<Record<string, string>> = {
  [NONE]: "Χωρίς (προεπιλογή)",
  alternate: "Εναλλαγή χρωμάτων",
  flow: "Ροή (απαλή διαβάθμιση)",
};
const TINT_WORDS: Readonly<Record<TintStrength, string>> = {
  soft: "Ήπια",
  medium: "Μέτρια",
  strong: "Έντονη",
};
const EDGE_WORDS: Readonly<Record<SectionBandEdge, string>> = {
  soft: "Απαλό (τα χρώματα ανακατεύονται στο όριο)",
  hard: "Καθαρό (σταθερή λωρίδα)",
  sheet: "Φύλλο (κάθε ενότητα πάνω στην προηγούμενη, με στρογγυλές γωνίες)",
};
const FOCUS_WORDS: Readonly<Record<string, string>> = {
  [NONE]: "Χωρίς (προεπιλογή)",
  fade: "Ξεθώριασμα",
};
/** The choices the list offers: the blur was dropped, so a stored `fadeBlur` (which now draws as `fade`) shows as «Ξεθώριασμα» and stays stored until another choice is made. */
const FOCUS_CHOICES: readonly string[] = [NONE, "fade"];
/** Feminine, to agree with «Ένταση». */
const FOCUS_STRENGTH_WORDS: Readonly<Record<FocusStrength, string>> = {
  soft: "Ήπια",
  strong: "Έντονη",
};
const COLOR_LABELS: readonly string[] = ["Πρώτο χρώμα", "Δεύτερο χρώμα", "Τρίτο χρώμα"];
const NO_COLOR = "Κανένα";

/** A colour's swatch: the theme's own light value of it, else the engine's base colour (a small square next to the list). */
function swatchColor(theme: Theme, color: SectionBandColor, strength: TintAmount): string {
  if (color === TINT_COLOR) {
    const palette = new Map(Object.entries(BASE_PALETTE));
    Object.entries(theme.tokens).forEach(([name, pair]) => palette.set(name.replace(/^--/, ""), pair.light));
    return bandColorValue(palette, color, strength) || "transparent";
  }
  return theme.tokens[`--${color}`]?.light ?? BASE_PALETTE[color] ?? "transparent";
}

/**
 * One row: a name, a list of choices, a short line saying what the choice changes (the rest behind «Περισσότερα»);
 * `swatch` draws a small colour square before the list. A `div`, not a `label`: the «Περισσότερα» button is not
 * allowed inside a label, so the name is a label of its own for the list.
 */
function LookRow({
  label,
  hint,
  keys,
  words,
  value,
  onChange,
  swatch,
}: {
  label: string;
  hint: LookHint;
  keys: readonly string[];
  words: Readonly<Record<string, string>>;
  value: string;
  onChange: (next: string) => void;
  swatch?: string;
}) {
  const selectId = useId();
  return (
    <div className="token-field">
      <label className="field-desc" htmlFor={selectId}>
        {ui(label)}
      </label>
      <span style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
        {swatch ? <span aria-hidden data-section-look-swatch="" style={{ width: "1.25rem", height: "1.25rem", borderRadius: "0.25rem", border: "1px solid currentColor", background: swatch, flex: "none" }} /> : null}
        <select id={selectId} className="field-input field-size-fit" aria-label={`${ui("Όψη ενοτήτων")}: ${ui(label)}`} value={value} onChange={(event) => onChange(event.target.value)}>
          {keys.map((key) => (
            <option key={key} value={key}>
              {ui(words[key] ?? key)}
            </option>
          ))}
        </select>
      </span>
      <span className="field-desc">
        <MoreHint hint={hint} about={ui(label)} />
      </span>
    </div>
  );
}

/**
 * One number of the look as a slider paired with a number box (the pair of the «Κίνηση» panel: `admin-anim-pair`, `admin-anim-slider`,
 * `animation-panel.tsx`), one value for every screen size. It shows `shown` (the stored number, else the preset's own); moving the
 * slider stores its whole number (`onSet`), and «Επαναφορά» (only while a number is stored) removes it (`onSet(null)`). While the box
 * is being typed in it keeps the typed text and stores only a whole number inside `range`, so a half-typed «1» is never turned into
 * the range's minimum under the cursor; an empty box stores nothing. Leaving the box clamps a number outside the range, stores it and
 * says which number was kept; the box then shows the stored number again.
 */
interface LookSliderProps {
  label: string;
  unit: string;
  hint: LookHint;
  range: Readonly<NumberRange>;
  shown: number;
  stored: boolean;
  onSet: (next: number | null) => void;
}

function LookSlider({ label, unit, hint, range, shown, stored, onSet }: LookSliderProps) {
  const shortHintId = useId();
  return (
    <NumberSliderField
      attribute={{ name: "data-section-look-slider", value: label }}
      label={ui(label)}
      unit={ui(unit)}
      sliderName={`${ui("Όψη ενοτήτων")}: ${ui(label)}`}
      hint={<MoreHint hint={hint} about={ui(label)} shortId={shortHintId} />}
      describedBy={shortHintId}
      range={range}
      shown={shown}
      headExtra={(clearNote) =>
        stored ? (
          <ResetField
            name={ui(label)}
            onReset={() => {
              clearNote();
              onSet(null);
            }}
          />
        ) : null
      }
      onSet={onSet}
    />
  );
}

/**
 * `[open, setOpen]` of «Ρύθμιση με ακρίβεια»: open at first while a number is stored, opened again when one becomes stored (an
 * undo, a typed value), and never closed by itself. Bound to the stored flag alone, it would fold the sliders away under the Owner
 * the moment «Επαναφορά» removed the last number (UXF2-B4-J review; the same rule as the UXF2-B4-H folds).
 */
function useExactFoldOpen(anyStored: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(anyStored);
  const [wasStored, setWasStored] = useState(anyStored);
  // React's "adjust state while rendering": compare with the previous render's flag, not with the open state.
  if (anyStored !== wasStored) {
    setWasStored(anyStored);
    if (anyStored) setOpen(true);
  }
  return [open, setOpen];
}

/**
 * The closed «Ρύθμιση με ακρίβεια» around the exact sliders (UXF2-B4-J). A component of its own, so `SectionLookEditor` stays
 * without hooks (its test calls it as a function and walks the sliders it returns).
 */
function ExactFold({ anyStored, children }: { anyStored: boolean; children: ReactNode }) {
  const [open, setOpen] = useExactFoldOpen(anyStored);
  return (
    <details open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary className="field-desc">{ui("Ρύθμιση με ακρίβεια")}</summary>
      {children}
    </details>
  );
}

/**
 * «Όψη ενοτήτων» (RS-SITE-LOOK-01): the band behind each section (`theme.sections.background`: pattern, up to three colours, edge)
 * and the focus while scrolling (`theme.sections.focus`, its strength `theme.sections.focusStrength`, offered only while the focus is on). Each choice is a normal theme edit (live preview, undo, saved with the
 * draft) through `withSectionBackground` / `withSectionFocus`, which store nothing for «Χωρίς». Four sliders with number boxes
 * (`LookSlider`) refine the presets: the tint's percent, the blend length (soft alternate edge only), the focus's lowest visibility and
 * its fade distance (only while the focus is on); picking a preset again removes the number(s) of its group. The preview frame shows the
 * bands; the focus is never drawn in the frame (a section being edited is never dimmed), only on the site.
 */
export function SectionLookEditor({ value, onChange }: { value: Theme; onChange: (next: Theme) => void }) {
  const background = resolveSectionBackground(value);
  const focus = resolveSectionFocus(value);
  const edit = (next: SectionBackground) => onChange(withSectionBackground(value, next));
  const startingPoint = background ?? DEFAULT_SECTION_BACKGROUND;
  const exactSliders: LookSliderProps[] = [];
  if (background?.colors.includes(TINT_COLOR)) {
    exactSliders.push({
      label: "Ένταση απόχρωσης (ακριβής)",
      unit: "%",
      hint: SECTION_LOOK_HINTS.tintExact,
      range: TINT_PERCENT_RANGE,
      shown: tintAmountPercent(resolveTintAmount(background)),
      stored: background.tintPercent !== undefined,
      onSet: (next) => edit(withTintPercent(background, next)),
    });
  }
  if (background?.pattern === "alternate" && background.edge === "soft") {
    exactSliders.push({
      label: "Μήκος μετάβασης",
      unit: "px",
      hint: SECTION_LOOK_HINTS.blendLength,
      range: BLEND_LENGTH_RANGE,
      shown: background.blendLength ?? DEFAULT_BLEND_LENGTH,
      stored: background.blendLength !== undefined,
      onSet: (next) => edit(withBlendLength(background, next)),
    });
  }
  if (focus !== null) {
    exactSliders.push(
      {
        label: "Ελάχιστη ορατότητα",
        unit: "%",
        hint: SECTION_LOOK_HINTS.focusFloor,
        range: FOCUS_FLOOR_RANGE,
        shown: effectiveFocusFloor(value),
        stored: resolveFocusFloor(value) !== undefined,
        onSet: (next) => onChange(withFocusFloor(value, next)),
      },
      {
        label: "Απόσταση εξασθένισης",
        unit: "% του ύψους της οθόνης",
        hint: SECTION_LOOK_HINTS.focusReach,
        range: FOCUS_REACH_RANGE,
        shown: Math.round(effectiveFocusReach(value)),
        stored: resolveFocusReach(value) !== undefined,
        onSet: (next) => onChange(withFocusReach(value, next)),
      },
    );
  }
  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Όψη ενοτήτων")}</SubgroupTitle>
      <p className="field-desc">
        <MoreHint hint={SECTION_LOOK_HINTS.note} about={ui("Όψη ενοτήτων")} />
      </p>
      {/* A row, not a field group: in a column each field would take its 9rem basis as height. */}
      <div className="token-row">
        {SectionLookEditorBandRows({ value, onChange, background, startingPoint, edit })}
        {SectionLookEditorFocusRows({ value, onChange, focus })}
        {SectionLookEditorExactSliders({ exactSliders })}
      </div>
    </div>
  );
}

/** The pattern, the band colours, the tint's strength and the edge: the choices of the band behind each section. */
function SectionLookEditorBandRows({
  value,
  onChange,
  background,
  startingPoint,
  edit,
}: {
  value: Theme;
  onChange: (next: Theme) => unknown;
  background: SectionBackground | null;
  startingPoint: SectionBackground;
  edit: (next: SectionBackground) => unknown;
}) {
  return (
    <>
      <LookRow
        label="Φόντο ενοτήτων"
        hint={SECTION_LOOK_HINTS.pattern}
        keys={[NONE, "alternate", "flow"]}
        words={PATTERN_WORDS}
        value={background?.pattern ?? NONE}
        onChange={(next) => onChange(withSectionBackground(value, next === NONE ? null : { ...startingPoint, colors: [...startingPoint.colors], pattern: next as SectionBandPattern }))}
      />
      {background
        ? Array.from({ length: Math.min(background.colors.length + 1, SECTION_BAND_MAX_COLORS) }, (_unused, slot) => {
            const chosen = background.colors[slot];
            return (
              <LookRow
                key={slot}
                label={COLOR_LABELS[slot]}
                hint={SECTION_LOOK_HINTS.colors}
                keys={slot === 0 ? SECTION_BAND_COLORS : [NONE, ...SECTION_BAND_COLORS]}
                words={{ ...SECTION_BAND_COLOR_NAMES, [NONE]: NO_COLOR }}
                value={chosen ?? NONE}
                swatch={chosen ? swatchColor(value, chosen, resolveTintAmount(background)) : undefined}
                onChange={(next) => edit(withBandColor(background, slot, next === NONE ? null : (next as SectionBandColor)))}
              />
            );
          })
        : null}
      {background?.colors.includes(TINT_COLOR) ? (
        <LookRow
          label="Ένταση απόχρωσης"
          hint={SECTION_LOOK_HINTS.tintStrength}
          keys={TINT_STRENGTHS}
          words={TINT_WORDS}
          value={resolveTintStrength(background)}
          onChange={(next) => edit(withTintStrength(background, next as TintStrength))}
        />
      ) : null}
      {background?.pattern === "alternate" ? (
        <LookRow
          label="Όριο ανάμεσα στις ενότητες"
          hint={SECTION_LOOK_HINTS.edge}
          keys={SECTION_BAND_EDGES}
          words={EDGE_WORDS}
          value={background.edge}
          onChange={(next) => edit({ ...background, colors: [...background.colors], edge: next as SectionBandEdge })}
        />
      ) : null}
    </>
  );
}

/** The focus while scrolling, and its strength while the focus is on. */
function SectionLookEditorFocusRows({
  value,
  onChange,
  focus,
}: {
  value: Theme;
  onChange: (next: Theme) => unknown;
  focus: SectionFocusMode | null;
}) {
  return (
    <>
      <LookRow
        label="Εστίαση στην κύλιση"
        hint={SECTION_LOOK_HINTS.focus}
        keys={FOCUS_CHOICES}
        words={FOCUS_WORDS}
        value={focus === null ? NONE : "fade"}
        onChange={(next) => onChange(withSectionFocus(value, next === NONE ? null : (next as SectionFocusMode)))}
      />
      {focus !== null ? (
        <LookRow
          label="Ένταση εστίασης"
          hint={SECTION_LOOK_HINTS.focusStrength}
          keys={FOCUS_STRENGTHS}
          words={FOCUS_STRENGTH_WORDS}
          value={resolveFocusStrength(value)}
          onChange={(next) => onChange(withFocusStrength(value, next as FocusStrength))}
        />
      ) : null}
    </>
  );
}

/** The exact sliders, behind one closed «Ρύθμιση με ακρίβεια». */
function SectionLookEditorExactSliders({ exactSliders }: { exactSliders: LookSliderProps[] }) {
  return (
    <>
      {exactSliders.length > 0 ? (
        // The Owner-built exact sliders (RS-LOOK-SLIDERS) stay, behind one closed «Ρύθμιση με ακρίβεια» (UXF2-B4-J); a value already stored opens it.
        <ExactFold anyStored={exactSliders.some((slider) => slider.stored)}>
          {exactSliders.map((slider) => (
            <LookSlider key={slider.label} {...slider} />
          ))}
        </ExactFold>
      ) : null}
    </>
  );
}
