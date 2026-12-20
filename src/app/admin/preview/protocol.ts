import type { LayoutPatch } from "@/lib/freeform-canvas";
import type { LayoutBreakpoint } from "@/lib/layout-breakpoints";
import type { MediaDimensionsMap } from "@/lib/media-optimize";
import type { PickMode } from "@/lib/preview-post";
import type { Content } from "@/lib/schema";
import type { EditorLocale } from "../locale-context";

/**
 * The `postMessage` contract between `../live-preview.tsx` (the `/admin`
 * panel) and `PreviewApp` (this route, loaded inside that panel's iframe) —
 * plan 15 task 16, extended by the live-preview fidelity design (Part A
 * Unit 4). Both sides check `event.origin` before trusting a message, so
 * this only ever carries same-origin traffic; the string `source` tags
 * exist so either side can ignore any other message landing on `window`
 * (browser extensions, devtools, etc.), and `src/lib/preview-messages.ts`
 * validates each message's shape on arrival (plan 34, DESIGN §3.5).
 */
export const PREVIEW_READY = "restoria-admin-preview-ready";
export const PREVIEW_CONTENT = "restoria-admin-preview-content";
export const PREVIEW_NAVIGATE = "restoria-admin-preview-navigate";
export const PREVIEW_LOCALE = "restoria-admin-preview-locale";

export const PREVIEW_HEIGHT = "restoria-admin-preview-height"; // child → parent

/** Child → parent, `editor.bare` frames only: how tall the drawn sections are, in the frame's own (unscaled) pixels. */
export interface PreviewHeightMessage {
  source: typeof PREVIEW_HEIGHT;
  height: number;
}

/** Child → parent, sent once on mount (and implicitly re-sent on every
 * iframe reload): "my listener is attached, send me what you have." */
export interface PreviewReadyMessage {
  source: typeof PREVIEW_READY;
}

/** Parent → child: the live draft to render, resolved for the given page. */
export interface PreviewContentMessage {
  source: typeof PREVIEW_CONTENT;
  content: Content;
  activePageSlug: string | undefined;
  /**
   * D2: a service's own page (`/services/<slug>`, `practice.services[]`) is shown instead of the active page — a link
   * to it clicked in the preview, or the service chosen in «Ρυθμίσεις ιστότοπου → Ιατρείο». Absent: the active page.
   */
  servicePage?: string;
  locale: EditorLocale;
  /** `content/media/<path>` → a URL the preview's readers consult before the `/media/<path>` default. The editor
   *  writes every file straight into the site's folder, so it always sends `{}`. */
  stagedMedia: Record<string, string>;
  /**
   * `content/media/<path>` → its pixel size, the site's own (`mediaSizesOf`): the readers' `generatedMediaDimensions`, so a
   * free photo draws at its own ratio as on the published site. Absent: the editor's own build-time sizes (a fixture's).
   */
  mediaSizes?: MediaDimensionsMap;
  /* Plan 34 (DESIGN §3.5): `LivePreview` always sends these. */
  /** `<base>/media/` — `content/media/x` resolves to `mediaBase + "x"`; null: the site's own `/media/`. */
  mediaBase: string | null;
  /** `<base>/public/` — a site-root path `/images/…` resolves to `publicBase + "images/…"`; null: as written. */
  publicBase: string | null;
  /** Load `theme.fonts` from Google Fonts in the preview (the editor always does: nothing was built for the site). */
  liveFonts: boolean;
  editor: PreviewEditorState;
}

/* ---- Plan 34 canvas protocol (DESIGN §3.5). `index` is always the RAW index
   into `page.sections` (hidden and unresolvable entries included). ---- */
export const PREVIEW_SELECT = "restoria-admin-preview-select"; // parent → child
export const PREVIEW_PICK = "restoria-admin-preview-pick"; // child → parent
export const PREVIEW_ACTION = "restoria-admin-preview-action"; // child → parent
export const PREVIEW_INLINE_COMMIT = "restoria-admin-preview-inline-commit"; // child → parent
export const PREVIEW_KEY = "restoria-admin-preview-key"; // child → parent

/** Editor-mode state the parent sends with every content message. */
export interface PreviewEditorState {
  /** `false` for read-only hosts: no inline edit, no toolbar actions. */
  editable: boolean;
  /** View → «Περιγράμματα ενοτήτων». */
  showOutlines: boolean;
  /** The parent's transform scale k (DESIGN §4.1), for toolbar sizing. `LivePreview` measures it and
   *  overwrites whatever its `editor` prop carried. */
  scale: number;
  /**
   * The window is under 900 px wide, where the inspector is a bottom sheet over the preview (whether or not it is
   * open): the frame's bottom-fixed chrome (the canvas toolbar, the notice line) moves to the top. Absent ⇒ at the bottom.
   */
  controlsAtTop?: boolean;
  /** `sectionKey()` per raw index of the active page (stable React keys). */
  keys: readonly string[];
  /**
   * The name of each section per raw index, as its outline row words it («3. Κεντρική εικόνα — …», task 36-3): the
   * canvas toolbar shows the selected one's, so the outline and the canvas name it alike. Absent ⇒ the type's label.
   */
  labels?: readonly string[];
  /** Section type → `inlineTextFields(spec)`, computed once in the parent so specs stay out of the preview bundle. */
  inlineFields: Record<string, string[]>;
  /** Section type → `mediaFields(spec)`. */
  mediaFields: Record<string, string[]>;
  /** Section type → Greek "where to add content" sentence, shown in the empty-section card. A type listed
   *  here also gets «Επεξεργασία στοιχείων» (`edit-data`) on its toolbar and card, so list exactly the
   *  types whose content lives outside their props (`spec.data`). */
  emptyHints: Record<string, string>;
  /**
   * Plan 42 phase 4: the mouse builder of a «Σύνθεση» is on — parts are dragged in from «Δομικά στοιχεία», moved,
   * copied and deleted in the preview. Off (absent) on the Doctor's `/admin` (D9 a: content only) and read-only.
   */
  builder?: boolean;
  /** Part kind → its Greek name (`PART_SPECS`), for the selected part's chip and path; sent so specs stay out. */
  partNames?: Record<string, string>;
  /**
   * Only the page's sections, in the site's theme, without its header and footer: a component's own picture, as
   * «Ενημέρωση» shows its old and new version side by side (plan 42 phase 4). Absent on the editor's own preview.
   */
  bare?: boolean;
}

/** Parent → child: select (outline + toolbar) the section at raw `index`, or clear with `null`. */
export interface PreviewSelectMessage {
  source: typeof PREVIEW_SELECT;
  index: number | null;
  field?: string;
  item?: number;
  scroll: boolean;
}

export const PREVIEW_REPLAY = "restoria-admin-preview-replay"; // parent → child

/**
 * Parent → child: play the entrance of the section at raw `index` again (the animation panel's replay button, RS-ANIM-05), or
 * of one part of it (`part`, a «Σύνθεση» part's id, as the builder marks it with `data-part`). The frame hides the target and
 * runs its entrance from the start, whether or not it was below the fold.
 */
export interface PreviewReplayMessage {
  source: typeof PREVIEW_REPLAY;
  index: number;
  part?: string;
}

/** Child → parent: the operator clicked inside a section (and maybe on a field or a list item). */
export interface PreviewPickMessage {
  source: typeof PREVIEW_PICK;
  index: number;
  field?: string;
  item?: number;
  /**
   * The click was a carousel's own control: the section is selected, but the editor stays where it is (on a phone
   * the preview stays in view, and the keyboard stays on the control), so the slide can be looked through.
   */
  keepPane?: true;
  /**
   * `edit`: the click started an in-place edit of the clicked text, so one click both selects and edits (UXF-15). The
   * editor then selects without opening the settings column, which would resize the preview under the pointer.
   */
  mode?: PickMode;
}

/** The selected section's toolbar commands, in toolbar order — the one list the type, the toolbar and the message validator use. */
export const SECTION_ACTIONS = ["open-settings", "move-up", "move-down", "duplicate", "toggle-hidden", "delete", "insert-after", "edit-data", "insert-before"] as const;
export type SectionAction = (typeof SECTION_ACTIONS)[number];

/** Child → parent: a button of the selected section's toolbar. */
export interface PreviewActionMessage {
  source: typeof PREVIEW_ACTION;
  index: number;
  action: SectionAction;
}

/** Child → parent: an inline text edit ended with Enter or blur. */
export interface PreviewInlineCommitMessage {
  source: typeof PREVIEW_INLINE_COMMIT;
  index: number;
  field: string;
  locale: EditorLocale;
  value: string;
}

/** The editor's keyboard commands; A2's `editorShortcut()` returns one of these. */
export type EditorShortcut =
  | "save"
  | "undo"
  | "redo"
  | "duplicate"
  | "move-up"
  | "move-down"
  | "toggle-hidden"
  | "delete"
  | "deselect"
  | "finder"
  | "shortcuts"
  | "next-area"
  | "previous-area";

/** Child → parent: a shortcut pressed while the preview frame had focus (so Ctrl+S never opens «Save page as…»). */
export interface PreviewKeyMessage {
  source: typeof PREVIEW_KEY;
  action: EditorShortcut;
}

/* ---- Plan 42 freeform canvas: an element of the selected «Ελεύθερη σύνθεση» moved, resized or restacked. ---- */
export const PREVIEW_LAYOUT = "restoria-admin-preview-layout"; // child → parent

/** A drag's messages: each new cell while it lasts, the last one when it is let go, and Esc / a lost pointer. */
export const LAYOUT_PHASES = ["move", "end", "cancel"] as const;
export type LayoutPhase = (typeof LAYOUT_PHASES)[number];

/**
 * Child → parent: write `patch` into element `element`'s layout for `breakpoint` (the frame's own screen size) in
 * the section at raw `index`. Every message of one drag carries the same `gesture` number, so the editor makes the
 * whole drag ONE undo step: «move» edits, «end» closes the step, «cancel» takes the drag back (its `patch` is the
 * values from before the drag, in case the step was already closed).
 */
export interface PreviewLayoutMessage {
  source: typeof PREVIEW_LAYOUT;
  index: number;
  element: number;
  /** A «Σύνθεση»'s «Ελεύθερο πλέγμα» (plan 42 phase 4): the part whose place this is; `element` is its position. */
  part?: string;
  breakpoint: LayoutBreakpoint;
  gesture: number;
  phase: LayoutPhase;
  patch: LayoutPatch;
}

/** Child → parent: the operator clicked an internal `/el|/en/<slug>` link
 * inside the preview — switch the edited page to `slug` (a feature: the
 * preview's own nav is how you move between pages). `hash` is the link's
 * `#fragment`, if any. `service`: the link was `/services/<service>`, a
 * service's own page (D2; `slug` is then "services"). */
export interface PreviewNavigateMessage {
  source: typeof PREVIEW_NAVIGATE;
  slug: string;
  hash?: string;
  service?: string;
}

/** Child → parent: the operator used the ΕΛ/EN switch inside the preview —
 * the editor's own locale toggle follows. */
export interface PreviewLocaleMessage {
  source: typeof PREVIEW_LOCALE;
  locale: EditorLocale;
}

/* ---- Plan 42 phase 4: the «Σύνθεση» builder in the preview (child → parent). ---- */
export const PREVIEW_PARTS = "restoria-admin-preview-parts";

/** The drag data of a «Δομικά στοιχεία» tile; the kind also rides in a type of its own (`partDragType`). */
export const PART_DRAG_TYPE = "application/x-restoria-part";

/** A tile's kind as a drag type: the frame reads the types while the tile is held (the data only on the drop). */
export function partDragType(kind: string): string {
  return `${PART_DRAG_TYPE}-${kind}`;
}

/** What the builder asks the editor to do to the part tree of the section at raw `index`. */
export const PARTS_OPS = ["insert", "move", "duplicate", "delete", "copy", "paste"] as const;
export type PartsOp = (typeof PARTS_OPS)[number];

/**
 * Child → parent: one change of a «Σύνθεση»'s tree, made with the mouse or a key in the preview. «insert» adds a
 * new part of `kind` (a tile of «Δομικά στοιχεία» dropped there) and «move» moves `part` — both into box `parent`
 * at `at`; «duplicate», «delete», «copy» and «paste» act on (or after) `part`. The editor applies it (the limits
 * decide), as one undo step, and selects the part it leaves chosen.
 */
export interface PreviewPartsMessage {
  source: typeof PREVIEW_PARTS;
  index: number;
  op: PartsOp;
  part?: string;
  kind?: string;
  parent?: string;
  at?: number;
}
