"use client";

import { createContext, useContext } from "react";
import type { DataSource } from "@/lib/field-spec";
import type { PageLinkOption } from "@/lib/freeform-values";
import type { Content } from "@/lib/schema";
import type { DialogsApi } from "./dialogs";
import type { EditorHost, LibraryAnswer, LibraryCommands, SiteRevision, SpamCheckOptions } from "./host";

/**
 * What every part of the editor frame may reach without prop drilling (plan 34, DESIGN §2.2): **stable values
 * only** — the host, the updater-form `setContent`, the selection, the live-region `announce`, the dialogs and
 * the section commands. Each is created once for the editor's lifetime (a function reads the latest document
 * when it is called, never from the render that made it), so a consumer never re-renders because of this
 * context. The document itself and its slices go to the memo'd panels as props.
 */

/**
 * The phone layout (DESIGN §4.1): below 768 px the page itself scrolls and nothing sticks — the task bar, the
 * toolbar and the notices scroll away with it, so they never cover a focused control (WCAG 2.4.11) or the whole
 * screen (1.4.10). The preview starts at «Κινητό» there (plan 62 Phase 5).
 */
export const PHONE_QUERY = "(max-width: 767px)";

/** The Ιστότοπος tab's groups (each a `<details>`), which a way to the site's own data opens. */
export const SITE_GROUP_LABELS = {
  identity: "Ταυτότητα",
  contact: "Επικοινωνία & ωράριο",
  rating: "Βαθμολογία",
  practice: "Ιατρείο",
  chrome: "Κεφαλίδα & υποσέλιδο",
  announcement: "Ανακοίνωση",
  mobileBar: "Μπάρα κινητού",
  presence: "Διαδίκτυο",
  advanced: "Για προχωρημένους",
} as const;

export type SiteGroup = keyof typeof SITE_GROUP_LABELS;

/** The group that edits a section's outside data (`spec.data.source`): «Επεξεργασία στοιχείων» opens it. */
export const SITE_GROUP_OF_SOURCE: Readonly<Record<DataSource, SiteGroup>> = {
  contact: "contact",
  presence: "presence",
  rating: "rating",
  services: "practice",
  cv: "practice",
  credentials: "practice",
  insurance: "practice",
  expertise: "practice",
};

/** A request to open and focus one group of the Ιστότοπος tab (acted on once, like `FocusRequest`). */
export interface SiteGroupFocus {
  group: SiteGroup;
  /** A field of the group to focus (its document path, `siteFieldTarget`) instead of the group's summary. */
  field?: string;
  nonce: number;
}

/** The sidebar's tabs, in order. */
export const EDITOR_TABS = [
  { id: "pages", label: "Σελίδες" },
  { id: "site", label: "Ιστότοπος" },
  { id: "media", label: "Πολυμέσα" },
  { id: "style", label: "Στυλ" },
  { id: "forms", label: "Φόρμες" },
  { id: "blocks", label: "Κοινές ενότητες" },
] as const;

export type EditorTab = (typeof EDITOR_TABS)[number]["id"];

/**
 * Whether the live preview stops redrawing (A-9): on a phone the settings sheet is full width and covers the frame,
 * so every edit made in it would redraw a hidden page. What changed goes out once when the sheet closes.
 */
export function previewPaused(isPhone: boolean, tab: EditorTab): boolean {
  return isPhone && tab !== "pages";
}

/** A section to select, by its stable key (`section-keys.ts`), on the active page. */
export interface SelectTarget {
  key: string;
  /** A field of its settings to focus (a spec field's name, `data-field-path`). */
  field?: string;
  /** A list row of that field (`ITEM_INDEX_ATTRIBUTE`, `settings-focus.ts`), e.g. the clicked gallery photo. */
  item?: number;
  /** Scroll the preview to it (an outline or insert selection; not a click inside the preview). */
  scroll?: boolean;
  /** Move keyboard focus into its settings (a pick in the preview, an insert). */
  focus?: boolean;
  /** `false`: the section is selected but its settings stay closed (an in-place edit in the preview, UXF-15); absent opens them. */
  inspector?: false;
  /** "preview": chosen by a tap in the preview (a pick, its toolbar's «Ρυθμίσεις»): a bottom sheet opens low (V3-10). Absent: anywhere else. */
  from?: "preview";
}

/** Everything the frame can do to one section; the outline, the menus, the canvas toolbar and the shortcuts share it. */
export type SectionCommand =
  | "duplicate"
  | "move-up"
  | "move-down"
  | "move-start"
  | "move-end"
  | "toggle-hidden"
  | "toggle-motion"
  | "edit-animation"
  | "delete"
  | "insert-before"
  | "insert-after"
  | "edit-data";

/** How a `commit` is shown. */
export interface CommitOptions {
  /** Focus the notice's «Αναίρεση» afterwards (the control that was pressed is gone). */
  focusUndo?: boolean;
}

export interface EditorContextValue {
  host: EditorHost;
  /** A linked site: rendered, never written (every editing control sits in a disabled `<fieldset>`). */
  readOnly: boolean;
  setContent: (next: Content | ((prev: Content) => Content)) => void;
  /**
   * A photo was renamed on disk (UXF-05): moves every reference to it, in the live document and in every undo and redo
   * step (so Ctrl+Z never brings back the old name), and saves at once (`media-rename.ts`). Not an undo step of its own.
   */
  renameMediaReferences: (path: string, newPath: string) => Promise<void>;
  /** Saves what is unsaved now: `true` when nothing is left unsaved (a photo delete is judged against the saved site). */
  saveNow: () => Promise<boolean>;
  /** Selects a section of the active page (or none). */
  select: (target: SelectTarget | null) => void;
  /** Says `text` through the frame's polite live region. */
  announce: (text: string) => void;
  /**
   * Makes `doc` — a changed document — the document as one undoable change that is said (`text`, through the
   * live region) and shown in the notice line with «Αναίρεση», as every section command is. The Σελίδες tab uses
   * it for what it computes itself: a dragged row, the page commands, «Αποθήκευση ως κοινή ενότητα…». Nothing happens on
   * a read-only site. `options.focusUndo` moves keyboard focus to the notice's «Αναίρεση» — for a removal whose
   * pressed button is gone (the Στυλ tab's «Αφαίρεση», audit 38 THEME-09), as the preview toolbar's delete does.
   */
  commit: (doc: Content, text: string, options?: CommitOptions) => void;
  dialogs: DialogsApi;
  /** Runs `command` on the section at raw index `index` of the active page (default: the selected one). */
  sectionCommand: (command: SectionCommand, index?: number) => void;
  /** Opens the insert picker for position `at` of the active page. */
  openInsert: (at: number) => void;
  /**
   * «Χωρίς θέση»: places entry `index` of `content.unassigned` on the active page (after the selection) or deletes
   * it — announced, undoable from the notice line, with focus moved on (the pressed row is gone).
   */
  unassignedCommand: (command: "place" | "delete", index: number) => void;
  /**
   * «Άνοιγμα ρυθμίσεων»: shows the Ιστότοπος tab with `group` opened and its summary focused, and
   * says so — the way from a section whose data the site owns (`DataSourceForm`) to the whole group. `field` (a
   * document path, `siteFieldTarget`) takes the keyboard instead of the group's summary: a service's name, say.
   */
  openSiteGroup: (group: SiteGroup, field?: string) => void;
  /**
   * Opens the site's spam-check set-up (`SiteCommands.spamCheck`); absent when the host has none or the site is read-only,
   * and the Φόρμες tab then keeps the full menu-path sentence (UXF2-B4-D).
   */
  spamCheck?: (options: SpamCheckOptions) => void;
  /** The Owner's component library on a writable site (D9 a); null on a read-only one. */
  library: EditorLibrary | null;
  /**
   * D2: shows service `slug`'s own page (`/services/<slug>`) in the preview, with the draft's data — the service
   * chosen in «Ρυθμίσεις ιστότοπου → Ιατρείο». Choosing a page or a section shows the active page again.
   */
  showService: (slug: string) => void;
  /**
   * The services' identifiers (addresses) whose pages may be live (`createServiceSlugSets`): the loaded document's
   * plus those of every version looked at or restored, so a name never moves them. Only grows. One set for the
   * editor's lifetime, whichever services list is mounted (the settings sheet and a data form mount again and again).
   */
  followedServiceSlugs: ReadonlySet<string>;
  /**
   * The identifiers losing one is warned about: the loaded document's only, never those of a version only looked at,
   * which «Αναίρεση» takes away again.
   */
  warnedServiceSlugs: ReadonlySet<string>;
}

/** What a library request that saved the site may do next on the document it wrote: one more, undoable change. */
type AfterLibrarySave<T> = (doc: Content, value: T) => { doc: Content; text: string } | null;

/**
 * The library's requests, run the one way that keeps the tab and the disk the same (plan 42 phase 4): this tab's
 * work is saved first (a failed save stops it), the request names the saved revision, and the document the route
 * wrote is then loaded as the working one (no «Αναίρεση» back past it). `after` may place what it added.
 */
export interface EditorLibrary {
  commands: LibraryCommands;
  run<T>(request: (ifMatch: SiteRevision) => Promise<LibraryAnswer<T>>, after?: AfterLibrarySave<T>): Promise<LibraryAnswer<T>>;
}

/** A page's menu entry (`pages[].nav`, when it has one). */
export type PageNav = NonNullable<Content["pages"][number]["nav"]>;

/** A page the owner can pick in a dropdown: its address (`slug`) and the name the editor gives it. */
export interface PageChoice {
  slug: string;
  label: string;
}

/** The site's pages, for the fields that name one (`PageSlugField`); the Ιστότοπος tab provides them. */
export const PageChoicesContext = createContext<readonly PageChoice[]>([]);

/**
 * The pages a button can lead to (`pageLinkOptions`: the enabled pages, by their address and their editor name), for
 * the section fields that hold a link (`PageLinkField`, plan 40: the intro video's «Διεύθυνση κουμπιού»). The frame
 * provides it for every tab, from the document's pages.
 */
export const PageLinkOptionsContext = createContext<readonly PageLinkOption[]>([]);

export const EditorContext = createContext<EditorContextValue | null>(null);

export function useEditor(): EditorContextValue {
  const value = useContext(EditorContext);
  if (!value) throw new Error("useEditor must be used inside the editor shell");
  return value;
}
