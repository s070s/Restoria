"use client";

import type { HTMLAttributes, ReactNode } from "react";
import { ui, type UiValues } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";

/** One choice of a segmented switch or a chip row. `label` is Greek (shown through `ui()`, with `values` for its `{n}`s). */
export interface ChoiceOption<T> {
  value: T;
  label: string;
  /** Fills the label's placeholders, e.g. a count: `{ n: 3 }`. */
  values?: UiValues;
  icon?: ReactNode;
  /** A tooltip (Greek, shown through `ui()`) saying what the choice holds, when its short name cannot. */
  title?: string;
}

interface ChoiceProps<T> {
  /** The group's accessible name (Greek). */
  label: string;
  options: readonly ChoiceOption<T>[];
  value: T;
  onChange: (value: T) => void;
  /**
   * Icons only (the words stay as each button's name): `true` always, `"compact"` below 1200 px
   * (`COMPACT_QUERY`). Options without an icon keep their words.
   */
  compactIcons?: boolean | "compact";
  /** Extra attributes for the group element, e.g. `{ "data-device-switch": "toolbar" }`. */
  groupProps?: HTMLAttributes<HTMLDivElement> & Record<`data-${string}`, string>;
}

/** The group's class: the look, plus the icon-only modifier. */
function groupClass(base: string, compactIcons: ChoiceProps<unknown>["compactIcons"]): string {
  if (compactIcons === true) return `${base} kit-segmented-icons`;
  if (compactIcons === "compact") return `${base} kit-segmented-compact`;
  return base;
}

/**
 * The buttons of a group: `aria-pressed` marks the chosen one; an icon-only button keeps its name in `aria-label`. A
 * `"compact"` group shows icons only below 1200 px, so its buttons carry the tooltip (`title`) at every width.
 */
function ChoiceButtons<T>({ options, value, onChange, compactIcons }: ChoiceProps<T>) {
  return options.map((option) => {
    const text = ui(option.label, option.values);
    const iconOnly = compactIcons === true && option.icon !== undefined;
    const tooltip = option.title ? ui(option.title) : compactIcons && option.icon !== undefined ? text : undefined;
    return (
      <button
        key={String(option.value)}
        type="button"
        aria-pressed={option.value === value}
        aria-label={option.icon !== undefined ? text : undefined}
        title={tooltip}
        onClick={() => onChange(option.value)}
      >
        {option.icon}
        {iconOnly ? null : <span className="kit-segmented-text">{text}</span>}
      </button>
    );
  });
}

/** A row of mutually exclusive buttons in one pill (`role="group"` + `aria-pressed`). */
export function Segmented<T>(props: ChoiceProps<T>) {
  return (
    <div role="group" aria-label={ui(props.label)} {...props.groupProps} className={groupClass("kit-segmented", props.compactIcons)}>
      <KitStyles />
      <ChoiceButtons {...props} />
    </div>
  );
}

/** The same choice as separate chips, which wrap onto more lines. */
export function Chips<T>(props: ChoiceProps<T>) {
  return (
    <div role="group" aria-label={ui(props.label)} {...props.groupProps} className="kit-chips">
      <KitStyles />
      <ChoiceButtons {...props} compactIcons={false} />
    </div>
  );
}
