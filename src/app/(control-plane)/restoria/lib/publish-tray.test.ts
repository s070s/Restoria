import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { TrayModel } from "../components/activity-store";
import { TRAY_STYLES, TrayList } from "../components/publish-tray";
import type { OperationPlan, StepReport } from "../publish/types";
import { UNPUBLISHED_INFO } from "./publish-copy";

/**
 * The tray's boxes as the server renders them (UXF-24 review): the list wrapper, each box's own name and the stack's
 * height limits. Focus, polls and real stacking on a phone are the browser check's.
 */

const PLAN = { operation: "publish", steps: [{ id: "U1", title: "Έλεγχος περιεχομένου", state: "will_create" } as StepReport] } as Pick<OperationPlan, "operation" | "steps">;

function row(id: number, slug: string, name: string): TrayModel {
  return {
    id,
    runId: id,
    site: { slug, displayName: name },
    flowKind: "publish",
    info: UNPUBLISHED_INFO,
    answered: null,
    plan: PLAN as OperationPlan,
    state: { phase: "running", title: "Δημοσίευση", plan: PLAN, startedAt: 0, stepIndex: null },
    expanded: true,
  };
}

const list = (trays: TrayModel[]) => renderToStaticMarkup(createElement(TrayList, { trays, onChanged: () => {}, onFlow: () => {} }));

test("UXF-24 review M2: one box and several boxes sit in the same wrapper, so a second box never re-creates the first", () => {
  const one = list([row(1, "dr-a", "Ιατρείο Α")]);
  const two = list([row(2, "dr-b", "Ιατρείο Β"), row(1, "dr-a", "Ιατρείο Α")]);
  // React puts the kit's style element in front of the markup, so the wrapper is read after it.
  assert.match(one, /<\/style><div><section class="kit-tray"/, "the wrapper is there for one box, with no stack class");
  // Changed for UXF2-B12-F (B1-31): a stack folded on a phone has the extra class `cp-tray-folded` and starts with its summary box.
  assert.match(two, /<\/style><div class="cp-tray-stack cp-tray-folded"><div class="cp-tray-summary"/, "the same element becomes the stack, its summary first");
  assert.equal(two.match(/data-activity-tray=""/g)?.length, 2);
});

test("UXF2-B12-F B1-31: two or more boxes get one summary box with «Λεπτομέρειες»; a single box has none; the boxes stay in the page", () => {
  const one = list([row(1, "dr-a", "Ιατρείο Α")]);
  const two = list([row(2, "dr-b", "Ιατρείο Β"), row(1, "dr-a", "Ιατρείο Α")]);
  assert.ok(!one.includes("cp-tray-summary"));
  // The summary is a live line (review F4): on a phone the boxes' own live lines are hidden with them.
  assert.match(two, /<div class="cp-tray-summary"[^>]*><p role="status">2 δημοσιεύσεις σε εξέλιξη<\/p><button[^>]*aria-expanded="false"[^>]*>Λεπτομέρειες<\/button><\/div>/);
  assert.equal(two.match(/data-activity-tray=""/g)?.length, 2, "folded boxes are hidden by the style, not removed: their polls go on");
  assert.match(TRAY_STYLES, /@media \(max-width: 767px\) \{[^}]*\.cp-tray-folded \.kit-tray \{ display: none/);
  assert.match(TRAY_STYLES, /\.cp-tray-summary \{ display: none/, "on a wide screen the summary is not drawn");
});

test("UXF2-B5-B (B5-14): a running box has no ✕ and says it closes when the action ends", () => {
  const markup = list([row(1, "dr-a", "Ιατρείο Α")]);
  assert.ok(!markup.includes('aria-label="Κλείσιμο"'), "no ✕ while the request runs");
  assert.ok(markup.includes("το κουτί κλείνει με ✕ όταν τελειώσει"));
});

test("UXF2-B5-B review F1: a waiting «Νέα κατασκευή» (aria-disabled) is greyed and does not light up on hover", () => {
  assert.match(TRAY_STYLES, /\.cp-tray-button\[aria-disabled="true"\] \{ opacity: 0\.55; cursor: progress; \}/);
  assert.match(TRAY_STYLES, /\.cp-tray-button:hover:not\(\[aria-disabled="true"\]\)/);
});

test("UXF-24 review L6: each box is named after its site, so a screen reader can tell them apart", () => {
  const markup = list([row(2, "dr-b", "Ιατρείο Β"), row(1, "dr-a", "Ιατρείο Α")]);
  assert.match(markup, /aria-label="Δραστηριότητα: Ιατρείο Β"/);
  assert.match(markup, /aria-label="Δραστηριότητα: Ιατρείο Α"/);
});

test("UXF-24 review M3: the stack is capped at 60 % of the screen, 45 % on a phone and above the editor's bottom sheet", () => {
  assert.match(TRAY_STYLES, /\.cp-tray-stack \{[^}]*max-height: min\(60dvh, calc\(100dvh - 32px\)\)/);
  assert.match(TRAY_STYLES, /max-width: 767px\) \{ \.cp-tray-stack \{[^}]*max-height: min\(45dvh,/);
  assert.match(TRAY_STYLES, /editor-inspector\) \.cp-tray-stack \{[^}]*max-height: min\(45dvh, calc\(100dvh - 40px - var\(/);
});

test("UXF-24 review M6: the bulk upgrade's box says what the run does and opens its dialog from «Λεπτομέρειες»", () => {
  const bulk: TrayModel = {
    ...row(3, "*bulk", "Αναβάθμιση όλων"),
    flowKind: null,
    state: {
      phase: "bulk",
      ticking: true,
      run: { phase: "upgrading", paused: false, stopReason: "", firstWave: 3, working: true, sites: [{ slug: "a", displayName: "A", state: "live", detail: "" }], next: { kind: "upgrade", name: "Ιατρείο Β" } },
    },
  };
  const markup = list([bulk]);
  assert.ok(markup.includes("Αναβαθμίζεται ο «Ιατρείο Β»…"));
  assert.match(markup, /<button type="button" class="cp-tray-button">Λεπτομέρειες<\/button>/);
});

test("UXF-24 re-review N3 and N6: the tray row ends a build through the tested step, and a finished bulk upgrade tells the page; the editor ignores other sites", () => {
  const root = "src/app/(control-plane)/restoria";
  const tray = readFileSync(`${root}/components/publish-tray.tsx`, "utf8");
  assert.match(tray, /updateStateIn\(trayId, "building", \(current\) => stateAfterBuildPoll\(current\.state, result\.value\)\)/, "L1: the poll ends through stateAfterBuildPoll");
  assert.match(tray, /if \(bulkRunEnded\(result\.value\)\) changed\.current\(BULK_SLUG\)/, "N3: the page is told when the run ended");
  const editor = readFileSync(`${root}/sites/[slug]/site-editor.tsx`, "utf8");
  assert.match(editor, /changedSlug !== undefined && changedSlug !== slug\) return/, "N3: another site's change is not this editor's");
});
