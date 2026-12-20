"use client";

import type { CSSProperties } from "react";
import { ADMIN_COLORS } from "@/lib/admin-palette";
import type { Content } from "@/lib/schema";
import {
  BUTTON_RADIUS_ROUNDED,
  CORNER_RADIUS,
  MENU_INSET,
  resolveButtons,
  resolveCorners,
  resolveMenuBar,
  SHAPE_CHOICES,
  withShape,
  type ShapeButtons,
  type ShapeCorners,
  type ShapeMenuBar,
} from "@/lib/theme-shape";
import { ui } from "@/lib/ui-text";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

type Theme = Content["theme"];

/** The words of each choice: its keyword and the Greek text the list shows (the English is in `ui-text/en/drk1112-look.ts`). */
const CORNER_WORDS: Readonly<Record<ShapeCorners, string>> = {
  square: "Τετράγωνες",
  standard: "Κανονικές (προεπιλογή)",
  soft: "Απαλές",
  round: "Στρογγυλές",
};
const BUTTON_WORDS: Readonly<Record<ShapeButtons, string>> = {
  pill: "Στρογγυλά άκρα, σαν χάπι (προεπιλογή)",
  rounded: "Απαλές γωνίες",
};
const MENU_BAR_WORDS: Readonly<Record<ShapeMenuBar, string>> = {
  bar: "Σε όλο το πλάτος (προεπιλογή)",
  floating: "Αιωρούμενη, σαν χάπι",
};

/** What the three rows change, said under the title. */
const SHAPE_NOTE =
  "Διαλέξτε πόσο στρογγυλά είναι τα κουτιά και οι κάρτες, τα κουμπιά και η μπάρα του μενού. Η προεπισκόπηση από κάτω και η σελίδα αλλάζουν αμέσως. Η «προεπιλογή» κάθε γραμμής αφήνει την εμφάνιση όπως ήταν και δεν αποθηκεύει τίποτα.";

/** One row: a name, a list of choices, a line saying what the choice changes, the keyword now in force. */
function ShapeRow({
  label,
  hint,
  words,
  keys,
  value,
  onChange,
}: {
  label: string;
  hint: string;
  words: Readonly<Record<string, string>>;
  keys: readonly string[];
  value: string;
  onChange: (next: string) => void;
}) {
  return (
    <label className="token-field">
      <span className="field-desc">{ui(label)}</span>
      <select
        className="field-input field-size-fit"
        aria-label={`${ui("Στρογγυλότητα")}: ${ui(label)}`}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {keys.map((key) => (
          <option key={key} value={key}>
            {ui(words[key] ?? key)}
          </option>
        ))}
      </select>
      <span className="field-desc">{ui(hint)}</span>
    </label>
  );
}

/** The preview's own sizes: a thumbnail of a page, so the radii are the site's own scaled by this much. */
const PREVIEW_SCALE = 0.75;
const PREVIEW_PX_PER_REM = 16 * PREVIEW_SCALE;

/** A radius in rem (`0.75rem`) as a CSS length at the preview's scale: the page's proportions, in a smaller box. */
function scaledRem(rem: string): string {
  return `${(parseFloat(rem) * PREVIEW_PX_PER_REM).toFixed(2)}px`;
}

/** The preview's boxes, as inline styles (the editor's stylesheet knows nothing of the site's radii). */
function previewStyles(theme: Theme) {
  const corners = resolveCorners(theme.shape);
  const floating = resolveMenuBar(theme.shape) === "floating";
  const field = scaledRem(CORNER_RADIUS[corners]);
  const card = corners === "standard" ? field : `calc(${field} * 1.4)`;
  const button = resolveButtons(theme.shape) === "pill" ? "9999px" : scaledRem(BUTTON_RADIUS_ROUNDED);
  const frame: CSSProperties = {
    padding: floating ? scaledRem(MENU_INSET) : 0,
    background: ADMIN_COLORS.surfaceAlt,
    border: `1px solid ${ADMIN_COLORS.hairline}`,
    borderRadius: 8,
    overflow: "hidden",
  };
  const menu: CSSProperties = {
    display: "flex",
    alignItems: "center",
    gap: 10,
    padding: "6px 12px",
    background: ADMIN_COLORS.surface,
    color: ADMIN_COLORS.ink,
    fontSize: 12,
    border: floating ? `1px solid ${ADMIN_COLORS.border}` : "none",
    borderBottom: `1px solid ${ADMIN_COLORS.border}`,
    borderRadius: floating ? 9999 : 0,
    boxShadow: floating ? "0 4px 12px rgba(0,0,0,0.12)" : "none",
  };
  const body: CSSProperties = { display: "flex", gap: 10, alignItems: "flex-start", padding: 12, flexWrap: "wrap" };
  const cardBox: CSSProperties = {
    flex: "1 1 8rem",
    minWidth: 0,
    padding: 10,
    background: ADMIN_COLORS.surface,
    color: ADMIN_COLORS.ink,
    border: `1px solid ${ADMIN_COLORS.border}`,
    borderRadius: card,
    fontSize: 12,
    display: "flex",
    flexDirection: "column",
    gap: 6,
  };
  const inputBox: CSSProperties = { padding: "4px 8px", border: `1px solid ${ADMIN_COLORS.control}`, borderRadius: field, color: ADMIN_COLORS.muted, fontSize: 11 };
  const buttonBox: CSSProperties = {
    alignSelf: "flex-start",
    padding: "4px 12px",
    background: ADMIN_COLORS.accent,
    color: ADMIN_COLORS.onAccent,
    borderRadius: button,
    fontSize: 11,
  };
  const menuButton: CSSProperties = { ...buttonBox, marginLeft: "auto", alignSelf: "center" };
  return { frame, menu, body, cardBox, inputBox, buttonBox, menuButton };
}

/**
 * A small page that follows the three choices at once: a menu bar with its button, and a card holding a field and a
 * button. Drawn with the site's own radii at three quarters of their size (the same `theme-shape` values the site's
 * stylesheet writes), so it shows what each list does before the page itself is looked at.
 */
function ShapePreview({ value }: { value: Theme }) {
  const look = previewStyles(value);
  return (
    <div role="img" aria-label={ui("Μικρή προεπισκόπηση: μπάρα μενού, κάρτα, πεδίο και κουμπιά με την επιλεγμένη στρογγυλότητα")} style={look.frame}>
      <div aria-hidden style={look.menu}>
        <strong>{ui("Ιατρείο")}</strong>
        <span>{ui("Υπηρεσίες")}</span>
        <span>{ui("Επικοινωνία")}</span>
        <span style={look.menuButton}>{ui("Ραντεβού")}</span>
      </div>
      <div aria-hidden style={look.body}>
        <div style={look.cardBox}>
          <strong>{ui("Κάρτα")}</strong>
          <span style={look.inputBox}>{ui("Πεδίο")}</span>
          <span style={look.buttonBox}>{ui("Κουμπί")}</span>
        </div>
      </div>
    </div>
  );
}

/**
 * «Στρογγυλότητα» (DRK1112): the corners of the boxes, the shape of the buttons and the look of the menu bar
 * (`theme.shape`). Each choice is a normal theme edit (live preview, undo, saved with the draft) through
 * `withShape`, which stores nothing for the keyword that names the site's present look. Under the three lists a small
 * preview shows the combination.
 */
export function ShapeEditor({ value, onChange }: { value: Theme; onChange: (next: Theme) => void }) {
  // The lists only offer their own keywords, so each value read back is one of them.
  return (
    <div className="field-group">
      <SubgroupTitle>{ui("Στρογγυλότητα")}</SubgroupTitle>
      <p className="field-desc">{ui(SHAPE_NOTE)}</p>
      {/* A row, not a field group: in a column each field would take its 9rem basis as height. */}
      <div className="token-row">
        <ShapeRow
          label="Γωνίες κουτιών και καρτών"
          hint="Αλλάζουν τα κουτιά, οι κάρτες, οι φωτογραφίες και τα πεδία."
          words={CORNER_WORDS}
          keys={SHAPE_CHOICES.corners}
          value={resolveCorners(value.shape)}
          onChange={(next) => onChange(withShape(value, "corners", next as ShapeCorners))}
        />
        <ShapeRow
          label="Σχήμα κουμπιών"
          hint="Όλα τα στρογγυλά κουμπιά του ιστότοπου, και της μπάρας του μενού."
          words={BUTTON_WORDS}
          keys={SHAPE_CHOICES.buttons}
          value={resolveButtons(value.shape)}
          onChange={(next) => onChange(withShape(value, "buttons", next as ShapeButtons))}
        />
        <ShapeRow
          label="Μπάρα μενού"
          hint="Η αιωρούμενη μπάρα στέκεται πάνω από τη σελίδα. Στο κινητό γίνεται στρογγυλεμένη κάρτα."
          words={MENU_BAR_WORDS}
          keys={SHAPE_CHOICES.menuBar}
          value={resolveMenuBar(value.shape)}
          onChange={(next) => onChange(withShape(value, "menuBar", next as ShapeMenuBar))}
        />
      </div>
      <ShapePreview value={value} />
    </div>
  );
}
