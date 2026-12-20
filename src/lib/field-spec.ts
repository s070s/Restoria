/**
 * The declarative field-spec format (plan 34, DESIGN §3.4): one spec per section type says which props the
 * editor draws, in which group, with which widget, under which Greek label, and — for a type with visual
 * varieties — which variant keyword it offers. Types only: the helpers live in `field-spec-helpers.ts`, the
 * spec maps in `field-specs/`, the hook-free editors in `src/app/admin/spec-editor.tsx`.
 *
 * Label paths: a top-level field `f` of type `t` is `sections.t.f`; a sub-field `s` of a list or object is
 * `sections.t.f.s` (a position is never a segment); the variant is `sections.t.<variant.name>`.
 * `specLabelMap()` (`field-specs/index.ts`) turns specs into those labels for `editor-labels.el.ts`.
 *
 * Pure data: nothing here imports zod, the readers or the content document, so the editor can load specs
 * without the public renderer.
 */

export type FieldGroup = "content" | "style";

/**
 * A titled group of fields: inside «Εμφάνιση» `layout` is «Διάταξη» and `size` is «Μέγεθος»; inside «Περιεχόμενο» `side` is «Στήλη δίπλα» (the concerns section's side column).
 * `details` is no titled group but one closed fold «Λεπτομέρειες» for rarely changed fine controls (AUD-09-e-001). Editor-only: no site renders a field's subgroup.
 */
export type FieldSubgroup = "layout" | "size" | "side" | "details";

/** One box of a variant's schematic thumbnail, in a 0–100 coordinate space. */
export type SchematicBox = readonly [x: number, y: number, w: number, h: number, kind: "text" | "image" | "block" | "line"];

export interface FieldBase {
  /** Prop key (top level) or sub-key inside a list item / object. */
  name: string;
  /** Greek, sentence case — the single source of the label. REQUIRED, with a non-empty Greek `description`,
   *  for every field, sub-field and variant of FIELD_SPECS (the spec-walk test).
   *  OMITTED in SITE_FIELD_SPECS / PAGE_FIELD_SPECS: those paths keep their label in `editor-labels.el.ts`
   *  (`fieldMeta(path)`), which `lint:editor-labels` already enforces. */
  label?: string;
  description?: string;
  /** Top-level only; default `"content"`. */
  group?: FieldGroup;
  /**
   * Fields that belong together are drawn in one titled group: in «Εμφάνιση» «Διάταξη» (the variant chooser and the
   * layout's phone choice) or «Μέγεθος» (the size and its phone choice), UXF-34; in «Περιεχόμενο» «Στήλη δίπλα». Unset = drawn on its own.
   */
  subgroup?: FieldSubgroup;
  /** Shown only when the spec's variant is one of these, or (legacy) only when the key is stored. The third form shows the
   *  field only while the bag's `prop` (or `unset` when the bag stores no string there) is one of `values`; `unset` is what
   *  an absent prop means for that section (its own default). */
  showIf?: { variants: readonly string[] } | { stored: true } | { prop: string; values: readonly string[]; unset: string };
  /**
   * The verticals whose sites have a use for the field (another vertical's platform link, say); omitted = all.
   * On a document of another vertical the field is drawn only while the bag stores something for it
   * (`fieldsForVertical`, `field-spec-helpers.ts`), so a value set earlier or by hand can still be cleared.
   */
  verticals?: readonly SpecVertical[];
}

/** The document verticals (`content.vertical`), for `verticals` — spelled out here so this module stays import-free. */
export type SpecVertical = "doctor";

export interface ChoiceOption {
  value: string;
  label: string;
  /** As `FieldBase.verticals`: on a document of another vertical the option is offered only while it is ticked. */
  verticals?: readonly SpecVertical[];
}

/** The row tests a list spec can name (`rowCheck`): the intro video's file lists, the media lists' links. */
export type ListRowCheck = "video-file" | "video-poster" | "video-caption" | "youtube-link" | "row-link" | "social-link";

export type FieldSpec =
  /**
   * `{el, en}`; `inline: false` opts out of canvas editing. `advisoryMax`: a live character counter under the
   * field and a warning past that many characters (a search title or description); saving is never refused.
   * `titled`: the text is a search title the engine puts the site name after (`fullTitle`), so the counter counts both.
   * `rich` (with `multiline`): a long text the site draws with `RichText`, edited with the rich text field
   * (bold, italic, links, lists, a sub-heading; plan 42) — only where the site really renders it so.
   */
  | (FieldBase & { kind: "text"; localized: true; multiline?: boolean; rich?: boolean; inline?: boolean; advisoryMax?: number; titled?: boolean })
  | (FieldBase & {
      kind: "text";
      localized: false;
      input?: "text" | "url" | "tel" | "email" | "date";
      nullable?: boolean;
      /** The text is the slug of one of the site's pages: drawn as a dropdown of those pages (`PageSlugField`), empty = none. */
      pageSlug?: boolean;
      /**
       * The text is where a button leads (plan 40): drawn as a dropdown of the site's pages, «— καμία —» and
       * «Εξωτερικός σύνδεσμος», which shows a text field for an address typed by hand (`PageLinkField`). The stored
       * value is what it always was, a path (`/about`) or a full address.
       */
      pageLink?: boolean;
      /**
       * The text is the address of a YouTube video (RS-VIDEO-THUMB): the form adds «Εικόνα από το YouTube» under it, which
       * keeps the video's still in the media and writes its path into the sibling field `posterField` of the same row.
       */
      youtubeThumb?: { posterField: string };
    })
  /**
   * Cleared ⇒ the key is deleted. The form shows `default` for a bag that stores nothing, because that is
   * what the site uses then — unless `required`: the site uses nothing for a missing value (a video file
   * without its width is ignored; the player's width and height count only as a pair), so the input stays
   * empty, with `default` only as its placeholder.
   */
  | (FieldBase & { kind: "number"; min: number; max: number; step?: number; default: number; required?: boolean })
  | (FieldBase & { kind: "choice"; options: readonly ChoiceOption[]; default: string })
  /** `string[]` in options order. */
  | (FieldBase & { kind: "choice-list"; options: readonly ChoiceOption[] })
  | (FieldBase & { kind: "toggle"; default: boolean })
  /**
   * A `content/media` path, or `null`. `blur` (DRK1112, the doctor-hero photo): the picker also offers a blur strength,
   * and the field then stores three props together: the path of the blurred copy (this field), the photo it was made
   * from (`sourceField`) and the strength (`levelField`). Neither of those two has a field of its own.
   * `frame` (IMAGE-FRAME-DESIGN): the picker also offers «Ελεύθερη», stored next to this field as `<name>Frame`
   * ("free", or no key); `"icon"` words the choice for an icon instead of a photo.
   * `video` (RS-UI-HERO-VIDEO): the field also takes a short video, stored in the sibling `field` as a list of paths;
   * it has no field of its own.
   */
  | (FieldBase & { kind: "media"; blur?: { sourceField: string; levelField: string }; frame?: "photo" | "icon"; video?: { field: string } })
  | (FieldBase & {
      kind: "list";
      itemLabel: string;
      fields: readonly FieldSpec[];
      newItem: Record<string, unknown>;
      max?: number;
      /** The sub-field the multi-image picker fills, one new row per picked image. */
      bulkMedia?: string;
      /**
       * The sub-field that tells a screen-reader user what a row's image shows, and the warning a row with an
       * image but no such text gets in the editor (`missingAltRows`). Default: the `alt` sub-field and the photo
       * sentence; a logo list names its `name` field instead.
       */
      imageText?: { field: string; warning: string };
      /**
       * A test of one row, by name (`listRowProblem`, `list-row-checks.ts`): a row the site will not use says why
       * in a line under its title, e.g. a video file with an unusable path. A name, not a function: specs stay data.
       */
      rowCheck?: ListRowCheck;
      /**
       * A `choice` sub-field whose value may be used by one row only (the language of a caption file). A new row
       * starts on the first option no row has yet, and a row repeating an earlier one gets `warning`.
       */
      uniqueChoice?: { field: string; warning: string };
    })
  /** `string[]` or `Localized[]`. */
  | (FieldBase & { kind: "string-list"; localized: boolean; itemLabel: string })
  /** A nested bag (`cv.headings`, `hero.primaryCta`). */
  | (FieldBase & { kind: "object"; fields: readonly FieldSpec[] })
  /** contact-form's `forms[]` picker. */
  | (FieldBase & { kind: "form-id" })
  /** An `animation` object holding the `enter` group only (plus `stillOn` / `reducedMotion`): the doctor hero's `portraitAnimation` (RS-ANIM-08). Cleared ⇒ the key is deleted. */
  | (FieldBase & { kind: "animation" });

export interface VariantOption {
  value: string;
  label: string;
  schematic: readonly SchematicBox[];
  /** Only where a variant truly needs other content; none in DESIGN §5.2. */
  props?: Record<string, unknown>;
}

export interface VariantSpec {
  /** The prop, usually `"layout"`. */
  name: string;
  label: string;
  /** The short line, always shown (at most 120 characters, `field-specs-variant-hint.test.ts`). */
  description: string;
  /** The rest of the explanation, behind «Περισσότερα»; absent when the short line says it all. */
  more?: string;
  options: readonly VariantOption[];
  /** Must equal the renderer's `resolveKeyword` default. */
  default: string;
}

/** Where a section's data lives when it is not in its props (rendered by `DataSourceForm`). */
export type DataSource = "services" | "cv" | "credentials" | "insurance" | "expertise" | "rating" | "presence" | "contact";

export interface SectionSpec {
  type: string;
  variant?: VariantSpec;
  fields: readonly FieldSpec[];
  /** Props of a freshly inserted section (schema-valid, obvious placeholder copy). */
  defaults: Record<string, unknown>;
  /** e.g. services: «Οι υπηρεσίες είναι κοινές για όλο τον ιστότοπο.» */
  data?: { note: string; source: DataSource };
  /** Offered in the picker only when `integrations.calcom.username && eventType` are set. */
  pickerRequires?: "calcom";
}

/** Section type → its spec. */
export type SpecMap = Readonly<Record<string, SectionSpec>>;
