"use client";

import { useId, useRef, useState } from "react";
import { animationProblems, type ProblemOptions } from "@/lib/animation/checks";
import { tileStyleSheet } from "@/lib/animation/css-tiles";
import {
  NUMBER_RANGES,
  applyChange,
  controlsFor,
  curveOf,
  DEFAULT_DIRECTION,
  effectsInPickerOrder,
  groupsOf,
  numberDefault,
  presetCurve,
  siteGroupsFor,
  type Change,
  type Control,
  type Notice,
  type PanelContext,
  type SiteGroup,
  type SiteGroupElement,
} from "@/lib/animation/edit";
import type { Animation, ComponentAnimation } from "@/lib/animation/schema";
import { AUTOMATIC_PLAY_LIMIT, EASING_PRESETS, FLASH_MIN_CYCLE, LOAD_ENTRANCE_LIMIT, animationTone, effectOptions, type GroupName } from "@/lib/animation/vocabulary";
import { ui } from "@/lib/ui-text";
import { fieldSizeClass } from "./field-size";
import { CurveEditor } from "./animation-curve-editor";
import {
  CHOICE_NAMES,
  DIRECTION_NAMES,
  DROP_REASONS,
  EASING_NAMES,
  EFFECT_NAMES,
  GROUP_HINTS,
  GROUP_TITLES,
  TONE_LABELS,
  TONE_WARNINGS,
  VARIANT_NAMES,
  noticeText,
  problemText,
} from "./animation-labels";
import { fieldMeta } from "./field-kit";
import { NumberSliderField } from "./number-slider-field";
import { KitStyles } from "./ui-kit/kit-styles";
import { useNumberDraft } from "./use-number-draft";

/**
 * The «Κίνηση» panel (RS-ANIM-05, design 10): one panel for a section, a freeform element, a part of «Σύνθεση» and a site component kind.
 * Four tabs after the groups, each an effect picker of live tiles (calm effects first) and the settings of the chosen effect as a slider
 * paired with a number input; easing presets and the curve editor; «Αντιγραφή» / «Επικόλληση» between owners; «Επαναφορά στις ρυθμίσεις
 * του ιστότοπου». All the rules (which controls, what a change writes, the clamp of a load entrance, what a paste keeps) are in
 * `src/lib/animation/edit.ts`: this file draws them. It writes nothing by itself: `onChange` is called only when the Owner changed a
 * value, so opening it on an old preset (shown as its mapped value) leaves the document alone.
 */

interface AnimationPanelProps {
  context: PanelContext;
  /** What is shown: the stored animation, or an old preset as its mapped value. */
  value: Animation | undefined;
  /** The element's site kind default, when it receives one: its groups are shown as «Από τον ιστότοπο». */
  siteDefault?: ComponentAnimation;
  /** The element's kind and host, so a site group the server does not draw on it (no host, a host that moves it, a layer it cannot carry) is shown struck through. */
  siteElement?: SiteGroupElement;
  /** The next value, or null to delete the key. Called only after a change. */
  onChange: (next: Animation | null) => void;
  /** Plays the section's or part's entrance again in the preview. */
  onReplay?: () => void;
  /** The section holds «Χωρίς κίνηση»: what is stored inside does not play. */
  insideOffSection?: boolean;
  /** The element is a picture with no frame (`srcFrame: "free"`): a grow effect would spill over its neighbours. */
  freeImage?: boolean;
  /** The tab that opens first (default: the first group that holds an effect). */
  initialGroup?: GroupName;
}

/** The last animation copied, kept for as long as the editor is open so it can be pasted on another owner. */
let clipboard: Animation | null = null;

/** The path whose label and hint a field uses: the schema's own, one set for every owner (`editor-labels.el.ts`). */
function metaPath(group: GroupName, field: string): string {
  return group === "enter" ? `pages.sections.animation.enter.${field}` : `theme.motion.components.button.${group}.${field}`;
}

const fieldLabel = (group: GroupName, field: string) => fieldMeta(metaPath(group, field)).label;

/** The marks a tile carries so the same generated rules that draw the site move it (`css-tiles.ts`). */
function tileMarks(group: GroupName, effect: string): Record<string, string> {
  if (effect === "none") return {};
  if (group === "enter") return { "data-ra-enter": effect, "data-ra-state": "in" };
  if (group === "hover") return { "data-ra-hover": effect };
  if (group === "play") return { "data-ra-play": effect, "data-ra-play-on": "hover" };
  return { "data-ra-follow": effect };
}

function EffectTile({ group, effect, pressed, onPick, caption, struck, describedBy }: {
  group: GroupName;
  effect: string;
  pressed: boolean;
  onPick: () => void;
  /** A line under the name (the site's effect, on the «Από τον ιστότοπο» tile). */
  caption?: string;
  struck?: boolean;
  describedBy?: string;
}) {
  const card = useRef<HTMLDivElement>(null);
  const tone = effect === "none" ? "calm" : (effectOptions(group, effect)?.tone ?? "calm");
  const toneLabel = TONE_LABELS[tone];
  // An entrance plays when the tile is drawn, and again whenever the pointer or the keyboard arrives: the CSS animation restarts.
  const restart = () => {
    if (group !== "enter") return;
    card.current?.getAnimations().forEach((animation) => {
      animation.cancel();
      animation.play();
    });
  };
  return (
    <div ref={card} className="admin-anim-tile" data-tone={tone} {...tileMarks(group, effect)}>
      <button type="button" className="admin-anim-tile-button" aria-pressed={pressed} aria-describedby={describedBy} onClick={onPick} onPointerEnter={restart} onFocus={restart}>
        <span className="admin-anim-tile-sample" aria-hidden="true">
          <span />
          <span />
        </span>
        <span className={struck ? "admin-anim-tile-name admin-anim-struck" : "admin-anim-tile-name"}>{struck ? <s>{ui(EFFECT_NAMES[group][effect])}</s> : ui(EFFECT_NAMES[group][effect])}</span>
        {caption ? <span className="admin-anim-tile-caption">{caption}</span> : null}
        {toneLabel ? <span className="admin-anim-tone">{ui(toneLabel)}</span> : null}
      </button>
    </div>
  );
}

/** One group's effect picker: «Από τον ιστότοπο» (when the site gives the element one), «Καμία», the calm effects, then the labelled ones. */
function EffectPicker({ group, own, site, onChange }: { group: GroupName; own: { effect: string } | undefined; site: SiteGroup | undefined; onChange: (change: Change) => void }) {
  const id = useId();
  const reasonId = `${id}-reason`;
  return (
    <div className="field">
      <span id={`${id}-label`} className="field-label">
        {fieldMeta(metaPath(group, "effect")).label}
      </span>
      <p className="field-desc">{ui(GROUP_HINTS[group])}</p>
      <div className="admin-anim-tiles" role="group" aria-labelledby={`${id}-label`}>
        {site ? (
          <EffectTile
            group={group}
            effect={site.effect}
            pressed={site.inherited}
            caption={ui("Από τον ιστότοπο")}
            struck={site.droppedBecause !== null}
            describedBy={site.droppedBecause !== null ? reasonId : undefined}
            onPick={() => onChange({ type: "clear", group })}
          />
        ) : null}
        {effectsInPickerOrder(group).map((effect) => (
          <EffectTile key={effect} group={group} effect={effect} pressed={own?.effect === effect} onPick={() => onChange({ type: "effect", group, effect })} />
        ))}
      </div>
      {site?.droppedBecause ? (
        <p id={reasonId} className="field-desc">
          {ui("Από τον ιστότοπο: «{effect}» δεν εμφανίζεται εδώ, γιατί {reason}.", {
            effect: ui(EFFECT_NAMES[group][site.effect]),
            reason: ui(DROP_REASONS[site.droppedBecause] ?? site.droppedBecause),
          })}
        </p>
      ) : null}
    </div>
  );
}

/** «Επαναφορά» of one field: the field follows the level or the effect again. */
export function ResetField({ name, onReset }: { name: string; onReset: () => void }) {
  return (
    <button type="button" className="button-ghost admin-anim-reset" onClick={onReset} aria-label={ui("Επαναφορά: {name}", { name })}>
      {ui("Επαναφορά")}
    </button>
  );
}

const UNIT_TEXT: Readonly<Record<string, string>> = { ms: "ms", px: "px", "%": "%", times: "×" };

/** A slider and a number input of one range. The slider writes as it moves; the number writes when it is a value in range, and says so when it is not. */
function NumberControl({ group, field, effect, stored, level, enterExtra, onSet }: {
  group: GroupName;
  field: string;
  effect: string;
  stored: number | undefined;
  level: PanelContext["level"];
  enterExtra: PanelContext["enterExtra"];
  onSet: (value: number | undefined) => void;
}) {
  const range = NUMBER_RANGES[group][field];
  const fallback = numberDefault(group, field, effect, level, enterExtra);
  const meta = fieldMeta(metaPath(group, field));
  return (
    <NumberSliderField
      attribute={{ name: "data-anim-field", value: field }}
      label={meta.label}
      unit={UNIT_TEXT[range.unit]}
      sliderName={meta.label}
      hint={meta.description}
      range={range}
      shown={stored ?? fallback.value}
      headExtra={() =>
        stored === undefined ? (
          <span className="field-desc">{fallback.fromLevel ? ui("από το επίπεδο") : ui("προεπιλογή του εφέ")}</span>
        ) : (
          <ResetField name={meta.label} onReset={() => onSet(undefined)} />
        )
      }
      onSet={onSet}
    />
  );
}

/** The text of one option of a small list. */
function optionName(field: string, effect: string, option: string): string {
  if (field === "direction") return DIRECTION_NAMES[option] ?? option;
  if (field === "variant") return VARIANT_NAMES[`${effect}:${option}`] ?? option;
  return CHOICE_NAMES[field]?.[option] ?? option;
}

function ChoiceControl({ group, control, effect, stored, onSet }: {
  group: GroupName;
  control: Extract<Control, { type: "choice" }>;
  effect: string;
  stored: string | undefined;
  onSet: (value: string | undefined) => void;
}) {
  const id = useId();
  const meta = fieldMeta(metaPath(group, control.field));
  const hasPlain = control.plain !== null;
  const absent = stored === undefined;
  const fallback = control.field === "direction" ? (DEFAULT_DIRECTION[effect] ?? control.options[0]) : control.options[0];
  const value = absent ? (hasPlain ? "" : fallback) : stored;
  return (
    <div className="field admin-anim-field" data-anim-field={control.field}>
      <div className="admin-anim-field-head">
        <label className="field-label" htmlFor={id}>
          {meta.label}
        </label>
        {!absent && !hasPlain ? <ResetField name={meta.label} onReset={() => onSet(undefined)} /> : null}
      </div>
      <select id={id} className="field-input field-size-fit" value={value} aria-describedby={`${id}-desc`} onChange={(event) => onSet(event.target.value === "" ? undefined : event.target.value)}>
        {hasPlain ? <option value="">{ui(control.field === "direction" ? DIRECTION_NAMES.none : (VARIANT_NAMES[`${effect}:`] ?? ""))}</option> : null}
        {control.options.map((option) => (
          <option key={option} value={option}>
            {ui(optionName(control.field, effect, option))}
          </option>
        ))}
      </select>
      <p id={`${id}-desc`} className="field-desc">
        {meta.description}
      </p>
    </div>
  );
}

function ToggleControl({ group, field, defaultOn, stored, onSet }: { group: GroupName; field: string; defaultOn: boolean; stored: boolean | undefined; onSet: (value: boolean | undefined) => void }) {
  const id = useId();
  const meta = fieldMeta(metaPath(group, field));
  return (
    <div className="field admin-anim-field" data-anim-field={field}>
      <div className="admin-anim-field-head">
        <label className="field-toggle">
          <input type="checkbox" checked={stored ?? defaultOn} aria-describedby={`${id}-desc`} onChange={(event) => onSet(event.target.checked)} />
          <span className="field-label">{meta.label}</span>
        </label>
        {stored !== undefined ? <ResetField name={meta.label} onReset={() => onSet(undefined)} /> : null}
      </div>
      <p id={`${id}-desc`} className="field-desc">
        {meta.description}
      </p>
    </div>
  );
}

/** The default curve of a group's effect: the preset a stored-less easing means, so the editor starts where the site draws it. */
function defaultPreset(group: GroupName, effect: string): (typeof EASING_PRESETS)[number] {
  if (group === "enter") return "soft";
  if (group === "hover") return "easeOut";
  return effect === "shake" || effect === "flash" ? "linear" : "easeInOut";
}

const CUSTOM = "custom";

/** Easing: a preset list with «Όπως το εφέ» (no value) and «Δική μου καμπύλη», which opens the curve editor. */
function EasingControl({ group, effect, stored, onSet }: { group: GroupName; effect: string; stored: unknown; onSet: (value: unknown) => void }) {
  const id = useId();
  const custom = typeof stored === "object" && stored !== null;
  const value = custom ? CUSTOM : typeof stored === "string" ? stored : "";
  const label = ui("Καμπύλη κίνησης");
  function choose(next: string) {
    if (next === "") onSet(undefined);
    else if (next === CUSTOM) onSet(presetCurve(typeof stored === "string" ? (stored as (typeof EASING_PRESETS)[number]) : defaultPreset(group, effect)) ?? presetCurve("ease"));
    else onSet(next);
  }
  return (
    <div className="field admin-anim-field" data-anim-field="easing">
      <label className="field-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="field-input field-size-fit" value={value} onChange={(event) => choose(event.target.value)}>
        <option value="">{ui("Όπως το εφέ")}</option>
        {EASING_PRESETS.map((preset) => (
          <option key={preset} value={preset}>
            {ui(EASING_NAMES[preset])}
          </option>
        ))}
        <option value={CUSTOM}>{ui("Δική μου καμπύλη")}</option>
      </select>
      {custom ? <CurveEditor curve={curveOf(stored, defaultPreset(group, effect))} onChange={(curve) => onSet(curve)} /> : null}
    </div>
  );
}

/** The repeat of a play: a count, and «Συνεχώς» where the trigger allows it (the hover). */
function RepeatControl({ infinite, stored, onSet }: { infinite: boolean; stored: number | "infinite" | undefined; onSet: (value: number | "infinite" | undefined) => void }) {
  const id = useId();
  const meta = fieldMeta(metaPath("play", "repeat"));
  const range = NUMBER_RANGES.play.repeat;
  const endless = stored === "infinite";
  const count = stored === undefined || stored === "infinite" ? 1 : stored;
  const draft = useNumberDraft({ value: endless ? undefined : count, storedText: endless ? "" : String(count), min: range.min, max: range.max, step: 1, onSet });
  return (
    <div className="field admin-anim-field" data-anim-field="repeat">
      <div className="admin-anim-field-head">
        <label className="field-label" htmlFor={`${id}-count`}>
          {meta.label}
        </label>
        {stored !== undefined ? <ResetField name={meta.label} onReset={() => onSet(undefined)} /> : null}
      </div>
      <div className="admin-anim-pair">
        <input
          type="range"
          className="admin-anim-slider"
          min={range.min}
          max={range.max}
          step={1}
          disabled={endless}
          value={count}
          aria-label={meta.label}
          aria-describedby={`${id}-desc`}
          onChange={(event) => onSet(Number(event.target.value))}
        />
        <input
          id={`${id}-count`}
          type="number"
          className={`field-input admin-anim-number ${fieldSizeClass("", "number")}`}
          min={range.min}
          max={range.max}
          step={1}
          disabled={endless}
          value={draft.text}
          aria-describedby={`${id}-desc`}
          aria-invalid={draft.note !== null ? true : undefined}
          onChange={draft.onChange}
          onBlur={draft.onBlur}
        />
        {infinite ? (
          <label className="field-toggle">
            <input type="checkbox" checked={endless} onChange={(event) => onSet(event.target.checked ? "infinite" : undefined)} />
            <span>{ui("Συνεχώς")}</span>
          </label>
        ) : null}
      </div>
      <p id={`${id}-desc`} className="field-desc">
        {meta.description}
      </p>
      {draft.note ? (
        <p role="status" className="save-status save-status-warn">
          {draft.note}
        </p>
      ) : null}
    </div>
  );
}

/** The controls of the chosen effect of one group. */
function GroupControls({ group, own, context, onChange }: { group: GroupName; own: Record<string, unknown>; context: PanelContext; onChange: (change: Change) => void }) {
  const effect = String(own.effect);
  const set = (field: string) => (value: unknown) => onChange({ type: "set", group, field, value });
  return (
    <>
      {controlsFor(group, own, context).map((control) => {
        if (control.type === "number") {
          return <NumberControl key={control.field} group={group} field={control.field} effect={effect} stored={own[control.field] as number | undefined} level={context.level} enterExtra={context.enterExtra} onSet={set(control.field)} />;
        }
        if (control.type === "choice") {
          return <ChoiceControl key={control.field} group={group} control={control} effect={effect} stored={own[control.field] as string | undefined} onSet={set(control.field)} />;
        }
        if (control.type === "toggle") {
          return <ToggleControl key={control.field} group={group} field={control.field} defaultOn={control.defaultOn} stored={own[control.field] as boolean | undefined} onSet={set(control.field)} />;
        }
        if (control.type === "repeat") {
          return <RepeatControl key="repeat" infinite={control.infinite} stored={own.repeat as number | "infinite" | undefined} onSet={set("repeat")} />;
        }
        return <EasingControl key="easing" group={group} effect={effect} stored={own.easing} onSet={set("easing")} />;
      })}
    </>
  );
}

const DEVICE_LIST = [
  { id: "phone", label: "Κινητό" },
  { id: "tablet", label: "Tablet" },
  { id: "desktop", label: "Υπολογιστής" },
] as const;

/** «Κίνηση ανά συσκευή» and what a visitor who asked for less motion gets: the two top-level settings of an animation. */
function Everywhere({ value, onChange }: { value: Animation | undefined; onChange: (change: Change) => void }) {
  const id = useId();
  const reduced = fieldMeta("theme.motion.components.button.reducedMotion");
  return (
    <fieldset className="spec-group admin-anim-everywhere">
      <legend>{ui("Κίνηση ανά συσκευή")}</legend>
      <p className="field-desc">{ui("Διαλέξτε σε ποιες συσκευές παίζει η κίνηση (τουλάχιστον μία).")}</p>
      {DEVICE_LIST.map((device) => (
        <label key={device.id} className="field-toggle">
          {/* A tick means the motion plays here; the document still stores the devices that stay still (`stillOn`). */}
          <input type="checkbox" checked={value?.stillOn?.[device.id] !== true} onChange={(event) => onChange({ type: "still", device: device.id, on: !event.target.checked })} />
          <span>{ui(device.label)}</span>
        </label>
      ))}
      <div className="field">
        <label className="field-label" htmlFor={id}>
          {reduced.label}
        </label>
        <select id={id} className="field-input field-size-fit" value={value?.reducedMotion ?? "none"} aria-describedby={`${id}-desc`} onChange={(event) => onChange({ type: "reducedMotion", value: event.target.value === "fade" ? "fade" : undefined })}>
          <option value="none">{ui("Καμία κίνηση")}</option>
          <option value="fade">{ui("Μόνο σταδιακή εμφάνιση")}</option>
        </select>
        <p id={`${id}-desc`} className="field-desc">
          {reduced.description}
        </p>
      </div>
    </fieldset>
  );
}

/** The warnings that belong to a group: the checks of `animationProblems` and the tone label of design 8. */
function GroupWarnings({ group, value, context, insideOffSection, freeImage }: { group: GroupName; value: Animation | undefined; context: PanelContext; insideOffSection: boolean; freeImage: boolean }) {
  const warnings = groupWarningList(group, value, context, insideOffSection, freeImage);
  // Always in the page, so a warning that appears is announced (a live region inserted with its text is often not read);
  // hidden while empty so it adds no gap. The region wraps the list, so the <ul> keeps its list role.
  return (
    <div role="status" className={warnings === null ? "visually-hidden" : undefined}>
      {warnings}
    </div>
  );
}

/** The list `GroupWarnings` shows, or null when the group has nothing to warn about. */
function groupWarningList(group: GroupName, value: Animation | undefined, context: PanelContext, insideOffSection: boolean, freeImage: boolean) {
  if (value === undefined) return null;
  const options: ProblemOptions = { insideOffSection, freeImage, enterExtra: context.enterExtra };
  // The warning about a section that is off is about the whole element, whatever tab it is on: it is shown on each group's tab (its own group is the entrance).
  const problems = animationProblems(value, context.owner, options).filter((problem) => problem.group === group || problem.id === "inside_off_section");
  const own = value[group];
  const tone = own ? animationTone({ [group]: own }, context.level) : "calm";
  const toneWarning = TONE_WARNINGS[tone];
  if (problems.length === 0 && !toneWarning) return null;
  const numbers = { loadLimit: LOAD_ENTRANCE_LIMIT, flashMinimum: FLASH_MIN_CYCLE, playLimit: AUTOMATIC_PLAY_LIMIT };
  return (
    <ul className="admin-anim-warnings">
      {toneWarning ? <li className="save-status save-status-warn">{ui(toneWarning)}</li> : null}
      {problems.map((problem) => (
        <li key={`${problem.id}-${problem.group}`} className="save-status save-status-warn">
          {problemText(problem, numbers)}
        </li>
      ))}
    </ul>
  );
}

function Toolbar({ canReplay, onCopy, onPaste, onReset, onReplay }: { canReplay: boolean; onCopy: () => void; onPaste: () => void; onReset: () => void; onReplay?: () => void }) {
  return (
    <div className="admin-anim-toolbar" role="group" aria-label={ui("Ενέργειες κίνησης")}>
      <button type="button" className="button-ghost" onClick={onCopy}>
        {ui("Αντιγραφή")}
      </button>
      <button type="button" className="button-ghost" onClick={onPaste}>
        {ui("Επικόλληση")}
      </button>
      <button type="button" className="button-ghost" onClick={onReset}>
        {ui("Επαναφορά στις ρυθμίσεις του ιστότοπου")}
      </button>
      {canReplay && onReplay ? (
        <button type="button" className="button-ghost" onClick={onReplay}>
          {ui("Αναπαραγωγή ξανά")}
        </button>
      ) : null}
    </div>
  );
}

/** The first tab with a stored effect, else the first tab. */
function firstGroup(groups: readonly GroupName[], value: Animation | undefined): GroupName {
  return groups.find((group) => value?.[group] !== undefined) ?? groups[0];
}

/** The tab row of the groups, when there is more than one group; nothing otherwise. */
function AnimationPanelTabs({ id, groups, group, onChoose }: { id: string; groups: readonly GroupName[]; group: GroupName; onChoose: (name: GroupName) => unknown }) {
  if (groups.length <= 1) return null;
  return (
    <>
      <KitStyles />
      <div className="admin-anim-tabs kit-tabs" role="tablist" aria-label={ui("Κίνηση")}>
        {groups.map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            id={`${id}-tab-${name}`}
            aria-selected={name === group}
            aria-controls={`${id}-panel`}
            tabIndex={name === group ? 0 : -1}
            onClick={() => onChoose(name)}
            onKeyDown={(event) => {
              const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
              if (step === 0) return;
              event.preventDefault();
              const next = groups[(groups.indexOf(name) + step + groups.length) % groups.length];
              onChoose(next);
              document.getElementById(`${id}-tab-${next}`)?.focus();
            }}
          >
            {ui(GROUP_TITLES[name])}
          </button>
        ))}
      </div>
    </>
  );
}

export function AnimationPanel({ context, value, siteDefault, siteElement, onChange, onReplay, insideOffSection = false, freeImage = false, initialGroup }: AnimationPanelProps) {
  const id = useId();
  const groups = groupsOf(context);
  const [chosen, setChosen] = useState<GroupName>(() => initialGroup ?? firstGroup(groups, value));
  const group = groups.includes(chosen) ? chosen : groups[0];
  const [status, setStatus] = useState<string | null>(null);
  const siteGroups = siteElement === undefined ? [] : siteGroupsFor(value, siteDefault, groups, siteElement);

  function store(next: Animation | null) {
    if (JSON.stringify(next) !== JSON.stringify(value ?? null)) onChange(next);
  }

  function apply(change: Change) {
    const applied = applyChange(value, change, context);
    setStatus(applied.notices.length > 0 ? applied.notices.map((notice: Notice) => noticeText(notice, fieldLabel)).join(" ") : null);
    store(applied.animation);
  }

  function copy() {
    if (value === undefined) {
      setStatus(ui("Δεν υπάρχει κίνηση για αντιγραφή."));
      return;
    }
    clipboard = JSON.parse(JSON.stringify(value)) as Animation;
    setStatus(ui("Η κίνηση αντιγράφηκε."));
  }

  function paste() {
    if (clipboard === null) {
      setStatus(ui("Δεν έχει αντιγραφεί κάποια κίνηση ακόμη."));
      return;
    }
    const applied = applyChange(value, { type: "paste", animation: clipboard }, context);
    setStatus(applied.notices.length > 0 ? applied.notices.map((notice) => noticeText(notice, fieldLabel)).join(" ") : ui("Η κίνηση επικολλήθηκε."));
    store(applied.animation);
  }

  function reset() {
    setStatus(ui("Η κίνηση επανήλθε στις ρυθμίσεις του ιστότοπου."));
    store(null);
  }

  const own = value?.[group] as Record<string, unknown> | undefined;
  return (
    <section className="admin-anim" aria-label={ui("Κίνηση")}>
      <style href="restoria-animation-tiles" precedence="medium">
        {tileStyleSheet()}
      </style>
      <Toolbar canReplay={group === "enter"} onCopy={copy} onPaste={paste} onReset={reset} onReplay={onReplay} />
      <p role="status" className={status ? "save-status save-status-ok" : "visually-hidden"}>
        {status ?? ""}
      </p>
      <AnimationPanelTabs id={id} groups={groups} group={group} onChoose={setChosen} />
      <div role={groups.length > 1 ? "tabpanel" : undefined} id={`${id}-panel`} aria-labelledby={groups.length > 1 ? `${id}-tab-${group}` : undefined} className="admin-anim-group">
        <EffectPicker key={`${group}-picker`} group={group} own={own as { effect: string } | undefined} site={siteGroups.find((entry) => entry.group === group)} onChange={apply} />
        {own ? <GroupControls key={`${group}-controls`} group={group} own={own} context={context} onChange={apply} /> : null}
        <GroupWarnings group={group} value={value} context={context} insideOffSection={insideOffSection} freeImage={freeImage} />
      </div>
      <Everywhere value={value} onChange={apply} />
    </section>
  );
}
