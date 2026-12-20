import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { AnimationControl, AnimationSiteContext, animationSummary } from "@/app/admin/animation-control";
import { CurveEditor } from "@/app/admin/animation-curve-editor";
import { DROP_REASONS, EASING_NAMES, EFFECT_NAMES, GROUP_TITLES, TONE_LABELS, noticeText } from "@/app/admin/animation-labels";
import { AnimationPanel } from "@/app/admin/animation-panel";
import { ElementsAnimationsEditor } from "@/app/admin/animations-behaviors";
import { MotionEditor } from "@/app/admin/motion-editor";
import { rowMenuItems } from "@/app/admin/outline";
import { shownFreeformAnimation, type PanelContext, type SiteGroupElement } from "@/lib/animation/edit";
import { tileStyleSheet } from "@/lib/animation/css-tiles";
import { ENTER_FROM } from "@/lib/animation/css-enter";
import { PLAY_FRAMES } from "@/lib/animation/css-play";
import { DROP_KEYS, PICTURE_LAYER } from "@/lib/animation/merge";
import type { Animation, ComponentAnimation } from "@/lib/animation/schema";
import { EASING_PRESETS, ENTER_EFFECTS, FOLLOW_EFFECTS, GROUP_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS } from "@/lib/animation/vocabulary";
import { PART_SPECS, partFieldLabels } from "@/lib/field-specs/parts";
import { sourceText } from "./test-fixtures/spec-harness";

/*
 * The «Κίνηση» panel as drawn (RS-ANIM-05, design 10): the live tiles, the site default shown as «Από τον ιστότοπο», the curve editor's
 * handles, the entries of the outline and the parts, and what the code files do about the old selects. Rendered with the server renderer
 * (these widgets have no browser-only code at render). Effect ids come from `src/lib/animation/vocabulary.ts` (the Tailwind rule).
 */

const [, FADE, SLIDE] = ENTER_EFFECTS;
const [, LIFT, SCALE_UP, , , , GLOW] = HOVER_EFFECTS;
const [, PULSE] = PLAY_EFFECTS;
const LAST_PLAY = PLAY_EFFECTS[PLAY_EFFECTS.length - 1];
const [, , PARALLAX] = FOLLOW_EFFECTS;

const PART: PanelContext = { owner: "part", level: null };

function panel(props: {
  value?: Animation;
  siteDefault?: ComponentAnimation;
  siteElement?: SiteGroupElement;
  context?: PanelContext;
  initialGroup?: "enter" | "hover" | "play" | "follow";
  freeImage?: boolean;
  insideOffSection?: boolean;
  onChange?: (next: Animation | null) => void;
}): string {
  return renderToStaticMarkup(
    createElement(AnimationPanel, {
      context: props.context ?? PART,
      value: props.value,
      siteDefault: props.siteDefault,
      siteElement: props.siteElement ?? (props.siteDefault === undefined ? undefined : { kind: "button" }),
      freeImage: props.freeImage,
      insideOffSection: props.insideOffSection,
      initialGroup: props.initialGroup,
      onChange: props.onChange ?? (() => undefined),
    }),
  );
}

/** The `aria-pressed` of the tile button that carries `name`. */
function pressedOf(html: string, name: string): string | null {
  const match = new RegExp(`<button[^>]*aria-pressed="(true|false)"[^>]*>(?:(?!</button>).)*?${name}`, "s").exec(html);
  return match ? match[1] : null;
}

test("the panel has four tabs named after the groups, each an effect picker of live tiles with «Καμία» first", () => {
  const html = panel({});
  assert.deepEqual(
    [...html.matchAll(/role="tab"[^>]*>([^<]*)</g)].map((match) => match[1]),
    ["Είσοδος", "Ποντίκι και πληκτρολόγιο", "Προσοχή και πάτημα", "Με την κύλιση"],
  );
  assert.deepEqual(GROUP_TITLES, { enter: "Είσοδος", hover: "Ποντίκι και πληκτρολόγιο", play: "Προσοχή και πάτημα", follow: "Με την κύλιση" });
  const tiles = [...html.matchAll(/class="admin-anim-tile-name">(?:<s>)?([^<]*)</g)].map((match) => match[1]);
  assert.equal(tiles[0], "Καμία");
  assert.equal(tiles.length, GROUP_EFFECTS.enter.length, "every entrance effect is a tile, «Καμία» among them");
  // The tiles carry the effect's own marks, so the site's generated rules move them.
  assert.ok(html.includes(`data-ra-enter="${SLIDE}"`) && html.includes('data-ra-state="in"'));
  // A section takes only the entrance: one group, no tab bar.
  assert.ok(!panel({ context: { owner: "section", level: null } }).includes('role="tab"'));
  // A site kind with no scroll-linked effect shows two tabs; the image kind three.
  assert.equal(panel({ context: { owner: "component", kind: "button", level: null } }).match(/role="tab"/g)?.length, 2);
  assert.equal(panel({ context: { owner: "component", kind: "image", level: null } }).match(/role="tab"/g)?.length, 3);
});

test("RS-UI-E07-b: the group tabs use the kit tab look, not language pills; aria-selected marks the chosen group", () => {
  const html = panel({ initialGroup: "hover" });
  assert.ok(html.includes('<div class="admin-anim-tabs kit-tabs" role="tablist"'));
  const tabs = [...html.matchAll(/<button[^>]*role="tab"[^>]*>/g)].map((match) => match[0]);
  assert.equal(tabs.length, 4);
  assert.ok(tabs.every((tab) => !tab.includes("locale-tab")));
  assert.deepEqual(
    tabs.map((tab) => tab.includes('aria-selected="true"')),
    [false, true, false, false],
  );
});

test("playful and flashing effects carry a label for a doctor's site; calm ones carry none", () => {
  const play = panel({ value: { play: { effect: LAST_PLAY, trigger: "scroll" } } });
  assert.ok(play.includes(TONE_LABELS.flashing ?? "?"), "the flashing label is on the tile");
  assert.ok(play.includes("Κίνδυνος αναλαμπής: το εφέ αναβοσβήνει."), "and a warning under the group");
  assert.ok(panel({}).includes(TONE_LABELS.playful ?? "?"), "the playful entrances are labelled");
  assert.ok(!panel({ value: { hover: { effect: LIFT } } }).includes("Παιχνιδιάρικο εφέ:"), "a calm lift has no playful warning");
  assert.ok(panel({ value: { hover: { effect: HOVER_EFFECTS[4] } } }).includes("Παιχνιδιάρικο εφέ:"), "a turn is playful: its group says so");
});

test("old presets open as their mapped values and nothing is written by showing them", () => {
  const writes: unknown[] = [];
  const shown = shownFreeformAnimation({ animations: { hover: "lift", entrance: "none", scroll: "none" } });
  const html = panel({ value: shown, onChange: (next) => writes.push(next) });
  assert.deepEqual(writes, [], "rendering the panel never writes");
  assert.equal(pressedOf(html, "Ανύψωση"), "true", "the old lift is the chosen effect");
  assert.ok(/aria-selected="true"[^>]*>Ποντίκι και πληκτρολόγιο/.test(html), "and its tab is the one open");
  assert.ok(html.includes('value="4"'), "its 4 px and 200 ms are the mapped values");
  assert.ok(html.includes('value="200"'));

  // The freeform editor on an element that stores the old presets draws the panel's button, and writes nothing on being drawn.
  const calls: unknown[] = [];
  const editor = renderToStaticMarkup(
    createElement(ElementsAnimationsEditor, {
      props: { elements: [{ id: "a", type: "button", props: {}, layout: { animations: { hover: "lift", entrance: "slide-up", scroll: "none" } } }] },
      onChange: (next) => calls.push(next),
      modalBlockOptions: [],
      pane: "look",
    }),
  );
  assert.deepEqual(calls, []);
  assert.ok(editor.includes("Κίνηση…") && editor.includes("data-animation-toggle"), "the «Κίνηση…» button");
  assert.ok(editor.includes("Ποντίκι και πληκτρολόγιο: Ανύψωση"), "its line says what the old presets mean");
  assert.ok(!editor.includes("<select"), "the old selects are gone");
  assert.equal(animationSummary(undefined, false), "Δεν έχει δική του κίνηση: ακολουθεί το επίπεδο κίνησης του ιστότοπου.");
});

test("«Από τον ιστότοπο»: an element that receives a site default shows the group so; its own group or «Καμία» takes the choice", () => {
  const site: ComponentAnimation = { hover: { effect: LIFT } };
  // Nothing of its own in the group: the site's tile is the chosen one, and it says whose it is.
  const inheriting = panel({ siteDefault: site, initialGroup: "hover" });
  assert.equal(pressedOf(inheriting, "Από τον ιστότοπο"), "true");
  assert.ok(inheriting.includes("admin-anim-tile-caption"));
  assert.equal(pressedOf(inheriting, "Καμία"), "false");
  // The entrance tab gets nothing from the site: no such tile there.
  assert.ok(!panel({ siteDefault: site, initialGroup: "enter" }).includes("Από τον ιστότοπο"));
  // Its own effect takes the choice, and replaces the site's for this element only.
  const own = panel({ siteDefault: site, value: { hover: { effect: GLOW } } });
  assert.equal(pressedOf(own, "Από τον ιστότοπο"), "false");
  assert.equal(pressedOf(own, "Λάμψη"), "true");
  // «Καμία» as the element's own group replaces the site's too.
  const none = panel({ siteDefault: site, value: { hover: { effect: "none" } } });
  assert.equal(pressedOf(none, "Από τον ιστότοπο"), "false");
  assert.equal(pressedOf(none, "Καμία"), "true");
});

test("a site group the server drops on this element is shown struck through, with the reason", () => {
  const html = panel({ siteDefault: { hover: { effect: LIFT } }, value: { follow: { effect: PARALLAX } }, initialGroup: "hover" });
  assert.ok(html.includes("<s>Ανύψωση</s>"), "struck through");
  assert.ok(html.includes("η ανύψωση και η παράλλαξη κινούν και οι δύο το ίδιο πράγμα"), "with the reason");
  assert.equal(pressedOf(html, "Από τον ιστότοπο"), "true", "still the group the element would otherwise get");
  // Without the fight, the same site group is drawn plainly.
  assert.ok(!panel({ siteDefault: { hover: { effect: LIFT } }, initialGroup: "hover" }).includes("<s>"));
});

test("the tile sheet is the generated keyframes themselves: every entrance's `from`, every play's frames", () => {
  const sheet = tileStyleSheet();
  for (const effect of ENTER_EFFECTS) {
    if (effect === "none") continue;
    assert.ok(sheet.includes(`@keyframes ra-enter-${effect}{from{${ENTER_FROM[effect]}}`), `entrance ${effect}`);
  }
  for (const [effect, variants] of Object.entries(PLAY_FRAMES)) assert.ok(sheet.includes(`@keyframes ra-play-${effect}{${variants[""]}}`), `play ${effect}`);
  for (const effect of HOVER_EFFECTS) if (effect !== "none") assert.ok(sheet.includes(`[data-ra-hover="${effect}"]`), `hover ${effect}`);
  assert.ok(sheet.includes("@keyframes ra-follow-"), "the scroll-linked frames, run over time on a tile");
});

test("the curve editor: two handles with their numbers, four number inputs in 0.01 steps, a ball and a replay", () => {
  const html = renderToStaticMarkup(createElement(CurveEditor, { curve: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, onChange: () => undefined }));
  assert.equal(html.match(/class="admin-anim-handle"/g)?.length, 2);
  assert.ok(html.includes("Λαβή 1: x 0.25, y 0.10") && html.includes("Λαβή 2: x 0.25, y 1.00"));
  assert.deepEqual(
    [...html.matchAll(/<input type="number"[^>]*step="0\.01"/g)].length,
    4,
    "x1 y1 x2 y2",
  );
  assert.ok(html.includes('min="0" max="1"') && html.includes('min="-1" max="2"'), "x runs 0..1 and y -1..2, the stored ranges");
  assert.ok(html.includes("admin-anim-ball") && html.includes("Αναπαραγωγή ξανά"));
  assert.ok(html.includes("cubic-bezier(0.25,0.1,0.25,1)"), "the ball runs the curve as the site draws it");
  const editor = sourceText("src/app/admin/animation-curve-editor.tsx");
  assert.match(editor, /onKeyDown=\{\(event\) => keyDown\(event, handle\)\}/);
  assert.match(editor, /nudgeCurve\(curve, handle, event\.key, event\.shiftKey\)/, "Shift is the ten times step");
  assert.match(editor, /setPointerCapture/, "a handle can be dragged");
});

test("the easing list holds every preset by its Greek name and «Δική μου καμπύλη»; every effect has a Greek name", () => {
  for (const preset of EASING_PRESETS) assert.ok(EASING_NAMES[preset], preset);
  const html = panel({ value: { enter: { effect: FADE, easing: { x1: 0.2, y1: 0.4, x2: 0.6, y2: 1.2 } } } });
  assert.ok(html.includes("Δική μου καμπύλη") && html.includes("Όπως το εφέ"));
  assert.ok(html.includes("admin-anim-curve"), "a custom easing opens the curve editor");
  for (const group of ["enter", "hover", "play", "follow"] as const) {
    for (const effect of GROUP_EFFECTS[group]) assert.ok(EFFECT_NAMES[group][effect], `${group} ${effect}`);
  }
});

test("copy, paste, reset and the replay are in the panel; its toolbar and status are announced", () => {
  const html = panel({ value: { enter: { effect: FADE } } });
  for (const words of ["Αντιγραφή", "Επικόλληση", "Επαναφορά στις ρυθμίσεις του ιστότοπου"]) assert.ok(html.includes(words), words);
  assert.ok(html.includes('role="status"'), "the status line is a live region");
  const source = sourceText("src/app/admin/animation-panel.tsx");
  assert.match(source, /function reset\(\) \{[\s\S]*store\(null\);/, "reset stores nothing: the key is deleted");
  assert.match(source, /type: "paste", animation: clipboard/, "a paste goes through the owner's rules");
  assert.equal(noticeText({ id: "load-clamped", values: { limit: 1500 } }).includes("1500"), true);
});

test("«Κίνηση ενότητας…» sits next to «Χωρίς κίνηση» in the outline's menu, for an inline section only", () => {
  const page = { slug: "home", sections: [{ type: "prose", props: {} }, { $ref: "shared", mode: "synced", props: null }] } as unknown as Parameters<typeof rowMenuItems>[0]["page"];
  const ran: unknown[] = [];
  const labels = (index: number) => rowMenuItems({ page, index, mac: false, run: (command, at) => ran.push([command, at]) }).map((item) => item.label);
  const inline = labels(0);
  assert.equal(inline[inline.indexOf("Χωρίς κίνηση") + 1], "Κίνηση ενότητας…");
  assert.ok(!labels(1).includes("Κίνηση ενότητας…"), "a block placement has no animation of its own");
  rowMenuItems({ page, index: 0, mac: false, run: (command, at) => ran.push([command, at]) }).find((item) => item.label === "Κίνηση ενότητας…")?.onSelect();
  assert.deepEqual(ran, [["edit-animation", 0]]);
  assert.match(sourceText("src/app/admin/shell/use-section-commands.ts"), /case "edit-animation": \{[\s\S]*field: ANIMATION_FIELD/);
  assert.match(sourceText("src/app/admin/editor-context.ts"), /\| "edit-animation"/);
  // The inspector focuses the panel's button for that request, and opens the panel when it is closed.
  assert.match(sourceText("src/app/admin/panels/section-inspector.tsx"), /focusRequest\.field === ANIMATION_FIELD[\s\S]*data-animation-toggle[\s\S]*toggle\.click\(\)/);
});

test("a part's `hover` and `reveal` fields are one «Κίνηση» field for the kinds of 4.1, and spacer and use have none", () => {
  const withField = Object.values(PART_SPECS).filter((spec) => spec.animation !== undefined).map((spec) => spec.kind).sort();
  assert.deepEqual(withField, ["box", "button", "divider", "form", "icon", "image", "list", "map", "rich", "text", "video"]);
  for (const spec of Object.values(PART_SPECS)) {
    assert.deepEqual(spec.style.filter((field) => ["hover", "reveal"].includes(field.name)), [], `${spec.kind} keeps no hover or reveal chips`);
  }
  const labels = partFieldLabels();
  assert.equal(labels["box.animation"]?.label, "Κίνηση");
  assert.equal(labels["image.animation"]?.label, "Κίνηση");
  const editor = sourceText("src/app/admin/parts-editor.tsx");
  assert.match(editor, /<AnimationControl/);
  assert.match(editor, /onChange=\{\(next\) => onPart\(withPartAnimation\(part, next\)\)\}/);
});

test("«Στυλ» → «Κίνηση» lists the four kinds with the elements each reaches, and the level's part", () => {
  const html = renderToStaticMarkup(createElement(MotionEditor, { value: { tokens: {}, fonts: {}, textStyles: {} } as never, onChange: () => undefined }));
  for (const words of ["Κίνηση ανά είδος στοιχείου", "Κουμπιά", "Κάρτες", "Εικόνες", "Εικονίδια", "Κάθε κουμπί και κάθε σύνδεσμος-κουμπί", "Οι κάρτες που είναι σύνδεσμοι", "Κάθε εικόνα μέσα στις ενότητες", "Τα εικονίδια μέσα σε κουμπί", "Δεν αφορά την κεφαλίδα", "ακολουθεί το επίπεδο κίνησης που επιλέξατε παραπάνω"]) {
    assert.ok(html.includes(words), words);
  }
  assert.equal(html.match(/data-animation-toggle/g)?.length, 4, "one «Κίνηση…» per kind");
  const set = renderToStaticMarkup(
    createElement(AnimationSiteContext.Provider, { value: { level: null, components: undefined } }, createElement(AnimationControl, { title: "Κουμπιά", owner: "component", kind: "button", value: { hover: { effect: LIFT } }, onChange: () => undefined })),
  );
  assert.ok(set.includes("Ποντίκι και πληκτρολόγιο: Ανύψωση"), "the line names the group and its effect");
});

test("the old freeform selects are gone from the editor's source, and the old English with them", () => {
  const editor = sourceText("src/app/admin/animations-behaviors.tsx");
  assert.doesNotMatch(editor, /HOVER_PRESETS|ENTRANCE_PRESETS|SCROLL_PRESETS|elements\.animations\./);
  assert.match(editor, /<AnimationControl[\s\S]*value=\{shownFreeformAnimation\(el\.layout\)\}[\s\S]*onChange=\{\(next\) => updateAnimation\(index, next\)\}/);
  assert.doesNotMatch(sourceText("src/lib/editor-labels.el.ts"), /"elements\.animations\./);
});

test("a site group the server does not draw on an image or an icon (no host, a host that moves it) is struck through, with its reason", () => {
  const siteDefault: ComponentAnimation = { hover: { effect: SCALE_UP } };
  const drawn = panel({ siteDefault, siteElement: { kind: "image", hosted: true }, initialGroup: "hover" });
  assert.ok(!drawn.includes("<s>"), "a hosted image gets the site's hover");
  const unhosted = panel({ siteDefault, siteElement: { kind: "image", hosted: false }, initialGroup: "hover" });
  assert.ok(unhosted.includes(`<s>${EFFECT_NAMES.hover[SCALE_UP]}</s>`), "struck through");
  assert.ok(unhosted.includes(DROP_REASONS[DROP_KEYS.noHost]), "with the reason: no host");
  const moved = panel({ siteDefault, siteElement: { kind: "icon", hosted: true, hostMoves: true }, initialGroup: "hover" });
  assert.ok(moved.includes(DROP_REASONS[DROP_KEYS.hostMoves]), "the host already moves it");
  const layer = panel({ siteDefault: { hover: { effect: GLOW } }, siteElement: { kind: "image", hosted: true }, initialGroup: "hover" });
  assert.ok(layer.includes(DROP_REASONS[PICTURE_LAYER]), "a picture cannot draw a layer");
  // The own hover is not drawn by a host, so the site's hover play is left out (one trigger serves both).
  const trigger = panel({ siteDefault: { play: { effect: PULSE, trigger: "hover" } }, siteElement: { kind: "image", hosted: true }, value: { hover: { effect: LIFT } }, initialGroup: "play" });
  assert.ok(trigger.includes(DROP_REASONS[DROP_KEYS.hostTrigger]));
});

test("a free picture whose hover is a grow warns that it spills over the neighbours; a framed one does not", () => {
  const value: Animation = { hover: { effect: SCALE_UP } };
  const sentence = "Η εικόνα δεν έχει πλαίσιο· η μεγέθυνσή της ξεχειλίζει πάνω από τα διπλανά στοιχεία.";
  assert.ok(panel({ value, freeImage: true, initialGroup: "hover" }).includes(sentence));
  assert.ok(!panel({ value, initialGroup: "hover" }).includes(sentence));
  assert.ok(!panel({ value: { hover: { effect: LIFT } }, freeImage: true, initialGroup: "hover" }).includes(sentence), "only the grow");
  assert.ok(!panel({ value, freeImage: true, initialGroup: "play" }).includes(sentence), "it sits on the hover tab");
});

test("the warning about a section with no motion shows on every tab, not only the entrance, and the section hands it down", () => {
  const sentence = "Η ενότητα έχει «Χωρίς κίνηση»: οι κινήσεις μέσα της δεν παίζουν.";
  const value: Animation = { enter: { effect: FADE } };
  for (const group of ["enter", "hover", "play", "follow"] as const) {
    assert.ok(panel({ value, insideOffSection: true, initialGroup: group }).includes(sentence), group);
    assert.ok(!panel({ value, initialGroup: group }).includes(sentence), `${group} of a section that moves`);
  }
  const pages = sourceText("src/app/admin/tab-pages.tsx") + sourceText("src/app/admin/tab-pages-parts.tsx");
  assert.match(pages, /<PartsEditor[\s\S]*?insideOffSection=\{section\.motion === "off"\}/);
  assert.match(pages, /<ElementsAnimationsEditor[^\n]*insideOffSection=\{section\.motion === "off"\}/);
  assert.match(sourceText("src/app/admin/parts-editor.tsx"), /<PartAnimation[^\n]*insideOffSection=\{insideOffSection\}/);
  assert.match(sourceText("src/app/admin/animations-behaviors.tsx"), /<AnimationControl[\s\S]*?insideOffSection=\{insideOffSection\}/);
});

test("every number has a slider of whole steps, and the repeat has one too, off while it is endless", () => {
  const timing = panel({ value: { enter: { effect: FADE } } });
  const steps = [...timing.matchAll(/type="range"[^\n]*?step="(\d+)"/g)].map((match) => match[1]);
  assert.ok(steps.length > 0 && steps.every((step) => step === "1"), "the slider and the number input take the same whole numbers");
  const repeatField = (value: Animation) => {
    const html = panel({ value, initialGroup: "play" });
    const start = html.indexOf('data-anim-field="repeat"');
    assert.ok(start >= 0, "the repeat control");
    return html.slice(start, html.indexOf("</div></div>", start));
  };
  const rangeInput = (html: string) => html.match(/<input[^>]*type="range"[^>]*>/)?.[0] ?? "";
  const counted = rangeInput(repeatField({ play: { effect: PULSE, trigger: "hover", repeat: 3 } }));
  assert.match(counted, /min="1"/);
  assert.match(counted, /max="10"/);
  assert.match(counted, /step="1"/);
  assert.match(counted, /value="3"/);
  assert.doesNotMatch(counted, /disabled/);
  assert.match(rangeInput(repeatField({ play: { effect: PULSE, trigger: "hover", repeat: "infinite" } })), /disabled/);
});

test("only a section's animation control carries the field name the inspector looks for", () => {
  const render = (owner: PanelContext["owner"]) => renderToStaticMarkup(createElement(AnimationControl, { title: "Κίνηση", owner, value: undefined, onChange: () => undefined }));
  assert.ok(render("section").includes('data-field-path="animation"'));
  for (const owner of ["part", "freeform", "box"] as const) assert.ok(!render(owner).includes("data-field-path"), owner);
});

// UXF3-F (C2-11): a ticked box means "the motion plays here"; the stored `stillOn` is unchanged.
test("UXF3-F: «Κίνηση ανά συσκευή» ticks the devices where the motion plays, and stores the opposite in stillOn", () => {
  const source = sourceText("src/app/admin/animation-panel.tsx");
  assert.match(source, /<legend>\{ui\("Κίνηση ανά συσκευή"\)\}<\/legend>/);
  assert.match(source, /Διαλέξτε σε ποιες συσκευές παίζει η κίνηση \(τουλάχιστον μία\)\./);
  assert.match(source, /checked=\{value\?\.stillOn\?\.\[device\.id\] !== true\}/);
  assert.match(source, /on: !event\.target\.checked/);
  assert.doesNotMatch(source, /Συσκευές χωρίς κίνηση"\)/);
  const english = sourceText("src/lib/ui-text/en/animation.ts");
  assert.match(english, /"Κίνηση ανά συσκευή":\s+"Motion by device"/);
});
