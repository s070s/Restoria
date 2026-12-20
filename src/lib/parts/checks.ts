import { isRecord } from "@/lib/is-record";
import { bindProblem, type ListSource } from "./bindings";
import { PARTS_LIMITS } from "./limits";
import { overrideProblems, withOverridesApplied } from "./overrides";
import { isBind, PartsProps, type BoxPart, type ListPart, type Part, type UsePart } from "./schema";
import { PARTS_SECTION_TYPE, TITLED_LIST_DISPLAYS } from "./tokens";
import { drawnHeight, type ComponentTrees } from "./tree-edit";

/*
 * The checks a part's own schema cannot make (plan 42 phase 2, DESIGN-PHASES-2-5 §2.8): those that need the whole
 * tree (unique ids, binds against their list, the limits, the free grid's rules) and those that need the whole
 * document (a `use` part's component exists and never uses itself, a pop-up target exists). `src/lib/schema.ts`
 * reports what they return as zod issues.
 */

export type IssuePath = (string | number)[];

interface PartsIssue {
  path: IssuePath;
  message: string;
}

/** One part met by `forEachPart`: where it is, how deep, the source of its nearest list and its container. */
interface PartVisit {
  part: Part;
  path: IssuePath;
  /** The root is depth 1. */
  depth: number;
  /** The `source` of the nearest list around the part (not the part's own), or null outside every list. */
  source: ListSource | null;
  parent: Part | null;
}

/** Calls `visit` for every part of the tree, in document order (a container before its children). */
export function forEachPart(root: Part, visit: (entry: PartVisit) => void, rootPath: IssuePath = ["root"]): void {
  const walk = (part: Part, path: IssuePath, depth: number, source: ListSource | null, parent: Part | null) => {
    visit({ part, path, depth, source, parent });
    if (part.kind !== "box" && part.kind !== "list") return;
    const childSource = part.kind === "list" ? part.props.source : source;
    part.children?.forEach((child, index) => walk(child, [...path, "children", index], depth + 1, childSource, part));
  };
  walk(root, rootPath, 1, null, null);
}

/** Every `{ bind }` inside a part's props, with its path. */
function bindsIn(value: unknown, path: IssuePath, found: { field: string; path: IssuePath }[] = []) {
  if (Array.isArray(value)) {
    value.forEach((item, index) => bindsIn(item, [...path, index], found));
    return found;
  }
  if (!isRecord(value)) return found;
  if (typeof value.bind === "string" && Object.keys(value).length === 1) {
    found.push({ field: value.bind, path: [...path, "bind"] });
    return found;
  }
  for (const [key, inner] of Object.entries(value)) bindsIn(inner, [...path, key], found);
  return found;
}

/** The layout a box draws on the phone: the phone's own, else the tablet's, else its base (the cascade of D2). */
function phoneLayout(box: BoxPart) {
  return box.phone?.layout ?? box.tablet?.layout ?? box.props?.layout ?? "stack-v";
}

/** Why a box's per-device choices cannot be drawn, or null. */
function boxProblem(box: BoxPart): string | null {
  const base = box.props?.layout ?? "stack-v";
  const overridden = [box.tablet?.layout, box.phone?.layout].filter((value) => value !== undefined);
  // The free grid has its own place per device (`place`), so it never turns into another layout or back.
  if (overridden.length > 0 && (base === "free" || overridden.includes("free"))) {
    return "a free grid keeps its layout on every device: give its parts a place per device instead";
  }
  if (box.phone?.reverse && (phoneLayout(box) === "grid" || (box.children?.length ?? 0) !== 2)) {
    return "only a row or a column of two parts can reverse its order on the phone";
  }
  return null;
}

/**
 * Why a list's template cannot be drawn in its display, or null. A «Συλλογή» draws pictures, each the item's own;
 * «Ακορντεόν» and «Καρτέλες» show each item under its title, so the template is a box whose first part is a text
 * bound to the item (the question, the tab's name) and whose other parts are what opens under it.
 */
function displayProblem(list: ListPart): string | null {
  const display = list.props.display ?? "grid";
  const template = list.children?.[0];
  // A list without its one template is reported by the check that counts it.
  if (!template) return null;
  if (display === "gallery") {
    if (template.kind === "image" && isBind(template.props.src)) return null;
    return 'a gallery list draws one picture per item: its template is an image bound to the item ({ "bind": … })';
  }
  if (!TITLED_LIST_DISPLAYS.includes(display)) return null;
  const title = template.kind === "box" ? template.children?.[0] : undefined;
  if (title?.kind === "text" && isBind(title.props.text)) return null;
  const titleName = display === "tabs" ? "the tab's name" : "the question";
  return `a ${display} list's template is a box whose first part is a text bound to the item: ${titleName}`;
}

/** The issues of one part that depend on where it sits in the tree. */
function partProblems({ part, path, depth, source, parent }: PartVisit): PartsIssue[] {
  const issues: PartsIssue[] = [];
  if (depth > PARTS_LIMITS.maxDepth) {
    issues.push({ path, message: `a tree is at most ${PARTS_LIMITS.maxDepth} levels deep` });
  }
  const inFreeGrid = parent?.kind === "box" && parent.props?.layout === "free";
  if (part.place && !inFreeGrid) {
    issues.push({ path: [...path, "place"], message: "only a part inside a free grid box has a place" });
  }
  for (const bind of bindsIn(part.props, [...path, "props"])) {
    const problem = bindProblem(bind.field, source);
    if (problem) issues.push({ path: bind.path, message: problem });
  }
  if (part.kind === "box") {
    const problem = boxProblem(part);
    if (problem) issues.push({ path, message: problem });
  }
  if (part.kind === "list") {
    if (part.children?.length !== 1) {
      issues.push({ path: [...path, "children"], message: "a list holds exactly one part: the one drawn for every item" });
    }
    if (part.props.items !== undefined && part.props.source !== "own") {
      issues.push({ path: [...path, "props", "items"], message: 'only a list whose source is "own" stores items' });
    }
    const problem = displayProblem(part);
    if (problem) issues.push({ path: [...path, "children", 0], message: problem });
  }
  return issues;
}

/** The tree-wide issues of a parsed tree: the root kind, unique ids, binds, the free grid and the limits. */
export function partsTreeIssues(root: Part, rootPath: IssuePath = ["root"]): PartsIssue[] {
  const issues: PartsIssue[] = [];
  if (root.kind !== "box") issues.push({ path: [...rootPath, "kind"], message: "the root of a part tree is a box" });
  const seenIds = new Set<string>();
  let partCount = 0;
  let listCount = 0;
  forEachPart(
    root,
    (visit) => {
      partCount += 1;
      if (visit.part.kind === "list") listCount += 1;
      if (seenIds.has(visit.part.id)) {
        issues.push({ path: [...visit.path, "id"], message: `part id "${visit.part.id}" is used twice in this tree` });
      }
      seenIds.add(visit.part.id);
      issues.push(...partProblems(visit));
    },
    rootPath,
  );
  if (partCount > PARTS_LIMITS.maxPartsPerTree) {
    issues.push({ path: rootPath, message: `a tree holds at most ${PARTS_LIMITS.maxPartsPerTree} parts (this one ${partCount})` });
  }
  if (listCount > PARTS_LIMITS.maxListsPerTree) {
    issues.push({ path: rootPath, message: `a tree holds at most ${PARTS_LIMITS.maxListsPerTree} lists (this one ${listCount})` });
  }
  return issues;
}

/** Every issue of a «Σύνθεση» section's props, paths relative to the props: the schema's, then the tree's. */
export function partsPropsIssues(props: unknown): PartsIssue[] {
  const parsed = PartsProps.safeParse(props);
  if (!parsed.success) {
    return parsed.error.issues.map((issue) => ({ path: issue.path.map((key) => (typeof key === "symbol" ? String(key) : key)), message: issue.message }));
  }
  if (!parsed.data.root) return [];
  return partsTreeIssues(parsed.data.root);
}

/** A parsed tree, or null for props with none (or a tree whose issues `partsPropsIssues` reports). */
export function parsedPartTree(props: unknown): Part | null {
  const parsed = PartsProps.safeParse(props);
  return parsed.success ? (parsed.data.root ?? null) : null;
}

/** The shared blocks a tree's `use` parts name, as stored (`content.blocks`). */
export type StoredBlocks = Readonly<Record<string, { type: string; props: unknown }>>;

/** The tree of the «Σύνθεση» block `blockId` (a component), or null for a block of another type or none. */
function blockPartTree(blocks: StoredBlocks, blockId: string): Part | null {
  const block = Object.hasOwn(blocks, blockId) ? blocks[blockId] : undefined;
  return block?.type === PARTS_SECTION_TYPE ? parsedPartTree(block.props) : null;
}

/** What the document checks read: the shared blocks and each page's sections, as `ContentSchema` parses them. */
export interface PartsDocument {
  blocks: Readonly<Record<string, { type: string; props: Record<string, unknown> }>>;
  pages: readonly {
    sections: readonly ({ type: string; props: Record<string, unknown> } | { $ref: string; mode: string; props: Record<string, unknown> | null })[];
  }[];
}

/** One tree of the document and where its props sit. */
interface DocumentTree {
  root: Part;
  path: IssuePath;
  /** The block it belongs to, for the cycle check; null for a tree placed on a page. */
  blockId: string | null;
}

/**
 * The trees of the document: every `parts` block, every inline `parts` section, and the own props of a copied
 * `$ref` to a `parts` block (a copy's props are checked here, since the section alone cannot know its type).
 */
function documentTrees(doc: PartsDocument, issues: PartsIssue[]): DocumentTree[] {
  const trees: DocumentTree[] = [];
  for (const [blockId, block] of Object.entries(doc.blocks)) {
    if (block.type !== PARTS_SECTION_TYPE) continue;
    const root = parsedPartTree(block.props);
    if (root) trees.push({ root, path: ["blocks", blockId, "props", "root"], blockId });
  }
  doc.pages.forEach((page, pageIndex) => {
    page.sections.forEach((section, sectionIndex) => {
      const propsPath = ["pages", pageIndex, "sections", sectionIndex, "props"];
      const isCopy = "$ref" in section && section.props !== null && doc.blocks[section.$ref]?.type === PARTS_SECTION_TYPE;
      if (isCopy) {
        for (const issue of partsPropsIssues(section.props)) issues.push({ path: [...propsPath, ...issue.path], message: issue.message });
      }
      if (!isCopy && !("type" in section && section.type === PARTS_SECTION_TYPE)) return;
      const root = parsedPartTree(section.props);
      if (root) trees.push({ root, path: [...propsPath, "root"], blockId: null });
    });
  });
  return trees;
}

/** The block a button or a clickable box opens as a pop-up, or null. */
function partPopupTarget(part: Part): string | null {
  const target = part.kind === "button" ? part.props.target : part.kind === "box" ? part.props?.link : undefined;
  return target && "type" in target && target.type === "popup" ? target.block : null;
}

/**
 * The pop-up blocks a tree opens, in document order, also inside the components it places (plan 53 CODE-006): a
 * `use` part's component as the instance draws it (its changes made). `walked` holds the components already entered,
 * so a component that places itself stops there.
 */
function treePopupTargets(root: Part, blocks: StoredBlocks, walked: ReadonlySet<string>): string[] {
  const targets: string[] = [];
  forEachPart(root, ({ part }) => {
    const popup = partPopupTarget(part);
    if (popup !== null) targets.push(popup);
    if (part.kind !== "use" || walked.has(part.props.component)) return;
    const component = blockPartTree(blocks, part.props.component);
    if (!component) return;
    const drawn = withOverridesApplied(component, part.props.overrides ?? {});
    targets.push(...treePopupTargets(drawn, blocks, new Set([...walked, part.props.component])));
  });
  return targets;
}

/** The pop-up blocks a «Σύνθεση» section's (or block's) tree opens, in document order, with those of the components
 * it places from `blocks`. */
export function partsPopupTargets(props: unknown, blocks: StoredBlocks = {}): string[] {
  const root = parsedPartTree(props);
  return root ? treePopupTargets(root, blocks, new Set()) : [];
}

/**
 * An instance may change only the texts, images and links its component's parts take (D12 a). An override whose
 * part is gone is no issue here: the component may have just lost that part, and the library update lists and
 * drops such overrides (`components.ts`).
 */
function overrideFieldIssues(use: UsePart, path: IssuePath, doc: PartsDocument): PartsIssue[] {
  const component = doc.blocks[use.props.component];
  const root = component?.type === PARTS_SECTION_TYPE ? parsedPartTree(component.props) : null;
  if (!root || !use.props.overrides) return [];
  return overrideProblems(use.props.overrides, root)
    .filter((problem) => problem.reason === "field")
    .map((problem) => ({
      path: [...path, "props", "overrides", problem.partId, problem.field ?? ""],
      message: `part "${problem.partId}" cannot take an instance's ${problem.field} (texts, images and links only, by kind)`,
    }));
}

/** The `use` targets and pop-up targets of one tree that name no block, and the components each tree uses. */
function targetIssues(tree: DocumentTree, doc: PartsDocument, issues: PartsIssue[]): string[] {
  const used: string[] = [];
  forEachPart(
    tree.root,
    ({ part, path }) => {
      if (part.kind === "use") {
        used.push(part.props.component);
        if (doc.blocks[part.props.component]?.type !== PARTS_SECTION_TYPE) {
          issues.push({ path: [...path, "props", "component"], message: `"${part.props.component}" is no saved component (a parts block)` });
        }
        issues.push(...overrideFieldIssues(part, path, doc));
      }
      const popup = partPopupTarget(part);
      if (popup !== null && !(popup in doc.blocks)) {
        issues.push({ path: [...path, "props"], message: `pop-up "${popup}" is no block of this site` });
      }
    },
    tree.path,
  );
  return used;
}

/**
 * The `use` parts that take their tree past `maxDepth` levels with their component's own levels (sale audit D9: the
 * editor refuses such a placement with «Δεν χωρά άλλο επίπεδο»).
 */
function componentDepthIssues(tree: DocumentTree, components: ComponentTrees): PartsIssue[] {
  const issues: PartsIssue[] = [];
  forEachPart(
    tree.root,
    ({ part, path, depth }) => {
      if (part.kind !== "use") return;
      // The component's root takes the `use` part's own level.
      if (depth - 1 + drawnHeight(part, components) <= PARTS_LIMITS.maxDepth) return;
      issues.push({ path, message: `a tree is at most ${PARTS_LIMITS.maxDepth} levels deep, also with the levels of component "${part.props.component}"` });
    },
    tree.path,
  );
  return issues;
}

/** The first chain of components that leads back to `start` (`a → b → a`), or null. */
function cycleFrom(start: string, uses: ReadonlyMap<string, readonly string[]>): string[] | null {
  const visited = new Set<string>();
  const search = (id: string, chain: string[]): string[] | null => {
    for (const next of uses.get(id) ?? []) {
      if (next === start) return [...chain, next];
      if (visited.has(next)) continue;
      visited.add(next);
      const found = search(next, [...chain, next]);
      if (found) return found;
    }
    return null;
  };
  return search(start, [start]);
}

/**
 * The document-wide checks of the part trees: at most `maxSavedComponents` components, every `use` names one, no
 * component uses itself (directly or through others), no component takes a tree past the depth limit where it is
 * placed, and every pop-up target exists.
 */
export function partsDocumentIssues(doc: PartsDocument): PartsIssue[] {
  const issues: PartsIssue[] = [];
  const componentCount = Object.values(doc.blocks).filter((block) => block.type === PARTS_SECTION_TYPE).length;
  if (componentCount > PARTS_LIMITS.maxSavedComponents) {
    issues.push({ path: ["blocks"], message: `a site keeps at most ${PARTS_LIMITS.maxSavedComponents} saved components (this one ${componentCount})` });
  }
  const uses = new Map<string, string[]>();
  const trees = documentTrees(doc, issues);
  const components: ComponentTrees = Object.fromEntries(trees.filter((tree) => tree.blockId !== null).map((tree) => [tree.blockId, tree.root]));
  for (const tree of trees) {
    issues.push(...componentDepthIssues(tree, components));
    const used = targetIssues(tree, doc, issues);
    if (tree.blockId !== null) uses.set(tree.blockId, used);
  }
  for (const blockId of uses.keys()) {
    const cycle = cycleFrom(blockId, uses);
    if (cycle) issues.push({ path: ["blocks", blockId], message: `component "${blockId}" uses itself: ${cycle.join(" → ")}` });
  }
  return issues;
}
