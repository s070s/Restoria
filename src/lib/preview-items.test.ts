import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { dataItemOf } from "@/app/admin/tab-pages";
import { CV_GROUPS } from "./cv-groups";
import { FIELD_SPECS } from "./field-specs";
import { FIELD_ITEM_ATTRIBUTE, isCarouselControl, pickedItemIndex, SLIDE_SELECTOR, type ItemNode } from "./preview-items";
import { parseContent, type DoctorContent } from "./schema";

/**
 * Which item a click in the preview names (plan 34, DESIGN §3.4/§3.5; review round 1 of wave C). The receiving
 * end — the data form's rows carry their index, `dataItemOf`, `dataItemTarget` — was built and tested with
 * stand-ins; the sending end knew only slides and `<li>`s, so a click on a service card (a `<div>` in a grid) or
 * an expertise chip (a `<span>`) named no item and the form's row never took the focus. These tests run the
 * sending rule over the markup the sections really draw — the golden HTML of the doctor example — and hand the
 * result to the receiving end, so the two are held together.
 */

const DOCTOR = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"))) as DoctorContent;
const golden = (page: string) => readFileSync(resolve(process.cwd(), `src/lib/test-fixtures/golden/doctor-${page}-el.html`), "utf8");

// ---- a small reader of the goldens' markup (what `renderToStaticMarkup` writes: double-quoted attributes) ----

interface Node extends ItemNode {
  tagName: string;
  attrs: Record<string, string>;
  parentElement: Node | null;
  children: Node[];
  /** The element's own text: its text children, joined. */
  text: string;
}

const VOID = new Set(["img", "br", "hr", "input", "source", "meta", "link", "area", "col", "embed", "track", "wbr"]);
const decode = (text: string) =>
  text.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&");

function element(tagName: string, attrs: Record<string, string>, parentElement: Node | null): Node {
  const node: Node = { tagName, attrs, parentElement, children: [], text: "", getAttribute: (name) => attrs[name] ?? null };
  parentElement?.children.push(node);
  return node;
}

function parse(html: string): Node {
  const root = element("#root", {}, null);
  let open = root;
  const token = /<!--[\s\S]*?-->|<\/([\w-]+)>|<([\w-]+)((?:\s+[^\s"<>/=]+(?:="[^"]*")?)*)\s*(\/?)>|([^<]+)/g;
  for (const match of html.matchAll(token)) {
    const [, closing, opening, attributes, selfClosing, text] = match;
    if (closing !== undefined) {
      assert.equal(open.tagName, closing, `the goldens are well formed (</${closing}>)`);
      open = open.parentElement ?? root;
    } else if (opening !== undefined) {
      const attrs = Object.fromEntries([...attributes.matchAll(/([^\s"<>/=]+)(?:="([^"]*)")?/g)].map((a) => [a[1], decode(a[2] ?? "")]));
      const node = element(opening, attrs, open);
      if (!VOID.has(opening) && selfClosing !== "/") open = node;
    } else if (text !== undefined) {
      open.text += decode(text);
    }
  }
  assert.equal(open, root, "every element of the golden is closed");
  return root;
}

const all = (root: Node, found: Node[] = []): Node[] => {
  for (const child of root.children) {
    found.push(child);
    all(child, found);
  }
  return found;
};

/** The element under `root` whose own text is `text`. */
function withText(root: Node, text: string): Node {
  const hits = all(root).filter((node) => node.text.trim() === text);
  assert.equal(hits.length, 1, `«${text}» is drawn once`);
  return hits[0];
}

/**
 * The section of `page` that draws `text`, as the preview holds it: inside a slot of its own (`SectionSlot`
 * wraps every section in one `<div data-section-index>`).
 */
function slotDrawing(page: Node, text: string): Node {
  const section = page.children.find((top) => all(top).some((node) => node.text.trim() === text));
  assert.ok(section, `a section of the page draws «${text}»`);
  const slot = element("div", { "data-section-index": "0" }, null);
  slot.children.push(section);
  section.parentElement = slot;
  return slot;
}

const HOME = () => parse(golden("home"));

// ---- the sections of the doctor example ------------------------------------------------------------------

test("a click on a service card names that service: the card is a <div> in a grid, no slide and no <li>", () => {
  const services = DOCTOR.practice.services;
  assert.ok(services.length >= 2);
  const slot = slotDrawing(HOME(), services[0].name.el);
  const inSlot = all(slot);
  assert.ok(!inSlot.some((node) => node.tagName === "li" || node.attrs["aria-roledescription"] === "slide"), "the default cards have neither");
  services.forEach((service, index) => {
    const name = withText(slot, service.name.el);
    assert.equal(pickedItemIndex(slot, name), index, `the name of card ${index + 1}`);
    assert.equal(pickedItemIndex(slot, withText(slot, service.description.el)), index, `the description of card ${index + 1}`);
    // Anywhere on the card: the card itself, and the pictogram inside its badge.
    const card = inSlot.find((node) => node.tagName === "div" && node.attrs.class?.startsWith("m-card group relative") && all(node).includes(name));
    assert.ok(card);
    assert.equal(pickedItemIndex(slot, card), index);
    const icon = all(card).find((node) => node.tagName === "img");
    if (icon) assert.equal(pickedItemIndex(slot, icon), index);
    // The receiving end: the settings open the data form on that row.
    assert.equal(dataItemOf(FIELD_SPECS.services, { item: pickedItemIndex(slot, name) }), index);
  });
  // The section's own heading is no item: the pick focuses the section's fields, as before.
  assert.equal(pickedItemIndex(slot, withText(slot, "Τι προσφέρουμε")), undefined);
});

test("a click on an expertise or insurance chip names that row of the practice's list", () => {
  const chips: [string, string[]][] = [
    ["expertise", DOCTOR.practice.expertise.map((item) => item.el)],
    ["insurance", DOCTOR.practice.insurance.map((item) => item.el)],
  ];
  for (const [type, names] of chips) {
    assert.ok(names.length >= 2, type);
    const slot = slotDrawing(HOME(), names[0]);
    names.forEach((name, index) => {
      const item = pickedItemIndex(slot, withText(slot, name));
      assert.equal(item, index, `${type}: «${name}»`);
      assert.equal(dataItemOf(FIELD_SPECS[type], { item }), index);
    });
  }
});

test("list items and slides keep their rule: credentials and CV entries by <li>, reviews by slide", () => {
  const home = HOME();
  const credentials = DOCTOR.practice.credentials;
  const slot = slotDrawing(home, credentials[0].title.el);
  credentials.forEach((credential, index) => {
    const item = pickedItemIndex(slot, withText(slot, credential.title.el));
    assert.equal(item, index, credential.title.el);
    assert.equal(dataItemOf(FIELD_SPECS.credentials, { item }), index);
  });

  // CV entries count through the groups in display order, as the data form numbers its rows.
  const entries = CV_GROUPS.flatMap((group) => DOCTOR.practice.cv[group]);
  assert.ok(entries.length >= 3);
  const cv = slotDrawing(parse(golden("about")), entries[0].title.el);
  entries.forEach((entry, index) => assert.equal(pickedItemIndex(cv, withText(cv, entry.title.el)), index, entry.title.el));
  // A section with list items says itself what its items are: its heading names none.
  assert.equal(pickedItemIndex(cv, all(cv).find((node) => node.tagName === "h3") as Node), undefined);

  const slides = all(home).filter((node) => node.attrs.role === "group" && node.attrs["aria-roledescription"] !== undefined);
  assert.ok(slides.length >= 2, "the example's reviews strip is a carousel");
  const strip = slotDrawing(home, all(slides[0]).find((node) => node.text.trim() !== "")?.text.trim() ?? "");
  slides.forEach((slide, index) => {
    assert.equal(pickedItemIndex(strip, slide), index);
    assert.equal(pickedItemIndex(strip, all(slide).at(-1) as Node), index, "anything inside the slide");
  });
});

// ---- the rules, on stand-ins -----------------------------------------------------------------------------

/** `tag.class` (or `tag`), with attributes and children. */
function make(shape: string, attrs: Record<string, string> = {}, children: Node[] = []): Node {
  const [tag, classes] = shape.split(".");
  const node = element(tag, classes ? { class: classes, ...attrs } : attrs, null);
  for (const child of children) {
    child.parentElement = node;
    node.children.push(child);
  }
  return node;
}

test("the item is the outermost repeated block: what a card repeats inside itself is not the item", () => {
  const star = () => make("svg.star");
  const cards = [0, 1, 2].map(() => make("article.card", {}, [make("div.stars", {}, [star(), star(), star()]), make("p.quote")]));
  const slot = make("div", {}, [make("section", {}, [make("div.heading", {}, [make("h2")]), make("div.grid", {}, cards)])]);
  assert.equal(pickedItemIndex(slot, cards[2].children[0].children[1]), 2, "the second star of the third card is the third card");
  assert.equal(pickedItemIndex(slot, cards[1].children[1]), 1);
  assert.equal(pickedItemIndex(slot, slot.children[0].children[0].children[0]), undefined, "the heading");
  assert.equal(pickedItemIndex(slot, slot.children[0].children[1]), undefined, "the grid itself, beside its cards");
  // One card is no list: nothing to tell it from the section.
  const single = make("div", {}, [make("section", {}, [make("div.grid", {}, [make("article.card", {}, [make("p.quote")])])])]);
  assert.equal(pickedItemIndex(single, single.children[0].children[0].children[0].children[0]), undefined);
  // The same tag with other classes is another thing, not an item of the row.
  const mixed = make("div", {}, [make("section", {}, [make("p.kicker"), make("p.intro")])]);
  assert.equal(pickedItemIndex(mixed, mixed.children[0].children[1]), undefined);
});

test("a numbered image wins over everything, a slide over a list item, and a click outside the slot names nothing", () => {
  const image = make("img", { [FIELD_ITEM_ATTRIBUTE]: "4" });
  const slide = (children: Node[]) => make("div.slide", { role: "group", "aria-roledescription": "διαφάνεια" }, children);
  const inner = make("li", {}, [make("span")]);
  const slides = [slide([make("ul", {}, [make("li"), inner])]), slide([make("figure", {}, [image])])];
  const slot = make("div", {}, [make("section", {}, slides)]);
  assert.equal(pickedItemIndex(slot, image), 4, "the row the field marks numbered");
  assert.equal(pickedItemIndex(slot, inner.children[0]), 0, "inside a list item inside the first slide: the slide");
  assert.equal(pickedItemIndex(slot, slot), undefined);
  assert.equal(pickedItemIndex(slot, make("p")), undefined, "not in this slot");
  assert.equal(pickedItemIndex(make("div"), image), undefined);
});

test("the preview frame writes and finds the item mark and the slides by this module's names, not by copies of them", () => {
  // Review round 3 of wave C: `FIELD_ITEM_ATTRIBUTE` was exported for the frame, which still wrote the literal
  // three times, and the slide rule was spelled out in both files.
  assert.equal(FIELD_ITEM_ATTRIBUTE, "data-field-item");
  // By role, not by the role description's words, which are in the page's language (SITE-007).
  assert.equal(SLIDE_SELECTOR, '[role="group"][aria-roledescription]');
  const frame = readFileSync(resolve(process.cwd(), "src/app/admin/preview/PreviewApp.tsx"), "utf8");
  assert.ok(!frame.includes('"data-field-item"') && !frame.includes("[data-field-item"), "no literal of the mark");
  assert.ok(!frame.includes("aria-roledescription"), "no slide rule of its own");
  assert.equal(frame.split("FIELD_ITEM_ATTRIBUTE").length - 1, 4, "imported, then used to look the mark up, clear it and write it");
  assert.ok(frame.includes("slot.querySelectorAll(SLIDE_SELECTOR)"));
});

test("a carousel control is a button beside the track (arrow, dot, thumbnail); a button on a slide or elsewhere is not", () => {
  const slideButton = make("button");
  const track = make("div.track", { role: "region", "aria-roledescription": "carousel" }, [make("div", { role: "group", "aria-roledescription": "slide" }, [slideButton])]);
  const arrowIcon = make("svg");
  const arrow = make("button", {}, [arrowIcon]);
  const dot = make("button", { "aria-current": "true" });
  const box = make("div.box", {}, [track, make("div.controls", {}, [arrow, make("div.dots", {}, [dot])])]);
  const other = make("button");
  const slot = make("div", {}, [make("section", {}, [make("h2"), box, other])]);
  assert.equal(isCarouselControl(slot, arrowIcon), true, "the arrow's icon is the arrow");
  assert.equal(isCarouselControl(slot, dot), true);
  assert.equal(isCarouselControl(slot, slideButton), false, "a button on a slide stays the editor's");
  assert.equal(isCarouselControl(slot, other), false, "a button outside the carousel's box");
  assert.equal(isCarouselControl(slot, track), false, "the track itself");
  assert.equal(isCarouselControl(make("div"), arrow), false, "not in this slot");
});
