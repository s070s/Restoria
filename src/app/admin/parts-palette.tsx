"use client";

import {
  AlignLeft,
  ClipboardList,
  Image as ImageIcon,
  List,
  Map as MapIcon,
  MousePointerClick,
  MoveVertical,
  Puzzle,
  SeparatorHorizontal,
  Square,
  Star,
  Type,
  Video,
  type LucideIcon,
} from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type DragEvent } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { NARROW_QUERY } from "@/lib/admin-layout";
import { PART_NEEDS } from "@/lib/parts/new-part";
import { ADDABLE_PART_KINDS, type PartKind } from "@/lib/parts/tokens";
import { ui } from "@/lib/ui-text";
import { fieldMeta } from "./field-kit";
import { partKindName } from "./parts-builder";
import { RequiredLegend, RequiredMark } from "./required-mark";
import { partDragType, PART_DRAG_TYPE } from "./preview/protocol";
import { useMediaQuery } from "./shell/frame-hooks";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * «Δομικά στοιχεία» (plan 42 phase 4, DESIGN §4.2): the 13 part kinds as big tiles with a picture. Drag a tile into
 * the preview — the frame draws a blue line where it lands, and a box that would break a limit refuses there — or
 * click it to add the part after the chosen one (into a chosen box). A kind that needs a choice starts with the
 * site's first picture, form or component (changed afterwards in «Περιεχόμενο»); a video asks for its address here
 * first, and a kind the site has nothing for says what is missing. The Owner's editor only (D9 a).
 *
 * A touch screen has no HTML drag and drop: there a first tap picks the tile up (`armed`), and the next part chosen —
 * a box in «Δομή» or in the preview — is where it goes (`PartsEditor`); a second tap on the same tile adds it after
 * the chosen part, as a click does.
 */

/** Each kind's picture. */
const TILE_ICONS: Readonly<Record<PartKind, LucideIcon>> = {
  box: Square,
  text: Type,
  rich: AlignLeft,
  image: ImageIcon,
  button: MousePointerClick,
  icon: Star,
  list: List,
  video: Video,
  map: MapIcon,
  form: ClipboardList,
  divider: SeparatorHorizontal,
  spacer: MoveVertical,
  use: Puzzle,
};

/** What a kind the site has no choice for says (its tile is then not dragged). */
const MISSING: Readonly<Partial<Record<PartKind, string>>> = {
  image: "Τα «Πολυμέσα» δεν έχουν ακόμη εικόνα: ανεβάστε μία με το «Ανέβασμα φωτογραφίας…» της επιλογής φωτογραφίας ή από τα «Πολυμέσα».",
  form: "Ο ιστότοπος δεν έχει ακόμη φόρμα: φτιάξτε μία από τις «Ρυθμίσεις ιστότοπου» → «Φόρμες».",
  use: "Ο ιστότοπος δεν έχει ακόμη αποθηκευμένο στοιχείο.",
};

const PALETTE_STYLES = `
.parts-palette { display: grid; grid-template-columns: repeat(auto-fill, minmax(5.5rem, 1fr)); gap: 0.4rem; }
.parts-tile { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 0.3rem; min-height: 4.5rem; padding: 0.5rem 0.25rem; border: 1px solid ${P.border}; border-radius: 0.5rem; background: ${P.surface}; color: ${P.ink}; font: inherit; font-size: 0.8rem; line-height: 1.2; text-align: center; cursor: grab; }
.parts-tile svg { width: 1.5rem; height: 1.5rem; color: ${P.accent}; }
.parts-tile:hover { border-color: ${P.accent}; background: ${P.accentBg}; }
.parts-tile:focus-visible { outline: 2px solid ${P.focus}; outline-offset: 2px; }
.parts-tile[aria-disabled="true"] { cursor: default; opacity: 0.6; }
.parts-tile:active { cursor: grabbing; }
.parts-tile[aria-pressed="true"] { border-color: ${P.accent}; box-shadow: 0 0 0 1px ${P.accent}; background: ${P.accentBg}; }
.parts-armed { display: flex; flex-wrap: wrap; align-items: center; gap: 0.4rem; }
.parts-armed .field-desc { flex: 1 1 12rem; margin: 0; }
.parts-video { display: flex; flex-wrap: wrap; align-items: flex-end; gap: 0.4rem; }
.parts-video .field { flex: 1 1 12rem; }
@media (pointer: coarse) { .parts-tile { min-height: 5rem; } }
@media (prefers-reduced-motion: no-preference) { .parts-tile { transition: background-color 120ms, border-color 120ms; } }
`;

interface PartsPaletteProps {
  /** Whether the site has a first choice for the kind (`PART_NEEDS`): a picture, a form, a saved component. */
  hasChoice: (kind: PartKind) => boolean;
  /** Add a part of `kind` next to the chosen one; a video brings its typed address. */
  onAdd: (kind: PartKind, value?: string) => void;
  /** A kind the site has nothing for was clicked: its sentence is said. */
  onMissing: (sentence: string) => void;
  /** The tile picked up by a tap on a touch screen, waiting for the part it goes into; null when none. */
  armed: PartKind | null;
  /** Pick a tile up (a first tap on a touch screen), or put it down (null). */
  onArm: (kind: PartKind | null) => void;
}

/** A screen whose pointer is a finger: there tiles cannot be dragged (no HTML drag and drop on touch). */
const TOUCH_QUERY = "(pointer: coarse)";

function isTouchScreen(): boolean {
  return typeof window !== "undefined" && window.matchMedia(TOUCH_QUERY).matches;
}

/** Whether a tile can be dragged: its kind needs nothing, or the site has a first choice for it (not a video). */
function draggableKind(kind: PartKind, hasChoice: (kind: PartKind) => boolean): boolean {
  const need = PART_NEEDS[kind];
  if (!need) return true;
  return need !== "video" && hasChoice(kind);
}

export function PartsPalette({ hasChoice, onAdd, onMissing, armed, onArm }: PartsPaletteProps) {
  const id = useId();
  // The settings show as a bottom sheet at this width (`NARROW_QUERY`, the inspector's own).
  const narrow = useMediaQuery(NARROW_QUERY);
  const touch = useMediaQuery(TOUCH_QUERY);
  // A finger under the bottom sheet's width: only «Δομή» is reachable (a mouse click still adds the part at once).
  const tapIntoStructureOnly = narrow && touch;
  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const videoInput = useRef<HTMLInputElement>(null);
  // The video tile asks for the address first: its field takes the keyboard as it opens.
  useEffect(() => {
    if (videoOpen) videoInput.current?.focus();
  }, [videoOpen]);

  function onTileClick(kind: PartKind) {
    if (kind === "video") {
      setVideoOpen(true);
      return;
    }
    const missing = MISSING[kind];
    if (PART_NEEDS[kind] && !hasChoice(kind) && missing) {
      onMissing(ui(missing));
      return;
    }
    // On a touch screen the first tap picks the tile up; tapping it again adds it, as a click does.
    if (armed !== kind && isTouchScreen()) {
      onArm(kind);
      return;
    }
    if (armed !== null) onArm(null);
    onAdd(kind);
  }

  function onDragStart(event: DragEvent<HTMLButtonElement>, kind: PartKind) {
    // The frame reads the kind from the type's name while the tile is held (`dragover` cannot read the data).
    event.dataTransfer.setData(partDragType(kind), kind);
    event.dataTransfer.setData(PART_DRAG_TYPE, kind);
    event.dataTransfer.effectAllowed = "copy";
  }

  function addVideo() {
    const url = videoUrl.trim();
    if (url === "") return;
    onAdd("video", url);
    setVideoUrl("");
    setVideoOpen(false);
  }

  return (
    <section className="field-group" aria-labelledby={`${id}-title`}>
      <PartsPaletteHeader id={id} tapIntoStructureOnly={tapIntoStructureOnly} />
      <PartsPaletteTiles armed={armed} hasChoice={hasChoice} onDragStart={onDragStart} onTileClick={onTileClick} />
      <PartsPaletteArmed armed={armed} narrow={narrow} onArm={onArm} />
      <PartsPaletteVideo
        id={id}
        open={videoOpen}
        url={videoUrl}
        inputRef={videoInput}
        onUrlChange={setVideoUrl}
        onAdd={addVideo}
      />
    </section>
  );
}

/** The style sheet, the title and the one line that says how a tile is used. */
function PartsPaletteHeader({ id, tapIntoStructureOnly }: { id: string; tapIntoStructureOnly: boolean }) {
  return (
    <>
      <style href="restoria-parts-palette" precedence="medium">
        {PALETTE_STYLES}
      </style>
      <SubgroupTitle id={`${id}-title`}>
        {ui("Δομικά στοιχεία")}
      </SubgroupTitle>
      {/* Where the settings are a bottom sheet over the preview, the preview cannot be reached: only «Δομή» is named. */}
      <p className="field-desc">
        {tapIntoStructureOnly
          ? ui("Πατήστε ένα στοιχείο και μετά ένα κουτί στη «Δομή» για να μπει μέσα του.")
          : ui("Σύρετε ένα στοιχείο στην προεπισκόπηση, ή πατήστε το για να μπει μετά το επιλεγμένο.")}
      </p>
    </>
  );
}

/** One tile per addable part kind. */
function PartsPaletteTiles({
  armed,
  hasChoice,
  onDragStart,
  onTileClick,
}: {
  armed: PartsPaletteProps["armed"];
  hasChoice: PartsPaletteProps["hasChoice"];
  onDragStart: (event: DragEvent<HTMLButtonElement>, kind: PartKind) => unknown;
  onTileClick: (kind: PartKind) => unknown;
}) {
  return (
    <div className="parts-palette">
      {ADDABLE_PART_KINDS.map((kind) => {
        const Icon = TILE_ICONS[kind];
        const canDrag = draggableKind(kind, hasChoice);
        const unavailable = PART_NEEDS[kind] !== undefined && kind !== "video" && !hasChoice(kind);
        return (
          <button
            key={kind}
            type="button"
            className="parts-tile"
            draggable={canDrag}
            aria-disabled={unavailable ? "true" : undefined}
            aria-pressed={armed === kind ? true : undefined}
            data-part-tile={kind}
            onDragStart={(event) => onDragStart(event, kind)}
            onClick={() => onTileClick(kind)}
          >
            <Icon aria-hidden="true" />
            <span>{partKindName(kind)}</span>
          </button>
        );
      })}
    </div>
  );
}

/** The note and the cancel button while a tile is picked up on a touch screen. */
function PartsPaletteArmed({ armed, narrow, onArm }: { armed: PartsPaletteProps["armed"]; narrow: boolean; onArm: PartsPaletteProps["onArm"] }) {
  return (
    <>
      {armed ? (
        <div className="parts-armed" role="status">
          <p className="field-desc">
            {narrow
              ? ui("«{name}»: πατήστε ένα κουτί στη «Δομή» για να μπει μέσα του, ή πατήστε ξανά το στοιχείο για να μπει μετά το επιλεγμένο.", {
                  name: partKindName(armed),
                })
              : ui("«{name}»: πατήστε ένα κουτί στη «Δομή» ή στην προεπισκόπηση για να μπει μέσα του, ή πατήστε ξανά το στοιχείο για να μπει μετά το επιλεγμένο.", {
                  name: partKindName(armed),
                })}
          </p>
          <button type="button" className="button-ghost" onClick={() => onArm(null)}>
            {ui("Άκυρο")}
          </button>
        </div>
      ) : null}
    </>
  );
}

/** The address field and the add button of the video tile. */
function PartsPaletteVideo({
  id,
  open,
  url,
  inputRef,
  onUrlChange,
  onAdd,
}: {
  id: string;
  open: boolean;
  url: string;
  inputRef: ComponentProps<"input">["ref"];
  onUrlChange: (url: string) => unknown;
  onAdd: () => unknown;
}) {
  return (
    <>
      {open ? (
        <div className="parts-video" role="group" aria-label={partKindName("video")}>
          <div className="field">
            <RequiredLegend />
            <label className="field-label" htmlFor={`${id}-video`}>
              {fieldMeta("sections.parts.video.url").label}
              <RequiredMark />
            </label>
            <input
              ref={inputRef}
              id={`${id}-video`}
              aria-required="true"
              className="field-input field-size-l"
              type="url"
              value={url}
              onChange={(event) => onUrlChange(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === "Enter") onAdd();
              }}
            />
          </div>
          <button type="button" className="button-ghost" disabled={url.trim() === ""} onClick={onAdd}>
            {ui("Προσθήκη")}
          </button>
        </div>
      ) : null}
    </>
  );
}
