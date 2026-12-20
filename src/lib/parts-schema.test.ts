import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { resolveSections } from "@/lib/content-resolve";
import { partsDocumentIssues, partsPropsIssues, type PartsDocument } from "@/lib/parts/checks";
import { unfinishedPart } from "@/lib/parts/editor-checks";
import type { Part } from "@/lib/parts/schema";
import { PARTS_LIMITS } from "@/lib/parts/limits";
import { ContentSchema } from "@/lib/schema";

/*
 * The «Σύνθεση» part tree's schema and checks (plan 42 phase 2, DESIGN-PHASES-2-5 §2.7–§2.8): what a stored tree
 * may hold, what the tree and document checks refuse, and that `ContentSchema` reports both at the right path.
 */

const EXAMPLE = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));

const text = (el: string, en = el) => ({ el, en });

/** The services example of DESIGN §2.7. */
function servicesTree() {
  return {
    partsVersion: 1,
    root: {
      id: "b1",
      kind: "box",
      props: { layout: "grid", columns: 3 },
      style: { gap: "m", padding: "l", width: "wide", background: "surface" },
      phone: { columns: 1, gap: "s" },
      children: [
        { id: "t1", kind: "text", props: { role: "title", text: text("Υπηρεσίες", "Services") } },
        {
          id: "l1",
          kind: "list",
          props: { source: "services", limit: 6 },
          children: [
            {
              id: "c1",
              kind: "box",
              props: { layout: "stack-v", link: { bind: "href" } },
              style: { padding: "m", radius: "m", border: "line", hover: "lift" },
              children: [
                { id: "i1", kind: "image", props: { src: { bind: "photo" }, aspect: "4:3" } },
                { id: "t2", kind: "text", props: { role: "subtitle", text: { bind: "name" } } },
                { id: "r1", kind: "rich", props: { text: { bind: "description" } } },
              ],
            },
          ],
        },
      ],
    },
  };
}

/** A tree whose root box holds `children`. */
function treeWith(...children: unknown[]) {
  return { partsVersion: 1, root: { id: "root", kind: "box", children } };
}

function messages(props: unknown): string[] {
  return partsPropsIssues(props).map((issue) => `${issue.path.join(".")}: ${issue.message}`);
}

test("parts schema: the design's services tree and an empty section are valid", () => {
  assert.deepEqual(messages(servicesTree()), []);
  assert.deepEqual(messages({}), []);
});

test("parts schema: every part kind with its content parses", () => {
  const tree = treeWith(
    { id: "a", kind: "text", props: { text: text("Γεια"), role: "kicker" }, style: { align: "center", textColor: "muted", textSize: "l" } },
    { id: "b", kind: "rich", props: { text: text("**Έντονο**") } },
    { id: "c", kind: "image", props: { src: "content/media/photo.jpg", alt: text("Το ιατρείο", "The practice"), aspect: "16:9", fit: "cover" } },
    { id: "d", kind: "image", props: { src: "content/media/line.svg", decorative: true } },
    { id: "e", kind: "button", props: { label: text("Ραντεβού", "Book"), target: { type: "action", action: "book" }, look: "primary", icon: "lucide:calendar-days" } },
    { id: "f", kind: "button", props: { label: text("Κλήση", "Call"), target: { type: "link", href: "tel:+302101234567" }, look: "outline" } },
    { id: "g", kind: "icon", props: { icon: "lucide:phone" }, style: { textColor: "accent" } },
    { id: "h", kind: "list", props: { source: "own", items: [{ title: text("Ένα", "One"), text: text("Α") }] }, children: [{ id: "h1", kind: "text", props: { text: { bind: "title" } } }] },
    { id: "i", kind: "video", props: { url: "https://www.youtube.com/embed/abcdefghijk" } },
    { id: "j", kind: "video", props: { url: "content/media/intro.mp4", captions: "content/media/intro-el.vtt" } },
    { id: "k", kind: "map" },
    { id: "l", kind: "form", props: { formId: "contact" } },
    { id: "m", kind: "divider" },
    { id: "n", kind: "spacer", props: { height: "m" }, phone: { height: "xs" } },
    { id: "o", kind: "text", props: { text: { bind: "site.phone" } } },
  );
  assert.deepEqual(messages(tree), []);
});

test("parts schema: a typo or an unknown token is refused; an unsafe link or a foreign file of an instance too", () => {
  assert.match(messages(treeWith({ id: "a", kind: "text", props: { text: text("x") }, style: { colour: "muted" } })).join(), /colour/);
  assert.notDeepEqual(messages(treeWith({ id: "a", kind: "text", props: { text: text("x") }, style: { textColor: "red" } })), []);
  assert.notDeepEqual(messages({ partsVersion: 1, root: { id: "root", kind: "box", style: { padding: "12px" } } }), []);
  const unsafeOverride = treeWith({ id: "u", kind: "use", props: { component: "c", overrides: { b: { target: { type: "link", href: "javascript:alert(1)" } } } } });
  assert.match(messages(unsafeOverride).join(), /a link is/);
  assert.match(messages(treeWith({ id: "a", kind: "list", props: { source: "own", items: [{ image: "https://other.site/x.jpg" }] }, children: [{ id: "d", kind: "divider" }] })).join(), /media path/);
  assert.notDeepEqual(messages(treeWith({ id: "a", kind: "icon", props: { icon: "lucide:skull" } })), [], "only the short icon list");
  assert.match(messages(treeWith({ id: "a", kind: "spacer", props: { height: "m" }, tablet: { textSize: "l" } })).join(), /textSize/);
});

test("parts schema: content stays the same on every device, and the size changes on the phone only", () => {
  assert.notDeepEqual(messages(treeWith({ id: "a", kind: "text", props: { text: text("x") }, phone: { text: text("y") } })), []);
  assert.deepEqual(messages({ partsVersion: 1, root: { id: "root", kind: "box", style: { size: "large" }, phone: { size: "small" } } }), []);
  assert.notDeepEqual(messages({ partsVersion: 1, root: { id: "root", kind: "box", tablet: { size: "small" } } }), []);
});

test("parts schema: an unfinished part is saved, so one part never stops the save (D1); the editor checks mark it", () => {
  const unfinished = [
    { id: "a", kind: "image", props: { src: "content/media/a.jpg" } },
    { id: "a", kind: "image", props: { src: "content/media/a.jpg", alt: text("Ιατρείο", "") } },
    { id: "a", kind: "image", props: { src: "https://other.site/x.jpg", decorative: true } },
    { id: "a", kind: "button", props: { label: text(""), target: { type: "action", action: "call" } } },
    { id: "a", kind: "button", props: { label: text("x"), target: { type: "link", href: "javascript:alert(1)" } } },
    { id: "a", kind: "video", props: { url: "https://other.site/x.mp4" } },
    { id: "a", kind: "map", props: { embedUrl: "https://evil.example/" } },
    { id: "a", kind: "form", props: { formId: "not an id" } },
  ];
  for (const part of unfinished) {
    const tree = treeWith(part);
    assert.deepEqual(messages(tree), [], JSON.stringify(part));
    assert.notEqual(unfinishedPart(tree.root as Part, {}), null, JSON.stringify(part));
  }
});

test("an unfinished «Σύνθεση» is saved but resolves with no tree, so the site draws nothing of it (D1)", () => {
  const doc = ContentSchema.parse(EXAMPLE);
  const finished = { type: "parts", props: treeWith({ id: "a", kind: "text", props: { text: text("Γεια") } }) };
  const unfinished = { type: "parts", props: treeWith({ id: "a", kind: "image", props: { src: "content/media/a.jpg", alt: text("Ιατρείο", "") } }) };
  const [kept, left] = resolveSections(doc, [finished, unfinished] as never, "el");
  assert.ok(kept.props.root, "a finished tree is drawn");
  assert.equal(left.props.root, undefined, "an unfinished one draws nothing");
  const greekOnly = { ...doc, identity: { ...doc.identity, englishEnabled: false } };
  assert.ok(resolveSections(greekOnly, [unfinished] as never, "el")[0].props.root, "a Greek-only site needs no English text");
});

test("parts checks: a component counts its own levels where it is placed (D9)", () => {
  // A component 7 levels deep, placed at level 3: 2 + 7 = 9 levels drawn.
  let deep: Record<string, unknown> = { id: "d7", kind: "divider" };
  for (let level = 6; level >= 1; level -= 1) deep = { id: `b${level}`, kind: "box", children: [deep] };
  const placedAt = (levels: number) => {
    let part: Record<string, unknown> = { id: "u", kind: "use", props: { component: "deep" } };
    for (let level = levels; level >= 1; level -= 1) part = { id: `p${level}`, kind: "box", children: [part] };
    return part;
  };
  const doc = (levels: number): PartsDocument => ({
    blocks: { deep: { type: "parts", props: { partsVersion: 1, root: deep } } },
    pages: [{ sections: [{ type: "parts", props: { partsVersion: 1, root: placedAt(levels) } }] }],
  });
  assert.deepEqual(partsDocumentIssues(doc(1)).map((issue) => issue.message), []);
  assert.match(partsDocumentIssues(doc(2)).map((issue) => issue.message).join(), /levels deep, also with the levels of component "deep"/);
});

test("parts schema: a stored tree says its version", () => {
  assert.match(messages({ root: { id: "root", kind: "box" } }).join(), /partsVersion/);
});

test("parts checks: ids are unique and the root is a box", () => {
  const twice = treeWith({ id: "a", kind: "divider" }, { id: "a", kind: "divider" });
  assert.match(messages(twice).join(), /root\.children\.1\.id: part id "a" is used twice/);
  assert.match(messages({ partsVersion: 1, root: { id: "x", kind: "divider" } }).join(), /root of a part tree is a box/);
});

test("parts checks: a bind names a field of its list's source, or a site field anywhere", () => {
  const outside = treeWith({ id: "a", kind: "text", props: { text: { bind: "name" } } });
  assert.match(messages(outside).join(), /in no list/);
  const wrongField = treeWith({ id: "l", kind: "list", props: { source: "reviews" }, children: [{ id: "t", kind: "text", props: { text: { bind: "name" } } }] });
  assert.match(messages(wrongField).join(), /"name" is no field of the list source "reviews"/);
  assert.match(messages(treeWith({ id: "a", kind: "text", props: { text: { bind: "site.colour" } } })).join(), /no site field/);
});

test("parts checks: a list holds one template, and only an own list stores items", () => {
  const two = treeWith({ id: "l", kind: "list", props: { source: "own" }, children: [{ id: "a", kind: "divider" }, { id: "b", kind: "divider" }] });
  assert.match(messages(two).join(), /exactly one part/);
  const items = treeWith({ id: "l", kind: "list", props: { source: "services", items: [] }, children: [{ id: "a", kind: "divider" }] });
  assert.match(messages(items).join(), /only a list whose source is "own"/);
});

test("parts checks: the free grid", () => {
  const placed = { partsVersion: 1, root: { id: "root", kind: "box", props: { layout: "free" }, children: [{ id: "a", kind: "divider", place: { desktop: { x: 0, y: 0, w: 6, h: 2 } } }] } };
  assert.deepEqual(messages(placed), []);
  assert.match(messages(treeWith({ id: "a", kind: "divider", place: { desktop: { x: 0, y: 0, w: 6, h: 2 } } })).join(), /only a part inside a free grid/);
  assert.match(messages({ partsVersion: 1, root: { id: "root", kind: "box", props: { layout: "free" }, phone: { layout: "stack-v" } } }).join(), /keeps its layout/);
  assert.notDeepEqual(messages({ partsVersion: 1, root: { id: "root", kind: "box", props: { layout: "free" }, children: [{ id: "a", kind: "divider", place: { desktop: { x: 12, y: 0, w: 1, h: 1 } } }] } }), []);
});

test("parts checks: only a row or column of two reverses on the phone", () => {
  const pair = { partsVersion: 1, root: { id: "root", kind: "box", props: { layout: "stack-h" }, phone: { layout: "stack-v", reverse: true }, children: [{ id: "a", kind: "divider" }, { id: "b", kind: "divider" }] } };
  assert.deepEqual(messages(pair), []);
  const three = { ...pair, root: { ...pair.root, children: [...pair.root.children, { id: "c", kind: "divider" }] } };
  assert.match(messages(three).join(), /reverse/);
});

test("parts checks: the limits (depth, parts, lists)", () => {
  let deep: Record<string, unknown> = { id: "leaf", kind: "divider" };
  for (let level = PARTS_LIMITS.maxDepth; level >= 1; level -= 1) deep = { id: `b${level}`, kind: "box", children: [deep] };
  assert.match(messages({ partsVersion: 1, root: deep }).join(), /levels deep/);
  const many = Array.from({ length: PARTS_LIMITS.maxPartsPerTree }, (_, index) => ({ id: `d${index}`, kind: "divider" }));
  assert.match(messages(treeWith(...many)).join(), /at most 120 parts/);
  const lists = Array.from({ length: PARTS_LIMITS.maxListsPerTree + 1 }, (_, index) => ({ id: `l${index}`, kind: "list", props: { source: "own" }, children: [{ id: `t${index}`, kind: "divider" }] }));
  assert.match(messages(treeWith(...lists)).join(), /at most 6 lists/);
  assert.notDeepEqual(messages(treeWith({ id: "a", kind: "text", props: { text: text("x".repeat(PARTS_LIMITS.maxTextLength + 1)) } })), []);
});

/** A document with the given blocks and one page of sections. */
function documentWith(blocks: PartsDocument["blocks"], sections: PartsDocument["pages"][number]["sections"]): PartsDocument {
  return { blocks, pages: [{ sections }] };
}

const useOf = (component: string) => treeWith({ id: "u", kind: "use", props: { component } });

test("parts document: a use names a saved component, and no component uses itself", () => {
  const missing = partsDocumentIssues(documentWith({}, [{ type: "parts", props: useOf("card") }]));
  assert.match(missing.map((issue) => issue.message).join(), /"card" is no saved component/);
  assert.deepEqual(missing[0].path, ["pages", 0, "sections", 0, "props", "root", "children", 0, "props", "component"]);
  const ok = partsDocumentIssues(documentWith({ card: { type: "parts", props: treeWith({ id: "t", kind: "divider" }) } }, [{ type: "parts", props: useOf("card") }]));
  assert.deepEqual(ok, []);
  const cycle = partsDocumentIssues(documentWith({ a: { type: "parts", props: useOf("b") }, b: { type: "parts", props: useOf("a") } }, []));
  assert.match(cycle.map((issue) => issue.message).join(), /component "a" uses itself: a → b → a/);
  const self = partsDocumentIssues(documentWith({ a: { type: "parts", props: useOf("a") } }, []));
  assert.match(self.map((issue) => issue.message).join(), /a → a/);
});

test("parts document: a pop-up target is a block, a copied $ref's own props are checked, and components are limited", () => {
  const popup = treeWith({ id: "p", kind: "button", props: { label: text("Άνοιγμα", "Open"), target: { type: "popup", block: "nowhere" } } });
  assert.match(partsDocumentIssues(documentWith({}, [{ type: "parts", props: popup }])).map((issue) => issue.message).join(), /pop-up "nowhere"/);
  const copy = partsDocumentIssues(
    documentWith({ card: { type: "parts", props: treeWith() } }, [{ $ref: "card", mode: "copy", props: { partsVersion: 1, root: { id: "r", kind: "box", style: { gap: "huge" } } } }]),
  );
  assert.equal(copy[0].path.slice(0, 6).join("."), "pages.0.sections.0.props.root");
  const blocks = Object.fromEntries(Array.from({ length: PARTS_LIMITS.maxSavedComponents + 1 }, (_, index) => [`c${index}`, { type: "parts", props: {} }]));
  assert.match(partsDocumentIssues(documentWith(blocks, [])).map((issue) => issue.message).join(), /at most 40 saved components/);
});

test("ContentSchema: a valid «Σύνθεση» parses unchanged, a broken one is reported at its path", () => {
  const page = { ...EXAMPLE.pages[0], slug: "compose", sections: [{ type: "parts", props: servicesTree() }] };
  const parsed = ContentSchema.safeParse({ ...EXAMPLE, pages: [...EXAMPLE.pages, page] });
  assert.ok(parsed.success, parsed.success ? "" : JSON.stringify(parsed.error.issues.slice(0, 3)));
  const stored = parsed.data.pages.at(-1)?.sections[0];
  assert.deepEqual(stored && "type" in stored ? stored.props : null, servicesTree());

  const broken = { ...page, sections: [{ type: "parts", props: treeWith({ id: "a", kind: "text", props: { text: { bind: "name" } } }) }] };
  const failed = ContentSchema.safeParse({ ...EXAMPLE, pages: [...EXAMPLE.pages, broken] });
  assert.equal(failed.success, false);
  const issue = failed.error?.issues.find((candidate) => /in no list/.test(candidate.message));
  assert.deepEqual(issue?.path, ["pages", EXAMPLE.pages.length, "sections", 0, "props", "root", "children", 0, "props", "text", "bind"]);

  const missingUse = { ...page, sections: [{ type: "parts", props: useOf("card") }] };
  const unresolved = ContentSchema.safeParse({ ...EXAMPLE, pages: [...EXAMPLE.pages, missingUse] });
  assert.match(unresolved.error?.issues.map((candidate) => candidate.message).join() ?? "", /no saved component/);
  const badBlock = ContentSchema.safeParse({ ...EXAMPLE, blocks: { ...EXAMPLE.blocks, card: { type: "parts", props: { root: {} } } } });
  assert.deepEqual(badBlock.error?.issues[0]?.path.slice(0, 3), ["blocks", "card", "props"]);
});

test("ContentSchema: other section types keep their untyped props", () => {
  const page = { ...EXAMPLE.pages[0], slug: "other", sections: [{ type: "prose", props: { root: "anything", partsVersion: 7 } }] };
  assert.ok(ContentSchema.safeParse({ ...EXAMPLE, pages: [...EXAMPLE.pages, page] }).success);
});

test("an image part takes srcFrame framed, free or plain and refuses any other value", () => {
  const imageWith = (srcFrame: unknown) => treeWith({ id: "a", kind: "image", props: { src: "content/media/a.png", decorative: true, srcFrame } });
  assert.deepEqual(messages(imageWith("free")), []);
  assert.deepEqual(messages(imageWith("plain")), []);
  assert.deepEqual(messages(imageWith("framed")), []);
  assert.deepEqual(messages(imageWith(undefined)), [], "the key is optional, never defaulted");
  for (const refused of ["Free", "Plain", "", true, 1, null, {}]) {
    assert.notDeepEqual(messages(imageWith(refused)), [], `${JSON.stringify(refused)} is refused`);
  }
  // A bound picture (a list's «Εικόνα») carries its own frame too.
  const row = { id: "b", kind: "image", props: { src: { bind: "image" }, srcFrame: "free" } };
  assert.deepEqual(messages(treeWith({ id: "l", kind: "list", props: { source: "own", items: [{ image: "content/media/a.png" }] }, children: [row] })), []);
});
