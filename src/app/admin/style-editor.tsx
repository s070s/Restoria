"use client";

import { createElement, memo, useEffect, useId, useRef, useState, type ReactNode } from "react";
import { autoDarkValue, isHexColor, tokenColor, withPickedColor } from "@/lib/color";
import { COLOR_TOKEN_MAIN_GROUP, colorTokenGroups, colorTokenName, contrastBehindName } from "@/lib/color-token-names";
import { validateThemeContrast, withContrastFix, type ContrastFailure, type ContrastFix } from "@/lib/contrast";
import { BASE_PALETTE, EDITABLE_COLOR_TOKENS } from "@/lib/base-palette";
import {
  CUSTOM_FONT_FOLDER,
  fixableFamily,
  fontProblems,
  textStyleWeightProblem,
  weightsForFamily,
  weightsForTypedFamily,
  type GoogleFamilyLookup,
} from "@/lib/font-check";
import { googleFamilyName } from "@/lib/fonts-codegen";
import {
  colorRemovedText,
  colorToAdd,
  FALLBACK_STACKS,
  FONT_NAMES,
  FONT_WEIGHT_BOUNDS,
  fontRemovedText,
  inheritedSizeText,
  isFallbackStack,
  isUsedName,
  knownNameLabel,
  LETTER_CASE_CHOICES,
  LETTER_CASE_ROWS,
  letterCaseOf,
  LINE_HEIGHT_BOUNDS,
  newColorPair,
  READING_CHOICES,
  readingOf,
  readStoredKits,
  removeColorToken,
  removeFontKey,
  SIZE_BOUNDS,
  sizeWithBreakpoint,
  TEXT_STYLE_NAMES,
  UNSET_SIZE,
  type SizeBreakpoint,
  type StyleKit,
  unusedNames,
  withLetterCase,
  withReading,
} from "@/lib/editor-style";
import type { Content } from "@/lib/schema";
import { formatRatio } from "@/lib/number-format";
import { resolveSectionBackground, resolveTintAmount } from "@/lib/section-look";
import { applyKit, kitsByGroup, THEME_KITS, type ThemeKit } from "@/lib/theme-kits";
import { pickThemeKit, themeVariationAnnouncement } from "@/lib/variation";
import { ui, uiLanguage } from "@/lib/ui-text";
import { DraftNumberInput } from "./draft-number-input";
import { useEditor } from "./editor-context";
import { fieldMeta } from "./field-kit";
import type { LookCommands, SavedLook } from "./host";
import { MotionEditor } from "./motion-editor";
import { SectionLookEditor } from "./section-look-editor";
import { ShapeEditor } from "./shape-editor";
import { SubgroupTitle, useSubgroupLevel } from "./ui-kit/subgroup-title";

type Theme = Content["theme"];
type TokenPair = Theme["tokens"][string];
type FontRef = Theme["fonts"][string];
type TextStyle = Theme["textStyles"][string];

/** The three «Μέγεθος» boxes of a text style, in order, with their visible names. */
const SIZE_BOXES: { breakpoint: SizeBreakpoint; label: string }[] = [
  { breakpoint: "desktop", label: "Μέγεθος (υπολογιστής)" },
  { breakpoint: "tablet", label: "Μέγεθος (tablet)" },
  { breakpoint: "mobile", label: "Μέγεθος (κινητό)" },
];

const KIT_STORAGE_KEY = "restoria-admin-style-kits";

/** What the «Μέγεθος» boxes of a text style change, said under «Στυλ κειμένου». */
export const TEXT_STYLE_SIZE_NOTE =
  "Τα μεγέθη ισχύουν για κείμενα και επικεφαλίδες χωρίς δικό τους μέγεθος. Οι τίτλοι των ενοτήτων κρατούν το μέγεθος της διάταξής τους. Μέγεθος 0,5–10 rem, πάχος 100–900, ύψος γραμμής 0,8–3. Ένα κενό μέγεθος tablet ή κινητού ακολουθεί τη μεγαλύτερη οθόνη.";

/** A control's accessible name inside the row of `key`: every row repeats the same controls, so each name says
 *  which colour, font or text style it belongs to (no two controls of the panel read the same). */
export function rowControlName(control: string, key: string): string {
  return `${ui(control)}: ${key}`;
}

/**
 * The text style «+ Προσθήκη στυλ» adds: the first font, a desktop size (tablet and phone follow it), and **no** colour token, so the text keeps
 * the colour of where it is used. Seeding the first palette token (often the page background) made a new style
 * invisible on that background (plan 34 §6 #9).
 */
export function newTextStyle(fontKeys: readonly string[]): TextStyle {
  return {
    fontRef: fontKeys[0] ?? "",
    sizeRem: { desktop: 1, tablet: UNSET_SIZE, mobile: UNSET_SIZE },
    weight: 400,
    lineHeight: 1.5,
    letterSpacing: 0,
  };
}

/** The saved style combinations this browser holds; one that would not pass the save's check is left out. */
function loadKits(): StyleKit[] {
  try {
    return readStoredKits(window.localStorage.getItem(KIT_STORAGE_KEY));
  } catch {
    // Storage blocked (private browsing, a policy): no saved combinations.
    return [];
  }
}

function saveKits(kits: StyleKit[]) {
  try {
    window.localStorage.setItem(KIT_STORAGE_KEY, JSON.stringify(kits));
  } catch {
    // Private-browsing/storage-blocked browsers just lose kit persistence —
    // the editor itself keeps working against the in-memory draft either way.
  }
}

/** The browser's list after its looks moved to the library (UXF-06). */
function forgetBrowserKits() {
  try {
    window.localStorage.removeItem(KIT_STORAGE_KEY);
  } catch {
    // Storage blocked: nothing was readable either.
  }
}

/**
 * The site-wide style kit editor (plan 15 task 11): color tokens
 * (`theme.tokens`), named fonts (`theme.fonts`), and named text styles
 * (`theme.textStyles`), with a live WCAG-AA contrast validator (a warning: it never holds publishing, UXF3-A)
 * (`@/lib/contrast`'s `validateThemeContrast`) re-run on every token edit —
 * not just checked once at publish.
 *
 * "Save/apply a look" keeps named `theme` snapshots in the library
 * (`listStyleLooks` / `saveStyleLook`, shared by every site of this computer),
 * and only in this browser's `localStorage` where the host has no library; the
 * result of applying one is still a normal edit to this draft's own `theme`,
 * saved (and eventually published) exactly like any other field.
 */
export const StyleEditor = memo(function StyleEditor({
  value,
  onChange,
  onCommit,
  onAnnounce,
}: {
  value: Theme;
  onChange: (next: Theme) => void;
  /**
   * A removal (a colour, a font, a text style): one undo step of its own, said and offered for «Αναίρεση» in
   * the notice line (the frame's `commit`). Without it a removal is a plain `onChange`.
   */
  onCommit?: (next: Theme, text: string) => void;
  /** Says a whole-look change (a kit applied) in the editor's live region. */
  onAnnounce?: (text: string) => void;
}) {
  const band = resolveSectionBackground(value);
  const failures = validateThemeContrast(value.tokens, band?.colors, resolveTintAmount(band));

  function commitRemoval(next: Theme, text: string) {
    if (onCommit) onCommit(next, text);
    else onChange(next);
  }

  function removeColor(name: string) {
    const result = removeColorToken(value, name);
    commitRemoval(result.theme, colorRemovedText(ui(colorTokenName(name)), result.uncoloredStyles));
  }

  function removeFont(key: string) {
    const result = removeFontKey(value, key);
    commitRemoval(result.theme, fontRemovedText(key, result.unfontedStyles));
  }

  function removeTextStyle(key: string) {
    const textStyles = { ...value.textStyles };
    delete textStyles[key];
    commitRemoval({ ...value, textStyles }, ui("Το στυλ κειμένου «{key}» αφαιρέθηκε.", { key }));
  }

  /** «Διόρθωση»: one colour's tone, set by the Owner's click as one undo step; the check itself never changes a colour. */
  function applyContrastFix(fix: ContrastFix) {
    const text = ui("Διορθώθηκε το χρώμα «{name}» ({mode}).", { name: ui(colorTokenName(fix.token)), mode: ui(MODE_NAMES[fix.mode]) });
    // A colour the site only inherits from the base palette becomes the theme's own here, by the Owner's click.
    commitRemoval({ ...value, tokens: withContrastFix(value.tokens, fix) }, text);
  }

  /** A whole look applied: one undo step, said with «Αναίρεση» in the notice line. */
  function applyLook(next: Theme, name: string) {
    if (onCommit) onCommit(next, themeVariationAnnouncement(name));
    else {
      onChange(next);
      onAnnounce?.(themeVariationAnnouncement(name));
    }
  }

  return (
    <div className="field-group">
      <ContrastBanner failures={failures} onFix={applyContrastFix} />
      <KitActions value={value} onApply={applyLook} />
      <TokenEditor tokens={value.tokens} onChange={(tokens) => onChange({ ...value, tokens })} onRemove={removeColor} />
      <FontEditor fonts={value.fonts} onChange={(fonts) => onChange({ ...value, fonts })} onRemove={removeFont} />
      <TextStyleEditor
        textStyles={value.textStyles}
        fonts={value.fonts}
        fontKeys={Object.keys(value.fonts)}
        tokenKeys={Object.keys(value.tokens)}
        onChange={(textStyles) => onChange({ ...value, textStyles })}
        onRemove={removeTextStyle}
      />
      <LetterCaseEditor value={value} onChange={onChange} />
      <ReadingEditor value={value} onChange={onChange} />
      {/* Mount points of the roundness and motion editors (DRK1112); each is its own file, so the streams that draw them stay apart. */}
      <ShapeEditor value={value} onChange={onChange} />
      <MotionEditor value={value} onChange={onChange} />
      <SectionLookEditor value={value} onChange={onChange} />
    </div>
  );
});

const MODE_NAMES = { light: "Φωτεινό θέμα", dark: "Σκούρο θέμα" } as const;

/** One failure in words: the colour, the mode and what it sits on, with the ratio as a detail line (not the CSS names). */
function ContrastFailureText({ failure }: { failure: ContrastFailure }) {
  const pair = failure.pair;
  if (!pair) return <>{failure.message}</>;
  const sentence = ui("{mode}: το χρώμα «{name}» δεν διαβάζεται καλά πάνω στο «{behind}».", {
    mode: ui(MODE_NAMES[pair.mode]),
    name: ui(colorTokenName(pair.token)),
    behind: ui(contrastBehindName(pair.behind)),
  });
  const detail = ui("Αντίθεση {ratio}:1, χρειάζεται {minimum}:1", { ratio: formatRatio(pair.ratio, uiLanguage()), minimum: formatRatio(pair.minimum, uiLanguage()) });
  // A row with no one-click fix still says where the Owner changes it.
  const hintName = ui(colorTokenName(pair.token));
  const hint = failure.fix
    ? null
    : pair.behind === "--background" || pair.behind === "--surface"
      ? ui("Διαλέξτε πιο σκούρο ή πιο ανοιχτό «{name}» στα «Χρώματα».", { name: hintName })
      : ui("Διαλέξτε πιο σκούρο ή πιο ανοιχτό «{name}» στα «Χρώματα», ή αλλάξτε το χρώμα ή την ένταση της ζώνης στην «Όψη ενοτήτων».", { name: hintName });
  return (
    <>
      {sentence} <span className="field-desc">{detail}</span>
      {hint ? <span className="field-desc"> {hint}</span> : null}
    </>
  );
}

const FIX_TEXT_LABELS = { darker: "Διόρθωση: πιο σκούρο κείμενο", lighter: "Διόρθωση: πιο ανοιχτό κείμενο" } as const;
const FIX_OUTLINE_LABELS = { darker: "Διόρθωση: πιο σκούρο περίγραμμα", lighter: "Διόρθωση: πιο ανοιχτό περίγραμμα" } as const;

/** «Διόρθωση: πιο σκούρο κείμενο» / «πιο ανοιχτό»: the Owner's click sets the nearest tone of the same hue that reads (`suggestPassingTone`). */
function ContrastFixButton({ fix, onFix }: { fix: ContrastFix; onFix: (fix: ContrastFix) => void }) {
  const labels = fix.token === "--input" ? FIX_OUTLINE_LABELS : FIX_TEXT_LABELS;
  const label = labels[fix.direction];
  const rowName = `${ui(colorTokenName(fix.token))}, ${ui(MODE_NAMES[fix.mode])}`;
  return (
    <button type="button" className="button-ghost" aria-label={rowControlName(label, rowName)} onClick={() => onFix(fix)}>
      {ui(label)}
    </button>
  );
}

function ContrastBanner({ failures, onFix }: { failures: ContrastFailure[]; onFix: (fix: ContrastFix) => void }) {
  const failing = failures.length > 0;
  // One button per colour and mode: its tone reads on every background, so one click clears all the rows of that colour.
  const fixShown = new Set<string>();
  // The same <div><p role="status"> in both states: the status line is in the page before the first problem appears, so its
  // new text is announced (a live region inserted together with its text is often not read).
  return (
    <div className={failing ? "contrast-banner" : undefined}>
      <p role="status" className={failing ? "save-status save-status-error" : "save-status save-status-ok"}>
        {!failing
          ? ui("Όλοι οι συνδυασμοί χρωμάτων διαβάζονται καθαρά.")
          : failures.length === 1
            ? ui("1 πρόβλημα αντίθεσης — η δημοσίευση συνεχίζει, αλλά διορθώστε το:")
            : ui("{count} προβλήματα αντίθεσης — η δημοσίευση συνεχίζει, αλλά διορθώστε τα:", {
                count: failures.length,
              })}
      </p>
      {failing ? (
        <ul className="contrast-failure-list">
          {failures.map((failure, index) => {
            const fixKey = failure.fix ? `${failure.fix.token}|${failure.fix.mode}` : null;
            const showFix = failure.fix !== undefined && fixKey !== null && !fixShown.has(fixKey);
            if (fixKey !== null) fixShown.add(fixKey);
            return (
              <li key={index}>
                <ContrastFailureText failure={failure} />
                {showFix && failure.fix ? <ContrastFixButton fix={failure.fix} onFix={onFix} /> : null}
              </li>
            );
          })}
        </ul>
      ) : null}
    </div>
  );
}

/** The row that adds one more named entry: a list of the names still free and the button that adds the chosen one. */
function AddNameRow({
  selectLabel,
  buttonText,
  options,
  value,
  onPick,
  onAdd,
}: {
  selectLabel: string;
  buttonText: string;
  options: { key: string; text: string }[];
  value: string;
  onPick: (key: string) => void;
  onAdd: () => void;
}) {
  return (
    <div className="section-add">
      <select className="field-input field-size-fit" aria-label={selectLabel} value={value} onChange={(e) => onPick(e.target.value)}>
        {options.map((option) => (
          <option key={option.key} value={option.key}>
            {option.text}
          </option>
        ))}
      </select>
      <button type="button" className="button-ghost" onClick={onAdd}>
        {buttonText}
      </button>
    </div>
  );
}

/** «Διόρθωση πάχους» of one row: sets the weight the page shows already. */
function FixWeightButton({ rowName, onFix }: { rowName: string; onFix: () => void }) {
  return (
    <button type="button" className="button-ghost" aria-label={rowControlName("Διόρθωση πάχους", rowName)} onClick={onFix}>
      {ui("Διόρθωση πάχους")}
    </button>
  );
}

function TokenEditor({
  tokens,
  onChange,
  onRemove,
}: {
  tokens: Theme["tokens"];
  onChange: (next: Theme["tokens"]) => void;
  onRemove: (name: string) => void;
}) {
  const usedNames = new Set(Object.keys(tokens).map((n) => n.replace(/^--/, "")));
  const available = EDITABLE_COLOR_TOKENS.filter((n) => !usedNames.has(n));
  const [addName, setAddName] = useState(available[0] ?? "");
  // The list can only show a free colour: once the chosen one is added, the next free one is shown and added.
  const shownName = colorToAdd(available, addName);

  function setPair(name: string, patch: Partial<TokenPair>) {
    onChange({ ...tokens, [name]: { ...tokens[name], ...patch } });
  }

  function add() {
    if (!shownName) return;
    onChange({ ...tokens, [`--${shownName}`]: newColorPair(shownName) });
  }

  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Χρώματα")}</SubgroupTitle>
      {/* The main colours are open, the details closed: most Owners never need the rest (UXF-06). */}
      {colorTokenGroups(Object.keys(tokens)).map((group) => (
        <details key={group.id} open={group.id === COLOR_TOKEN_MAIN_GROUP}>
          <summary className="field-desc">{ui(group.name)}</summary>
          {group.tokens.map((name) => (
            <TokenRow key={name} name={name} pair={tokens[name]} onPair={(patch) => setPair(name, patch)} onRemove={() => onRemove(name)} />
          ))}
        </details>
      ))}
      {available.length > 0 ? (
        <AddNameRow
          selectLabel={ui("Χρώμα προς προσθήκη")}
          buttonText={ui("+ Προσθήκη χρώματος")}
          options={available.map((n) => ({ key: n, text: ui(colorTokenName(`--${n}`)) }))}
          value={shownName}
          onPick={setAddName}
          onAdd={add}
        />
      ) : null}
    </div>
  );
}

/** One colour's row: its light and dark value, «↻ αυτόματο σκοτεινό» and «Αφαίρεση». */
export function TokenRow({
  name,
  pair,
  onPair,
  onRemove,
}: {
  name: string;
  pair: TokenPair;
  onPair: (patch: Partial<TokenPair>) => void;
  onRemove: () => void;
}) {
  const autoDark = autoDarkValue(pair.light);
  // The row says what the colour is for; the CSS name is only the badge's tooltip (a «--gold» line under a blue «Χρώμα έμφασης» misleads, UXF2-B4-J).
  const roleName = ui(colorTokenName(name));
  return (
    <div className="token-row token-row-labelled">
      <span className="section-badge" title={name}>
        {roleName}
      </span>
      <TokenColorField label="Φωτεινό" name={roleName} value={pair.light} onChange={(light) => onPair({ light })} />
      <TokenColorField label="Σκούρο" name={roleName} value={pair.dark} onChange={(dark) => onPair({ dark })} />
      {/* Hidden for a value with no colour to invert (it used to save «#NaNNaNNaN», THEME-03). */}
      {autoDark !== null ? (
        <button
          type="button"
          className="button-ghost"
          onClick={() => onPair({ dark: autoDark })}
          aria-label={rowControlName("↻ αυτόματο σκοτεινό", roleName)}
        >
          {ui("↻ αυτόματο σκοτεινό")}
        </button>
      ) : null}
      <button type="button" className="button-ghost" onClick={onRemove} aria-label={ui("Αφαίρεση χρώματος {name}", { name: roleName })}>
        {ui("Αφαίρεση")}
      </button>
    </div>
  );
}

/**
 * One mode's colour of a token. A `color-mix` value (the kits' borders and outlines) shows its own colour, keeps its
 * strength when another colour is picked, and says the strength (THEME-04); a value no picker can show is written
 * out instead of a black picker.
 */
function TokenColorField({ label, name, value, onChange }: { label: string; name: string; value: string; onChange: (next: string) => void }) {
  const color = tokenColor(value);
  return (
    <label className="token-color-field">
      <span className="field-desc">{ui(label)}</span>
      {color ? (
        <input
          type="color"
          aria-label={rowControlName(label, name)}
          value={color.picker}
          onChange={(e) => onChange(withPickedColor(value, e.target.value))}
        />
      ) : (
        <code aria-label={rowControlName(label, name)}>{value}</code>
      )}
      {color?.percent != null ? <span className="field-desc">{color.percent}%</span> : null}
    </label>
  );
}

/**
 * The font list, once the Στυλ tab has loaded it (`google-fonts.ts`, kept out of the editor's first load): the
 * «Προτεινόμενες» first, then the fonts the engine carries and every Google family.
 */
interface GoogleFonts {
  families: readonly string[];
  suggested: ReadonlySet<string>;
  lookup: GoogleFamilyLookup;
}

function useGoogleFonts(): GoogleFonts | null {
  const [fonts, setFonts] = useState<GoogleFonts | null>(null);
  useEffect(() => {
    let mounted = true;
    import("@/lib/google-fonts")
      .then((module) => {
        if (!mounted) return;
        setFonts({ families: module.FONT_LIST_FAMILIES, suggested: new Set(module.SUGGESTED_FAMILIES), lookup: module.googleFamilyInfo });
      })
      .catch(() => {
        // Offline or a stale chunk: the name box still works, checked for its form only.
      });
    return () => {
      mounted = false;
    };
  }, []);
  return fonts;
}

/** What a new font starts as: a Google font with no family yet (the site shows the default until one is chosen). */
const NEW_FONT: FontRef = { family: "", source: "google", url: null, fallback: "sans-serif", weights: [] };

/** The font whose family a font shares on the site: the heading and the body font are one file when they match. */
const PAIRED_FONT_ROLE: Readonly<Record<string, string>> = { heading: "body", body: "heading" };

function FontEditor({
  fonts,
  onChange,
  onRemove,
}: {
  fonts: Theme["fonts"];
  onChange: (next: Theme["fonts"]) => void;
  onRemove: (key: string) => void;
}) {
  const google = useGoogleFonts();
  const listId = useId();
  const free = unusedNames(FONT_NAMES, fonts);
  const [addName, setAddName] = useState("");
  // The list shows only free names, so a name just added is replaced by the first free one.
  const shownName = free.some((name) => name.key === addName) ? addName : (free[0]?.key ?? "");

  function setFont(key: string, patch: Partial<FontRef>) {
    onChange({ ...fonts, [key]: { ...fonts[key], ...patch } });
  }

  function add() {
    if (!shownName) return;
    onChange({ ...fonts, [shownName]: NEW_FONT });
  }

  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Γραμματοσειρές")}</SubgroupTitle>
      {/* A datalist has no groups: the suggested families come first, each labelled with the group's name. */}
      {google ? (
        <datalist id={listId}>
          {google.families.map((family) => (
            <option key={family} value={family} label={google.suggested.has(family) ? ui("Προτεινόμενες") : undefined} />
          ))}
        </datalist>
      ) : null}
      {Object.entries(fonts).map(([key, font]) => (
        <FontRow
          key={key}
          fontKey={key}
          font={font}
          pairedFont={fonts[PAIRED_FONT_ROLE[key] ?? ""]}
          google={google}
          listId={listId}
          onPatch={(patch) => setFont(key, patch)}
          onRemove={() => onRemove(key)}
        />
      ))}
      {free.length > 0 ? (
        <AddNameRow
          selectLabel={ui("Νέα γραμματοσειρά")}
          buttonText={ui("+ Προσθήκη γραμματοσειράς")}
          options={free.map((name) => ({ key: name.key, text: ui(name.hint) }))}
          value={shownName}
          onPick={setAddName}
          onAdd={add}
        />
      ) : null}
    </div>
  );
}

/**
 * One control of a font or text-style row with its name shown above it, left-aligned like the other fields
 * (live test plan 41: these names were only read out by a screen reader). The control keeps its own
 * `aria-label`, which starts with the same name and adds the row's.
 */
function RowField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <label className="token-field">
      <span className="field-desc">{label}</span>
      {children}
    </label>
  );
}

/** The list value of «Άλλη…»: never a stack, since a stack is a font name or a CSS family keyword. */
const OTHER_FALLBACK = "__other__";

/**
 * «Εναλλακτική γραμματοσειρά»: a list of the safe stacks (`FALLBACK_STACKS`), then «Άλλη…», which shows a box for
 * any other stack. A stored stack that is not in the list shows as «Άλλη…» with its text.
 */
function FallbackField({
  label,
  rowName,
  value,
  onChange,
}: {
  label: string;
  rowName: string;
  value: string;
  onChange: (next: string) => void;
}) {
  // «Άλλη…» chosen while the text still equals a stack: the box stays open to be typed in.
  const [otherChosen, setOtherChosen] = useState(false);
  const showOther = otherChosen || !isFallbackStack(value);
  return (
    <>
      <RowField label={label}>
        <select
          className="field-input field-size-fit"
          aria-label={rowControlName(label, rowName)}
          value={showOther ? OTHER_FALLBACK : value.trim()}
          onChange={(e) => {
            const chosen = e.target.value;
            setOtherChosen(chosen === OTHER_FALLBACK);
            if (chosen !== OTHER_FALLBACK) onChange(chosen);
          }}
        >
          {FALLBACK_STACKS.map((stack) => (
            <option key={stack.value} value={stack.value}>
              {ui(stack.label)}
            </option>
          ))}
          <option value={OTHER_FALLBACK}>{ui("Άλλη…")}</option>
        </select>
      </RowField>
      {showOther ? (
        <RowField label={ui("Άλλη εναλλακτική")}>
          <input
            className="field-input field-size-m"
            placeholder={ui("π.χ. Georgia, serif")}
            aria-label={rowControlName("Άλλη εναλλακτική", rowName)}
            value={value}
            onChange={(e) => onChange(e.target.value)}
          />
        </RowField>
      ) : null}
    </>
  );
}

/** The weights a font loads, as the row says them. */
function weightsText(font: FontRef): string {
  return font.weights.length > 0 ? font.weights.join(", ") : ui("όλα (μεταβλητή)");
}

type FontProblem = ReturnType<typeof fontProblems>[number];
type FontFixableFamily = ReturnType<typeof fixableFamily>;

/** A font row's «Όνομα γραμματοσειράς» box; the parent keeps the weights the font had when it was entered. */
function FontRowFamily({
  familyLabel,
  rowName,
  isGoogle,
  listId,
  font,
  onEnter,
  onLeave,
  onChangeFamily,
}: {
  familyLabel: string;
  rowName: string;
  isGoogle: boolean;
  listId: string;
  font: FontRef;
  onEnter: () => void;
  onLeave: () => void;
  onChangeFamily: (family: string) => void;
}) {
  return (
    <RowField label={familyLabel}>
      <input
        className="field-input field-size-m"
        placeholder={isGoogle ? ui("Αναζήτηση γραμματοσειράς Google") : ui("Όνομα γραμματοσειράς")}
        aria-label={rowControlName(familyLabel, rowName)}
        list={isGoogle ? listId : undefined}
        value={font.family}
        onFocus={onEnter}
        onBlur={onLeave}
        onChange={(e) => onChangeFamily(e.target.value)}
      />
    </RowField>
  );
}

/** A font row's source list and, for a file of the Owner's own, its address box. */
function FontRowSource({
  sourceLabel,
  urlLabel,
  rowName,
  font,
  onPatch,
}: {
  sourceLabel: string;
  urlLabel: string;
  rowName: string;
  font: FontRef;
  onPatch: (patch: Partial<FontRef>) => void;
}) {
  return (
    <>
      <RowField label={sourceLabel}>
        <select
          className="field-input field-size-fit"
          aria-label={rowControlName(sourceLabel, rowName)}
          value={font.source}
          onChange={(e) => onPatch({ source: e.target.value as FontRef["source"] })}
        >
          <option value="google">Google Fonts</option>
          <option value="custom">{ui("Δικό σας αρχείο")}</option>
          <option value="system">{ui("Γραμματοσειρά συστήματος")}</option>
        </select>
      </RowField>
      {font.source === "custom" ? (
        <RowField label={urlLabel}>
          <input
            className="field-input field-size-l"
            placeholder={`${CUSTOM_FONT_FOLDER}…`}
            aria-label={rowControlName(urlLabel, rowName)}
            value={font.url ?? ""}
            onChange={(e) => onPatch({ url: e.target.value === "" ? null : e.target.value })}
          />
        </RowField>
      ) : null}
    </>
  );
}

/** What a font row says under its boxes: the weights, the fix, «Αφαίρεση», the notes and the font check's problems. */
function FontRowFooter({
  font,
  rowName,
  isGoogle,
  fixable,
  unused,
  problems,
  onPatch,
  onRemove,
}: {
  font: FontRef;
  rowName: string;
  isGoogle: boolean;
  fixable: FontFixableFamily;
  unused: boolean;
  problems: FontProblem[];
  onPatch: (patch: Partial<FontRef>) => void;
  onRemove: () => void;
}) {
  return (
    <>
        {isGoogle ? <span className="field-desc">{ui("Πάχη: {weights}", { weights: weightsText(font) })}</span> : null}
        {fixable ? <FixWeightButton rowName={rowName} onFix={() => onPatch({ weights: weightsForFamily(font.weights, fixable) })} /> : null}
        <button type="button" className="button-ghost" onClick={onRemove} aria-label={ui("Αφαίρεση γραμματοσειράς {name}", { name: rowName })}>
          {ui("Αφαίρεση")}
        </button>
        {font.source === "custom" ? <p className="field-desc">{ui("Τα δικά σας αρχεία φαίνονται μόνο στον δημοσιευμένο ιστότοπο, όχι στην προεπισκόπηση.")}</p> : null}
        {unused ? <p className="field-desc">{ui("Ο ιστότοπος χρησιμοποιεί μόνο τις γραμματοσειρές «Τίτλοι» και «Κείμενο».")}</p> : null}
        {problems.map((problem) => (
          <p key={problem.text} role="status" className={`save-status ${problem.blocking ? "save-status-error" : "save-status-warn"}`}>
            {problem.text}
          </p>
        ))}
    </>
  );
}

/**
 * One font's row. A Google font's name box is a searchable list of the real Google families and the fonts the
 * engine carries (Unageo), «Προτεινόμενες» first; choosing another family sets weights it has (THEME-01). The
 * shared font check (`fontProblems`, also run by the publish checks) is said under the row (THEME-02, THEME-13).
 */
function FontRow({
  fontKey,
  font,
  pairedFont,
  google,
  listId,
  onPatch,
  onRemove,
}: {
  fontKey: string;
  font: FontRef;
  pairedFont?: FontRef;
  google: GoogleFonts | null;
  listId: string;
  onPatch: (patch: Partial<FontRef>) => void;
  onRemove: () => void;
}) {
  // The weights the font had when the name box was entered: each keystroke may pass a family of its own
  // («Play» on the way to «Playfair Display»), and the final family keeps what the original font loaded.
  const startWeights = useRef<readonly number[] | null>(null);
  // The font as it was when the screen opened: typing its family back restores its weights, even after both
  // roles changed and the paired font no longer carries them (AUD-02-z1-001).
  const original = useRef(font);
  const problems = fontProblems(font, google?.lookup);
  const fixable = fixableFamily(font, google?.lookup);
  const isGoogle = font.source === "google";
  const unused = !isUsedName(FONT_NAMES, fontKey);
  const rowName = knownNameLabel(FONT_NAMES, fontKey);
  const familyLabel = fieldMeta("theme.fonts.family").label;
  const sourceLabel = fieldMeta("theme.fonts.source").label;
  const urlLabel = fieldMeta("theme.fonts.url").label;
  const fallbackLabel = fieldMeta("theme.fonts.fallback").label;

  function changeFamily(family: string) {
    const name = googleFamilyName(family);
    const info = isGoogle && name !== null ? google?.lookup(name) : undefined;
    if (!info) {
      onPatch({ family });
      return;
    }
    onPatch({ family, weights: weightsForTypedFamily(family, startWeights.current ?? font.weights, info, pairedFont, original.current) });
  }

  // A row, not a field group: in a column each field would take its 9rem basis as height (as «Κεφαλαία γράμματα»).
  return (
    <div className="token-row token-row-labelled">
      <span className="section-badge" title={fontKey}>
        {rowName}
      </span>
      <FontRowFamily
        familyLabel={familyLabel}
        rowName={rowName}
        isGoogle={isGoogle}
        listId={listId}
        font={font}
        onEnter={() => {
          startWeights.current = font.weights;
        }}
        onLeave={() => {
          startWeights.current = null;
        }}
        onChangeFamily={changeFamily}
      />
      <FontRowSource sourceLabel={sourceLabel} urlLabel={urlLabel} rowName={rowName} font={font} onPatch={onPatch} />
      <FallbackField
        label={fallbackLabel}
        rowName={rowName}
        value={font.fallback}
        onChange={(fallback) => onPatch({ fallback })}
      />
      <FontRowFooter font={font} rowName={rowName} isGoogle={isGoogle} fixable={fixable} unused={unused} problems={problems} onPatch={onPatch} onRemove={onRemove} />
    </div>
  );
}

function TextStyleEditor({
  textStyles,
  fonts,
  fontKeys,
  tokenKeys,
  onChange,
  onRemove,
}: {
  textStyles: Theme["textStyles"];
  fonts: Theme["fonts"];
  fontKeys: string[];
  tokenKeys: string[];
  onChange: (next: Theme["textStyles"]) => void;
  onRemove: (key: string) => void;
}) {
  const free = unusedNames(TEXT_STYLE_NAMES, textStyles);
  const [addName, setAddName] = useState("");
  // The list shows only free names, so a name just added is replaced by the first free one.
  const shownName = free.some((name) => name.key === addName) ? addName : (free[0]?.key ?? "");

  function setStyle(key: string, patch: Partial<TextStyle>) {
    onChange({ ...textStyles, [key]: { ...textStyles[key], ...patch } });
  }

  function add() {
    if (!shownName) return;
    onChange({ ...textStyles, [shownName]: newTextStyle(fontKeys) });
  }

  return (
    // Closed: the eight rows made «Στυλ» 8,259 px tall (AUD-09-e-001); the title is the summary, so the outline keeps it.
    // `openFoldsAround` opens it for a search, «Μετάβαση» or palette jump to a row inside.
    <details className="admin-details">
      <summary>
        <SubgroupTitle>{ui("Στυλ κειμένου")}</SubgroupTitle>
      </summary>
      <div className="field-group">
        {/* The sizes sit under every component's own classes (`typographyStyleSheet`, theme.ts: `@layer base`), so a
            section title keeps its layout's size; the operator asked what the boxes change (live test 2026-10-04). */}
        <p className="field-desc">{ui(TEXT_STYLE_SIZE_NOTE)}</p>
        {Object.entries(textStyles).map(([key, style]) => (
          <TextStyleRow
            key={key}
            styleKey={key}
            style={style}
            fonts={fonts}
            fontKeys={fontKeys}
            tokenKeys={tokenKeys}
            onPatch={(patch) => setStyle(key, patch)}
            onRemove={() => onRemove(key)}
          />
        ))}
        {free.length > 0 ? (
          <AddNameRow
            selectLabel={ui("Νέο στυλ")}
            buttonText={ui("+ Προσθήκη στυλ")}
            options={free.map((name) => ({ key: name.key, text: ui(name.hint) }))}
            value={shownName}
            onPick={setAddName}
            onAdd={add}
          />
        ) : null}
      </div>
    </details>
  );
}

/** A stored size as the box shows it: an unset one (0, `UNSET_SIZE`) is an empty box. */
function shownSize(sizeRem: TextStyle["sizeRem"], breakpoint: SizeBreakpoint): number | undefined {
  const size = sizeRem?.[breakpoint];
  return size !== undefined && size > UNSET_SIZE ? size : undefined;
}

/** A text style row's font list and colour list. */
function TextStyleRowFontColor({
  fontLabel,
  colorLabel,
  rowName,
  style,
  missingFont,
  fontKeys,
  tokenKeys,
  onPatch,
}: {
  fontLabel: string;
  colorLabel: string;
  rowName: string;
  style: TextStyle;
  missingFont: boolean;
  fontKeys: string[];
  tokenKeys: string[];
  onPatch: (patch: Partial<TextStyle>) => void;
}) {
  return (
    <>
        <RowField label={fontLabel}>
          <select
            className="field-input field-size-fit"
            aria-label={rowControlName(fontLabel, rowName)}
            value={style.fontRef}
            onChange={(e) => onPatch({ fontRef: e.target.value })}
          >
            <option value="">{ui("— καμία γραμματοσειρά —")}</option>
            {missingFont ? <option value={style.fontRef}>{ui("— λείπει: {name} —", { name: style.fontRef })}</option> : null}
            {fontKeys.map((k) => (
              <option key={k} value={k}>
                {knownNameLabel(FONT_NAMES, k)}
              </option>
            ))}
          </select>
        </RowField>
        <RowField label={colorLabel}>
          <select
            className="field-input field-size-fit"
            aria-label={rowControlName(colorLabel, rowName)}
            value={style.colorToken ?? ""}
            onChange={(e) => onPatch({ colorToken: e.target.value || undefined })}
          >
            <option value="">{ui("— κανένα χρώμα —")}</option>
            {tokenKeys.map((k) => (
              <option key={k} value={k}>
                {ui(colorTokenName(k))}
              </option>
            ))}
          </select>
        </RowField>
    </>
  );
}

/** A text style row's three «Μέγεθος» boxes. */
function TextStyleRowSizes({ rowName, style, setSize }: { rowName: string; style: TextStyle; setSize: (breakpoint: SizeBreakpoint, size: number) => void }) {
  return (
    <>
        {SIZE_BOXES.map(({ breakpoint, label }) => (
          <RowField label={ui(label)} key={breakpoint}>
            {/* An emptied box is «not set»: tablet and phone then follow the larger screen (THEME-07, THEME-12). */}
            <DraftNumberInput
              label={rowControlName(label, rowName)}
              step={0.1}
              bounds={SIZE_BOUNDS}
              value={shownSize(style.sizeRem, breakpoint)}
              placeholder={inheritedSizeText(style.sizeRem, breakpoint)}
              onCommit={(size) => setSize(breakpoint, size)}
              onEmpty={() => setSize(breakpoint, UNSET_SIZE)}
            />
          </RowField>
        ))}
    </>
  );
}

/**
 * One text style's row: font, colour, the three sizes, weight and line height, and «Αφαίρεση». A weight its font
 * does not load is said under the row (A24); «Διόρθωση πάχους» sets the weight the page shows already.
 */
function TextStyleRow({
  styleKey,
  style,
  fonts,
  fontKeys,
  tokenKeys,
  onPatch,
  onRemove,
}: {
  styleKey: string;
  style: TextStyle;
  fonts: Theme["fonts"];
  fontKeys: string[];
  tokenKeys: string[];
  onPatch: (patch: Partial<TextStyle>) => void;
  onRemove: () => void;
}) {
  // A font the theme no longer has stays visible as missing, so the box and the data agree (THEME-06).
  const missingFont = style.fontRef !== "" && !fontKeys.includes(style.fontRef);
  const unused = !isUsedName(TEXT_STYLE_NAMES, styleKey);
  const weightProblem = textStyleWeightProblem(styleKey, style, fonts);
  const rowName = knownNameLabel(TEXT_STYLE_NAMES, styleKey);
  const fontLabel = fieldMeta("theme.textStyles.fontRef").label;
  const colorLabel = fieldMeta("theme.textStyles.colorToken").label;

  function setSize(breakpoint: SizeBreakpoint, size: number) {
    onPatch({ sizeRem: sizeWithBreakpoint(style.sizeRem, breakpoint, size) });
  }

  // A row, not a field group: in a column each field would take its 9rem basis as height (as «Κεφαλαία γράμματα»).
  return (
    <div className="token-row token-row-labelled">
      <span className="section-badge" title={styleKey}>
        {rowName}
      </span>
      <TextStyleRowFontColor
        fontLabel={fontLabel}
        colorLabel={colorLabel}
        rowName={rowName}
        style={style}
        missingFont={missingFont}
        fontKeys={fontKeys}
        tokenKeys={tokenKeys}
        onPatch={onPatch}
      />
      <TextStyleRowSizes rowName={rowName} style={style} setSize={setSize} />
      <RowField label={ui("Πάχος")}>
        {/* A whole number from 100 to 900: «450.5» or an emptied box would be refused on save. */}
        <DraftNumberInput
          label={rowControlName("Πάχος", rowName)}
          bounds={FONT_WEIGHT_BOUNDS}
          value={style.weight}
          onCommit={(weight) => onPatch({ weight })}
        />
      </RowField>
      <RowField label={ui("Ύψος γραμμής")}>
        <DraftNumberInput
          label={rowControlName("Ύψος γραμμής", rowName)}
          step={0.1}
          bounds={LINE_HEIGHT_BOUNDS}
          value={style.lineHeight}
          onCommit={(lineHeight) => onPatch({ lineHeight })}
          onEmpty={() => onPatch({ lineHeight: undefined })}
        />
      </RowField>
      {weightProblem ? <FixWeightButton rowName={rowName} onFix={() => onPatch({ weight: weightProblem.shownWeight })} /> : null}
      <button type="button" className="button-ghost" onClick={onRemove} aria-label={ui("Αφαίρεση στυλ {name}", { name: rowName })}>
        {ui("Αφαίρεση")}
      </button>
      {unused ? (
        <p className="field-desc">{ui("Ο ιστότοπος χρησιμοποιεί μόνο τα στυλ «Κείμενο», «Τίτλος 1», «Τίτλος 2», «Τίτλος 3», «Υπέρτιτλος», «Μενού», «Κουμπιά» και «Κείμενο καρτών».")}</p>
      ) : null}
      {weightProblem ? (
        <p role="status" className="save-status save-status-warn">
          {weightProblem.text}
        </p>
      ) : null}
    </div>
  );
}

/** What «Πεζά» does and what the «Μικρές ετικέτες» group holds, said under «Κεφαλαία γράμματα». */
const LETTER_CASE_NOTE =
  "Πεζά: τα γράμματα όπως γράφτηκαν, χωρίς την αραιή απόσταση γραμμάτων. Μικρές ετικέτες: τα μικρά κείμενα πάνω από τους τίτλους, στο υποσέλιδο και στις κάρτες.";

/**
 * «Κεφαλαία γράμματα» (plan 49): per group of text the site draws in capitals, «Κεφαλαία» or «Πεζά». Each choice is
 * a normal theme edit (live preview, undo, saved with the draft) through `withLetterCase`, which stores only the
 * groups set to «Πεζά».
 */
function LetterCaseEditor({ value, onChange }: { value: Theme; onChange: (next: Theme) => void }) {
  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Κεφαλαία γράμματα")}</SubgroupTitle>
      <p className="field-desc">{ui(LETTER_CASE_NOTE)}</p>
      {/* A row, not a field group: in a column each field would take its 9rem basis as height. */}
      <div className="token-row">
        {LETTER_CASE_ROWS.map(({ group, label }) => (
          <RowField label={ui(label)} key={group}>
            <select
              className="field-input field-size-fit"
              aria-label={rowControlName("Κεφαλαία γράμματα", ui(label))}
              value={letterCaseOf(value, group)}
              onChange={(e) => onChange(withLetterCase(value, group, e.target.value === "normal" ? "normal" : "upper"))}
            >
              {LETTER_CASE_CHOICES.map((choice) => (
                <option key={choice.value} value={choice.value}>
                  {ui(choice.label)}
                </option>
              ))}
            </select>
          </RowField>
        ))}
      </div>
    </div>
  );
}

/** What «Άνετη ανάγνωση» and «Όπως είναι» do, said under «Ανάγνωση κειμένου». */
const READING_NOTE =
  "Άνετη ανάγνωση: μεγαλύτερα γράμματα στο κείμενο (τουλάχιστον 18 px), πιο αραιές γραμμές, έως περίπου 66 γράμματα ανά γραμμή και τίτλοι σε σταθερή αναλογία μεγέθους. Όπως είναι: τα σημερινά μεγέθη.";

/**
 * «Ανάγνωση κειμένου» (RS-UI-S27): «Όπως είναι» or «Άνετη ανάγνωση». The choice is a normal theme edit (live preview,
 * undo, saved with the draft) through `withReading`, which stores nothing for «Όπως είναι».
 */
export function ReadingEditor({ value, onChange }: { value: Theme; onChange: (next: Theme) => void }) {
  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Ανάγνωση κειμένου")}</SubgroupTitle>
      <p className="field-desc">{ui(READING_NOTE)}</p>
      <select
        className="field-input field-size-fit"
        aria-label={ui("Ανάγνωση κειμένου")}
        value={readingOf(value)}
        onChange={(e) => onChange(withReading(value, e.target.value === "comfortable" ? "comfortable" : "default"))}
      >
        {READING_CHOICES.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {ui(choice.label)}
          </option>
        ))}
      </select>
    </div>
  );
}

/** The kit-name dialog of «Αποθήκευση στυλ» (the editor's `PromptDialog`). */
export const KIT_NAME_PROMPT = {
  title: "Αποθήκευση στυλ",
  message: "Δώστε ένα όνομα στην εμφάνιση. Μια εμφάνιση με το ίδιο όνομα αντικαθίσταται.",
  label: "Όνομα εμφάνισης",
} as const;

/** The colours a look card shows, as hex: the page, its soft surface, the accent, the text and the text on the accent. */
interface LookColors {
  background: string;
  surface: string;
  accent: string;
  text: string;
  onAccent: string;
}

/** A card's colour for `token` (`gold`): the theme's light value when it is a hex colour, else the site's base colour. */
function lightHex(tokens: Theme["tokens"], token: string): string {
  const own = tokens[`--${token}`]?.light ?? "";
  return isHexColor(own) && own.length <= 7 ? own : (BASE_PALETTE[token] ?? "#ffffff");
}

/** What a saved look (a whole theme) shows on its card. */
function themeLookColors(theme: Theme): LookColors {
  const { tokens } = theme;
  return {
    background: lightHex(tokens, "background"),
    surface: lightHex(tokens, "surface"),
    accent: lightHex(tokens, "gold"),
    text: lightHex(tokens, "foreground"),
    onAccent: lightHex(tokens, "primary-foreground"),
  };
}

const LOOK_CARD_STYLE = {
  display: "flex",
  flexDirection: "column",
  gap: "0.35rem",
  width: "10rem",
  padding: "0.5rem",
  textAlign: "start",
  cursor: "pointer",
  // `.button-ghost` is a pill; a three-line card is a rounded rectangle.
  borderRadius: "var(--rs-radius-md)",
} as const;

/**
 * One ready or saved look as a card: a strip of its colours, a sample heading and button in them, and its name. Pressing it
 * applies the look (one undo step in the notice line). The sample is only a picture, so it is hidden from screen readers; the
 * button's own name is the look's.
 */
function LookCard({ name, colors, onApply }: { name: string; colors: LookColors; onApply: () => void }) {
  return (
    <button type="button" className="button-ghost" style={LOOK_CARD_STYLE} onClick={onApply} aria-label={ui("Εφαρμογή της εμφάνισης {name}", { name })}>
      <span aria-hidden="true" style={{ display: "flex", height: "0.6rem", width: "100%" }}>
        {[colors.background, colors.surface, colors.accent, colors.text].map((color, index) => (
          <span key={index} style={{ flex: 1, background: color, border: "1px solid rgba(128,128,128,0.4)" }} />
        ))}
      </span>
      <span aria-hidden="true" style={{ display: "block", padding: "0.4rem", background: colors.background, color: colors.text }}>
        <span style={{ display: "block", fontWeight: 700 }}>{ui("Τίτλος")}</span>
        <span style={{ display: "inline-block", marginTop: "0.25rem", padding: "0.1rem 0.5rem", background: colors.accent, color: colors.onAccent }}>
          {ui("Κουμπί")}
        </span>
      </span>
      <span>{name}</span>
    </button>
  );
}

/** The saved looks of this browser, once, to bring them into the library (UXF-06): the ones the library has by name are left alone. */
export async function importBrowserLooks(looks: LookCommands, inLibrary: readonly SavedLook[]): Promise<SavedLook[]> {
  // The library stores a name trimmed, so the names are compared trimmed.
  const known = new Set(inLibrary.map((look) => look.name.trim()));
  const imported: SavedLook[] = [];
  const refused: StyleKit[] = [];
  for (const kit of loadKits()) {
    if (known.has(kit.name.trim())) continue;
    const saved = await looks.save({ name: kit.name, theme: kit.theme });
    // A refused look (an old name the library does not accept) must not hold back the ones after it.
    if (!saved.ok) {
      refused.push(kit);
      continue;
    }
    imported.push(saved.value);
  }
  // Only the refused looks stay in the browser's list, so nothing is lost; the rest are in the library now.
  if (refused.length > 0) saveKits(refused);
  else forgetBrowserKits();
  return imported;
}

type SavedLooksLevel = ReturnType<typeof useSubgroupLevel>;

/** What «Έτοιμες εμφανίσεις» says first: where the looks the Owner saves are kept. */
function KitActionsIntro({ inLibrary }: { inLibrary: boolean }) {
  return (
    <p className="field-desc">
      {ui("Οι έτοιμες εμφανίσεις αλλάζουν χρώματα και γραμματοσειρές μαζί και περνούν τον έλεγχο αντίθεσης. Μετά την εφαρμογή μπορείτε να την αναιρέσετε.")}{" "}
      {inLibrary
        ? ui("Οι εμφανίσεις που αποθηκεύετε εσείς μένουν στη βιβλιοθήκη σας και φαίνονται σε όλους τους ιστοτόπους σας.")
        : ui("Οι εμφανίσεις που αποθηκεύετε εσείς κρατιούνται μόνο σε αυτό το πρόγραμμα περιήγησης, σε αυτή τη συσκευή.")}
    </p>
  );
}

/** The Owner's saved looks as cards, one level below «Έτοιμες εμφανίσεις»; nothing while there are none. */
function KitActionsSaved({ kits, level, onApply }: { kits: StyleKit[]; level: SavedLooksLevel; onApply: (next: Theme, name: string) => void }) {
  if (kits.length === 0) return null;
  return (
    <>
      {/* One level below «Έτοιμες εμφανίσεις»: h4 in the inspector, h5 in a settings card (UXF2-B4-L review). */}
      {createElement(level, { className: "field-desc" }, ui("Αποθηκευμένες εμφανίσεις"))}
      <div className="section-add">
        {kits.map((kit) => (
          <LookCard key={kit.name} name={kit.name} colors={themeLookColors(kit.theme)} onApply={() => onApply(kit.theme, kit.name)} />
        ))}
      </div>
    </>
  );
}

/**
 * «Έτοιμες εμφανίσεις»: the ready looks and the Owner's saved ones as cards, at the top of the Στυλ tab. The saved looks live
 * in the library (every site of this computer, backed up with it); where the host has no library they stay in this browser.
 */
function KitActions({ value, onApply }: { value: Theme; onApply: (next: Theme, name: string) => void }) {
  const { dialogs, library } = useEditor();
  const savedLooksLevel = useSubgroupLevel(true);
  const looks = library?.commands.looks;
  const [kits, setKits] = useState<StyleKit[]>(() => (typeof window === "undefined" || looks ? [] : loadKits()));
  /** The library's refusal of a save, in its own Greek sentence. */
  const [problem, setProblem] = useState("");

  // The library's looks, then the old browser ones brought in once.
  useEffect(() => {
    if (!looks) return;
    let mounted = true;
    void looks.list().then(async (listed) => {
      if (!mounted) return;
      if (!listed.ok) {
        // A library that cannot be read (a damaged looks file) says so instead of showing no looks.
        setProblem(listed.message);
        return;
      }
      setKits(listed.value);
      const imported = await importBrowserLooks(looks, listed.value);
      if (mounted && imported.length > 0) setKits([...listed.value, ...imported]);
    });
    return () => {
      mounted = false;
    };
  }, [looks]);

  function randomLook() {
    const kit = pickThemeKit(value, THEME_KITS, Math.random);
    if (kit) onApply(applyKit(value, kit), kit.name);
  }

  async function saveCurrentAsKit() {
    const name = await dialogs.prompt(KIT_NAME_PROMPT);
    if (!name) return;
    let look: StyleKit = { name, theme: value };
    if (looks) {
      const saved = await looks.save(look);
      if (!saved.ok) {
        setProblem(saved.message);
        return;
      }
      // The library's own copy (its name is trimmed), so the list here matches what a reload shows.
      look = saved.value;
    }
    setProblem("");
    const next = [...kits.filter((k) => k.name !== look.name), look];
    setKits(next);
    if (!looks) saveKits(next);
  }

  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Έτοιμες εμφανίσεις")}</SubgroupTitle>
      <KitActionsIntro inLibrary={Boolean(looks)} />
      <div className="section-add">
        <button type="button" className="button-ghost" onClick={randomLook}>
          {ui("Τυχαίο στυλ")}
        </button>
        <button type="button" className="button-ghost" onClick={saveCurrentAsKit}>
          {ui("Αποθήκευση στυλ")}
        </button>
      </div>
      {problem ? (
        <p role="status" className="save-status save-status-error">
          {problem}
        </p>
      ) : null}
      <KitActionsSaved kits={kits} level={savedLooksLevel} onApply={onApply} />
      <KitGroupList value={value} onApply={onApply} />
    </div>
  );
}

/** The ready looks, one closed group per colour family with its count in the summary; only the first group starts open (UXF2-B4-J). */
export function KitGroupList({ value, onApply }: { value: Theme; onApply: (next: Theme, name: string) => void }) {
  return (
    <>
      {kitsByGroup(THEME_KITS).map(({ group, kits: groupKits }, index) => (
        <details key={group.id} open={index === 0}>
          <summary className="field-desc">{`${ui(group.name)} (${groupKits.length})`}</summary>
          <div className="section-add">
            {groupKits.map((kit) => (
              <LookCard key={kit.id} name={ui(kit.name)} colors={kitLookColors(kit)} onApply={() => onApply(applyKit(value, kit), kit.name)} />
            ))}
          </div>
        </details>
      ))}
    </>
  );
}

/** What a ready look shows on its card: its light colours. */
function kitLookColors(kit: ThemeKit): LookColors {
  return { background: kit.light.background, surface: kit.light.surface, accent: kit.light.accent, text: kit.light.foreground, onAccent: kit.light.onAccent };
}
