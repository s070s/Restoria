import { cloneElement, isValidElement, type CSSProperties, type ReactNode } from "react";
import type { ConsentLabels } from "@/components/shared/consent-frames";
import { elementMotion } from "@/lib/animation/resolve";
import type { Animation } from "@/lib/animation/schema";
import { isHiddenEverywhere, usesSpaceAround } from "@/lib/parts/part-classes";
import type { PartsData } from "@/lib/parts/parts-data";
import type { RecipeValue } from "@/lib/parts/recipes";
import type { Part } from "@/lib/parts/schema";
import { SPACE_AROUND_CSS } from "@/lib/parts/style-classes";
import type { FormErrorTexts } from "@/lib/submit";
import type { ListLabels, PartDrawers, RenderContext } from "./context";

/*
 * The part renderer's core (plan 42 phase 2, split in plan 43): one part drawn by its kind's function, looked up in
 * the drawing's `drawers`. This file imports no kind, so a drawing loads only the kinds it hands in: a section all of
 * them (`render-part.tsx`), the footer its few (`frame-drawing.tsx`), and no page gets client code it never shows.
 */

/** The builder's mark adds no box of its own: the page lays out exactly as without it. */
const PART_MARK_STYLE = { display: "contents" } as const;

/**
 * One part, drawn by its kind's function; a part hidden on every device, or of a kind the drawing lacks, is left out.
 * In the editor preview (`data.origins`, plan 42 phase 4) every part but the root sits in a `display: contents` mark
 * naming the stored part it comes from, which the builder selects, outlines and moves; the site draws no mark.
 */
export function renderPart(part: Part, context: RenderContext, isRoot = false, titleBefore = false): ReactNode {
  const node = drawPart(part, context, isRoot, titleBefore);
  const origins = context.data.origins;
  if (!origins || isRoot || node === null) return node;
  return (
    <div key={part.id} data-part={origins.get(part.id) ?? part.id} style={PART_MARK_STYLE}>
      {node}
    </div>
  );
}

/**
 * The kinds whose own `style.animation` is written here, onto the element they draw (RS-ANIM-02, 5.2). A box, an image, a button
 * and an icon draw theirs themselves (old presets, the site's kinds and hosts need their drawing point). A video or map whose
 * element is a facade component, not a plain element, takes none.
 */
const OWN_MOTION_KINDS: readonly Part["kind"][] = ["text", "rich", "list", "video", "map", "form", "divider"];

/** The drawn element with the part's own animation written onto it, or the node as it is (nothing stored, or not a plain element). */
function withOwnMotion(node: ReactNode, part: Part, context: RenderContext): ReactNode {
  const own = (part.style as { animation?: Animation } | undefined)?.animation;
  if (own === undefined || !isValidElement<{ style?: CSSProperties }>(node) || typeof node.type !== "string") return node;
  const output = elementMotion({ own, site: context.data });
  if (!output) return node;
  const style = Object.keys(output.style).length === 0 ? {} : { style: { ...node.props.style, ...(output.style as CSSProperties) } };
  return cloneElement(node, { ...output.attributes, ...style });
}

/** One part, drawn by its kind's function as the drawing knows it. */
function drawPart(part: Part, context: RenderContext, isRoot: boolean, titleBefore: boolean): ReactNode {
  if (isHiddenEverywhere(part)) return null;
  const drawer = context.drawers[part.kind];
  if (!drawer) return null;
  const drawn = drawer(part, context, isRoot, titleBefore);
  return OWN_MOTION_KINDS.includes(part.kind) ? withOwnMotion(drawn, part, context) : drawn;
}

/** The wording a drawing reads once: the consent facades', the list displays' and a contact form's refusal texts. */
interface DrawingWords {
  consent: ConsentLabels;
  lists: ListLabels;
  formErrors: FormErrorTexts;
}

/** A preset draws no list display, and most no video or map, so it reads none of their wording by itself. */
export const NO_WORDS: DrawingWords = {
  consent: { mapLabel: "", mapDescription: "", mapButton: "", mapOpen: "", newTab: "", videoLabel: "", videoDescription: "", videoButton: "", videoFileLabel: "", captionsLabel: "" },
  lists: {
    carousel: { region: "", previous: "", next: "", pause: "", play: "" },
    goTo: () => "",
    viewer: { label: "", close: "", previous: "", next: "" },
    open: () => "",
    photoOf: () => "",
  },
  formErrors: {
    unsupportedFile: "",
    turnstileFailed: "",
    rateLimited: "",
    validationFailed: "",
    turnstileSlow: "",
    sending: "",
    requiredMarker: "",
    contactPhone: "",
    contactEmail: "",
    purposeNotice: "",
    summaryTitle: "",
    fixName: "",
    fixEmail: "",
    fixEmailFormat: "",
    fixPhone: "",
    fixMessage: "",
    fixChoice: "",
    fixDate: "",
    fixFile: "",
    fixConsent: "",
    fixField: "",
  },
};

/** What a tree is drawn with: its site data, its recipes, its wording, its free grid's id prefix, its kinds. */
interface DrawingSetup {
  data: PartsData;
  recipes: Readonly<Record<string, RecipeValue>>;
  words: DrawingWords;
  scope: string;
  drawers: PartDrawers;
}

/**
 * The rules of «Απόσταση πάνω / κάτω» (plan 62 Phase 5), only on a page where some part sets one: React hoists the
 * sheet into the head once, whatever the number of sections that ask for it, and a page that sets none gets nothing.
 */
const SPACE_AROUND_SHEET = (
  <style href="restoria-parts-space-around" precedence="default">
    {SPACE_AROUND_CSS}
  </style>
);

/** One tree drawn from its root, with the state of a fresh drawing. */
export function drawTree(tree: Part, as: "h1" | "h2", setup: DrawingSetup): ReactNode {
  const context: RenderContext = {
    data: setup.data,
    consent: setup.words.consent,
    lists: setup.words.lists,
    formErrors: setup.words.formErrors,
    level: as,
    page: { h1Drawn: false },
    onAccent: false,
    link: null,
    inRow: false,
    recipes: setup.recipes,
    scope: setup.scope,
    drawers: setup.drawers,
  };
  const drawn = renderPart(tree, context, true);
  if (drawn === null || !usesSpaceAround(tree)) return drawn;
  return (
    <>
      {SPACE_AROUND_SHEET}
      {drawn}
    </>
  );
}
