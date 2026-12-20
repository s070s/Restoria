"use client";

import { createContext, useContext, useId, useState, type ReactNode } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import type { PartStyleField } from "@/lib/field-specs/parts";
import { PART_ICON_NAMES } from "@/lib/part-icon-names";
import { clampCell } from "@/lib/freeform-canvas";
import { EXTERNAL_LINK, linkChoice, type PageLinkOption } from "@/lib/freeform-values";
import { GRID_COLUMNS, GRID_ROWS, LAYOUT_LIMITS } from "@/lib/layout-breakpoints";
import { LIST_SOURCE_FIELDS, SITE_BIND_PREFIX, SITE_FIELDS, type ListSource } from "@/lib/parts/bindings";
import type { Part, Place, Target } from "@/lib/parts/schema";
import { PART_ICONS } from "@/lib/parts/tokens";
import { shownStyleValue, withStyleValue, writeDeviceOf } from "@/lib/parts/style-sets";
import { deviceValue, resetDeviceValue, type StyleDevice } from "@/lib/parts/tree-edit";
import { safeHref } from "@/lib/safe-urls";
import { ui } from "@/lib/ui-text";
import { fieldMeta, FieldShell, NumberField, TextField } from "./field-kit";
import { SchematicSvg } from "./field-kit-lists";
import { ADDRESS_PATH } from "./link-target-field";
import { DeviceBadge } from "./ui-kit";

/**
 * The «Σύνθεση» tree editor's own widgets (plan 42 phase 2): the style chips of one token for the device the
 * preview shows (D2), where a button or a box leads, an icon of the parts' list, a saved component, a value taken
 * from the data (§2.6) and a part's place in a free grid. Each reads its label from the field specs
 * (`sections.parts.<kind>.<name>`, `fieldMeta`), like every field-kit widget.
 */

/** Styles of the widgets below, hoisted once into `<head>` by React. */
const STYLES = `
.part-style-head { display: flex; align-items: center; gap: 0.4rem; flex-wrap: wrap; }
.part-chips { display: flex; flex-wrap: wrap; gap: 0.35rem; }
.part-chip { display: inline-flex; align-items: center; gap: 0.35rem; min-height: 32px; padding: 0.2rem 0.6rem; border: 1px solid ${P.border}; border-radius: 999px; background: ${P.surface}; font-size: 0.8rem; cursor: pointer; }
.part-chip:has(input:checked) { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; background: ${P.accentBg}; }
.part-chip:has(input:disabled) { opacity: 0.5; cursor: not-allowed; }
.part-chip:has(input:focus-visible) { outline: 2px solid ${P.focus}; outline-offset: 2px; }
.part-chip input { margin: 0; }
.part-chip .variant-schematic { width: 2.2rem; aspect-ratio: 16 / 10; }
.part-override-dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: ${P.accent}; }
.part-reasons { margin: 0; padding-left: 1.1rem; font-size: 0.75rem; color: ${P.muted}; }
.part-place { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.5rem; }
@media (pointer: coarse) { .part-chip { min-height: 44px; } }
`;

export const PART_FIELD_STYLES = (
  <style href="restoria-parts-fields" precedence="medium">
    {STYLES}
  </style>
);

/** The device names the style group shows (the preview's own switch, `live-preview.tsx`). */
export const DEVICE_NAMES: Readonly<Record<StyleDevice, string>> = { desktop: "Υπολογιστής", tablet: "Tablet", phone: "Κινητό" };

/** The dot of a value this device keeps for itself, and «Επαναφορά», which lets it inherit again. */
function OverrideMark({ device, onReset, name }: { device: StyleDevice; onReset: () => void; name: string }) {
  return (
    <>
      <span className="part-override-dot" aria-hidden="true" title={ui("Δική τιμή")} />
      <span className="visually-hidden">{ui("Δική τιμή")}</span>
      <button type="button" className="button-ghost" onClick={onReset} aria-label={ui("Επαναφορά: {name} ({device})", { name, device: ui(DEVICE_NAMES[device]) })}>
        {ui("Επαναφορά")}
      </button>
    </>
  );
}

/** A part's yes/no style token: a checkbox with its device badge and override mark. */
function PartStyleControlToggle({
  id,
  label,
  description,
  checked,
  onToggle,
  badge,
  mark,
}: {
  id: string;
  label: string;
  description: string;
  checked: boolean;
  onToggle: (next: boolean) => unknown;
  badge: ReactNode;
  mark: ReactNode;
}) {
  return (
    <div className="field">
      <div className="part-style-head">
        <label className="field-toggle">
          <input type="checkbox" checked={checked} onChange={(event) => onToggle(event.target.checked)} aria-describedby={`${id}-desc`} />
          <span className="field-label">{label}</span>
        </label>
        {badge}
        {mark}
      </div>
      <p id={`${id}-desc`} className="field-desc">
        {description}
      </p>
    </div>
  );
}

/** A part's style token that is a choice of options (not a yes/no switch). */
type ChoiceStyleField = Extract<PartStyleField, { kind: "choice" }>;

/** The options of a choice token that are refused, each with the reason. */
type RefusedOption = { option: ChoiceStyleField["options"][number]; reason: string | null };

/** The chips of a choice token: one radio per option, a blocked one disabled. */
function PartStyleControlChips({
  id,
  field,
  current,
  refused,
  onPick,
}: {
  id: string;
  field: ChoiceStyleField;
  current: string;
  refused: readonly RefusedOption[];
  onPick: (next: unknown) => unknown;
}) {
  return (
    <div className="part-chips">
      {field.options.map((option) => {
        const blocked = refused.some((entry) => entry.option.value === option.value);
        const schematic = field.schematics?.[option.value];
        return (
          <label key={option.value} className="part-chip">
            <input
              type="radio"
              name={id}
              value={option.value}
              checked={option.value === current}
              disabled={blocked}
              onChange={() => onPick(field.numeric ? Number(option.value) : option.value)}
            />
            {schematic ? <SchematicSvg boxes={schematic} /> : null}
            <span>{ui(option.label)}</span>
          </label>
        );
      })}
    </div>
  );
}

/** The reasons under the chips: why each refused option is not offered. */
function PartStyleControlReasons({ refused }: { refused: readonly RefusedOption[] }) {
  return (
    <ul className="part-reasons">
      {refused.map(({ option, reason }) => (
        <li key={option.value}>{ui("«{option}»: {reason}", { option: ui(option.label), reason: reason ?? "" })}</li>
      ))}
    </ul>
  );
}

/**
 * One style token of a part as chips (a switch for a yes/no token), for the device the preview shows. `reasonFor`
 * names why an option is not offered (contrast, §2.5): that chip is disabled and the reason listed under the chips.
 */
export function PartStyleControl({
  kind,
  field,
  part,
  device,
  onChange,
  reasonFor,
}: {
  kind: string;
  field: PartStyleField;
  part: Part;
  device: StyleDevice;
  onChange: (next: Part) => void;
  reasonFor?: (value: string) => string | null;
}) {
  const id = useId();
  const path = `sections.parts.${kind}.${field.name}`;
  const meta = fieldMeta(path);
  const writeDevice = writeDeviceOf(field, device);
  const own = writeDevice !== "desktop" && deviceValue(part, field.name, field.home, writeDevice).own;
  const value = shownStyleValue(part, field, writeDevice);
  const write = (next: unknown) => onChange(withStyleValue(part, field, writeDevice, next));
  // A per-device value set on the tablet or the phone applies there only (plan 62 Phase 5): said beside its name.
  const badge = field.devices !== undefined ? <DeviceBadge device={writeDevice} /> : null;
  const mark = own ? <OverrideMark device={writeDevice} name={meta.label} onReset={() => onChange(resetDeviceValue(part, field.name, writeDevice as "tablet" | "phone"))} /> : null;
  if (field.kind === "toggle") {
    return <PartStyleControlToggle id={id} label={meta.label} description={meta.description} checked={value === true} onToggle={write} badge={badge} mark={mark} />;
  }
  const current = String(value);
  const refused = field.options
    .map((option) => ({ option, reason: reasonFor?.(option.value) ?? null }))
    .filter((entry) => entry.reason !== null && entry.option.value !== current);
  return (
    <div className="field" role="radiogroup" aria-labelledby={`${id}-label`} aria-describedby={`${id}-desc`}>
      <div className="part-style-head">
        <span id={`${id}-label`} className="field-label">
          {meta.label}
        </span>
        {badge}
        {mark}
      </div>
      <p id={`${id}-desc`} className="field-desc">
        {meta.description}
      </p>
      <PartStyleControlChips id={id} field={field} current={current} refused={refused} onPick={write} />
      {refused.length > 0 ? <PartStyleControlReasons refused={refused} /> : null}
    </div>
  );
}

// ---- where a button or a clickable box leads ------------------------------------------------------------------

const ACTION_BOOK = "action:book";
const ACTION_CALL = "action:call";
const POPUP_PREFIX = "popup:";

/** The picker's value for a stored target. */
function targetChoice(target: Target | undefined, pages: readonly PageLinkOption[]): string {
  if (!target || "bind" in target) return "";
  if (target.type === "action") return `action:${target.action}`;
  if (target.type === "popup") return POPUP_PREFIX + target.block;
  return linkChoice(target.href, pages);
}

/**
 * «Προορισμός»: a page of the site, an address typed by hand, the site's «Ραντεβού» or «Κλήση», or one of its
 * pop-up blocks. A typed address is written only once the site would follow it (`safeHref`), so the part never
 * holds a broken link while it is being typed. `optional` (a box's link) offers «— καμία —».
 */
export function PartTargetField({
  path,
  value,
  optional,
  pages,
  popups,
  onChange,
}: {
  path: string;
  value: Target | undefined;
  optional: boolean;
  pages: readonly PageLinkOption[];
  popups: readonly string[];
  onChange: (next: Target | undefined) => void;
}) {
  const storedHref = value && !("bind" in value) && value.type === "link" ? value.href : "";
  const [typing, setTyping] = useState<string | null>(null);
  const stored = targetChoice(value, pages);
  const choice = typing !== null ? EXTERNAL_LINK : stored;
  const address = typing ?? storedHref;

  function choose(next: string) {
    setTyping(next === EXTERNAL_LINK ? storedHref : null);
    if (next === EXTERNAL_LINK) return;
    if (next === "") onChange(undefined);
    else if (next === ACTION_BOOK) onChange({ type: "action", action: "book" });
    else if (next === ACTION_CALL) onChange({ type: "action", action: "call" });
    else if (next.startsWith(POPUP_PREFIX)) onChange({ type: "popup", block: next.slice(POPUP_PREFIX.length) });
    else onChange({ type: "link", href: next });
  }

  function type(next: string) {
    setTyping(next);
    if (safeHref(next) !== undefined) onChange({ type: "link", href: next });
  }

  const addressProblem = choice === EXTERNAL_LINK && address.trim() !== "" && safeHref(address) === undefined;
  return (
    <>
      <FieldShell path={path}>
        {(ids) => (
          <select id={ids.id} aria-describedby={ids.describedBy} className="field-input field-size-fit" value={choice} onChange={(event) => choose(event.target.value)}>
            {optional || stored === "" ? <option value="">{ui("— καμία —")}</option> : null}
            {pages.map((page) => (
              <option key={page.value} value={page.value}>
                {page.label}
              </option>
            ))}
            <option value={EXTERNAL_LINK}>{ui("Εξωτερικός σύνδεσμος")}</option>
            <option value={ACTION_BOOK}>{ui("Ραντεβού")}</option>
            <option value={ACTION_CALL}>{ui("Κλήση")}</option>
            {popups.map((block) => (
              <option key={block} value={POPUP_PREFIX + block}>
                {ui("Αναδυόμενο: {name}", { name: block })}
              </option>
            ))}
          </select>
        )}
      </FieldShell>
      {choice === EXTERNAL_LINK ? (
        <TextField
          path={ADDRESS_PATH}
          value={address}
          onChange={type}
          problem={addressProblem ? { text: ui("Η διεύθυνση δεν γράφτηκε ακόμη: ξεκινά με https://, mailto:, tel:, / ή #."), blocksSave: false } : null}
        />
      ) : null}
    </>
  );
}

// ---- an icon, a saved component -------------------------------------------------------------------------------

/** «Εικονίδιο»: one of the parts' icons (`optional`: «Χωρίς»). A picture stored by hand stays listed as it is. */
export function PartIconField({ path, value, optional, onChange }: { path: string; value: unknown; optional: boolean; onChange: (next: string | undefined) => void }) {
  const current = typeof value === "string" ? value : "";
  const known = (PART_ICONS as readonly string[]).includes(current);
  return (
    <FieldShell path={path}>
      {(ids) => (
        <select id={ids.id} aria-describedby={ids.describedBy} className="field-input field-size-fit" value={current} onChange={(event) => onChange(event.target.value || undefined)}>
          {optional || current === "" ? <option value="">{ui("Χωρίς")}</option> : null}
          {current !== "" && !known ? <option value={current}>{current}</option> : null}
          {PART_ICONS.map((icon) => (
            <option key={icon} value={icon}>
              {ui(PART_ICON_NAMES[icon])}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/**
 * The Greek names of the site's saved components, by block id (`componentNames`): the «Δομή» rows and the
 * «Στοιχείο» choice show a component by its name, never by its latin id (sale audit D8).
 */
export const ComponentNamesContext = createContext<Readonly<Record<string, string>>>({});

/** A saved component's name, or its id when it has none (a block that is not, or no longer, a component). */
export function useComponentName(): (id: string) => string {
  const names = useContext(ComponentNamesContext);
  return (id) => (Object.hasOwn(names, id) ? names[id] : id);
}

/** «Στοιχείο»: one of the site's saved components (its `parts` blocks). */
export function PartComponentField({ path, value, components, onChange }: { path: string; value: unknown; components: readonly string[]; onChange: (next: string) => void }) {
  const nameOf = useComponentName();
  const current = typeof value === "string" ? value : "";
  return (
    <FieldShell path={path}>
      {(ids) => (
        <select id={ids.id} aria-describedby={ids.describedBy} className="field-input field-size-fit" value={current} onChange={(event) => onChange(event.target.value)}>
          {components.includes(current) ? null : <option value={current}>{nameOf(current)}</option>}
          {components.map((component) => (
            <option key={component} value={component}>
              {nameOf(component)}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

// ---- a value taken from the data (§2.6) -----------------------------------------------------------------------

/** The names of the fields a part may take its value from: a list item's, and the site's (`site.<field>`). */
const BIND_NAMES: Readonly<Record<string, string>> = {
  title: "Τίτλος",
  text: "Κείμενο",
  image: "Εικόνα",
  alt: "Περιγραφή",
  href: "Σύνδεσμος",
  icon: "Εικονίδιο",
  label: "Ετικέτα",
  name: "Όνομα",
  description: "Περιγραφή",
  photo: "Φωτογραφία",
  duration: "Διάρκεια",
  group: "Ομάδα",
  body: "Κείμενο σελίδας",
  quote: "Κριτική",
  author: "Συντάκτης",
  source: "Πηγή",
  rating: "Βαθμολογία",
  year: "Έτος",
  institution: "Ίδρυμα",
  subtitle: "Υπότιτλος",
  period: "Περίοδος",
  day: "Ημέρα",
  times: "Ώρες",
  open: "Ανοίγει",
  close: "Κλείνει",
  closed: "Κλειστό",
  platform: "Πλατφόρμα",
  url: "Διεύθυνση",
  src: "Εικόνα",
};

const SITE_BIND_NAMES: Readonly<Record<(typeof SITE_FIELDS)[number], string>> = {
  name: "Όνομα",
  specialty: "Ειδικότητα",
  phone: "Τηλέφωνο",
  email: "Email",
  address: "Διεύθυνση",
  book: "Ραντεβού",
  call: "Κλήση",
  logo: "Λογότυπο",
};

/**
 * «Τιμή από»: whether a value is the part's own, a field of the list item it is drawn for (only inside a list), or
 * one of the site's facts. `onChange(null)` goes back to a value of its own.
 */
export function BindChoice({ fieldLabel, bind, source, onChange }: { fieldLabel: string; bind: string | null; source: ListSource | null; onChange: (next: string | null) => void }) {
  const id = useId();
  const itemFields: readonly string[] = source ? LIST_SOURCE_FIELDS[source] : [];
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        {ui("Τιμή από")}
      </label>
      <select
        id={id}
        className="field-input field-size-fit"
        aria-label={ui("Τιμή από: {name}", { name: fieldLabel })}
        value={bind ?? ""}
        onChange={(event) => onChange(event.target.value || null)}
      >
        <option value="">{ui("Δική του")}</option>
        {itemFields.map((field) => (
          <option key={field} value={field}>
            {ui("Στοιχείο λίστας: {name}", { name: ui(BIND_NAMES[field] ?? field) })}
          </option>
        ))}
        {SITE_FIELDS.map((field) => (
          <option key={field} value={SITE_BIND_PREFIX + field}>
            {ui("Ιστότοπος: {name}", { name: ui(SITE_BIND_NAMES[field]) })}
          </option>
        ))}
      </select>
    </div>
  );
}

// ---- a part's place in a free grid (D5) -----------------------------------------------------------------------

type PlaceDevice = keyof Place;
type Cell = NonNullable<Place["desktop"]>;

/** The cell a device shows when it has none of its own: the full width, one row per part in reading order. */
function defaultCell(index: number): Cell {
  return { x: 0, y: Math.min(index, GRID_ROWS - 1), w: GRID_COLUMNS, h: 1 };
}

/**
 * «Θέση» of a part inside an «Ελεύθερο πλέγμα» box, for the device the preview shows: column, row, width and
 * height on today's 12 × 24 grid (`clampCell`, the canvas's own rule), with today's freeform labels.
 */
export function PartPlaceFields({ place, device, index, onChange }: { place: Place | undefined; device: StyleDevice; index: number; onChange: (next: Place) => void }) {
  const key: PlaceDevice = device;
  const cell = place?.[key] ?? defaultCell(index);
  const write = (field: keyof Cell, value: number) => onChange({ ...place, [key]: clampCell({ ...cell, [field]: value }) });
  return (
    <fieldset className="spec-group">
      <legend>{ui("Θέση ({device})", { device: ui(DEVICE_NAMES[device]) })}</legend>
      <div className="part-place">
        {(["x", "y", "w", "h"] as const).map((field) => (
          <NumberField
            key={field}
            path={`elements.layout.${field}`}
            value={cell[field]}
            min={LAYOUT_LIMITS[field].min}
            max={LAYOUT_LIMITS[field].max}
            onChange={(value) => write(field, value)}
          />
        ))}
      </div>
    </fieldset>
  );
}
