import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { parseContent, type Content } from "@/lib/schema";
import { createServiceSlugSets } from "@/lib/service-form";
import {
  createPublishTracker,
  isFinishedPublish,
  ownRunning,
  ownsPublishedRevision,
  readAfterOperation,
  refreshThenMarkStart,
} from "./publish-finished";
import { PUBLISH_OPERATIONS, type OperationDone } from "../publish/types";
import { OperationDoneScreen } from "../components/publish-operation-dialog";

const done = (operation: OperationDone["operation"], extra: Partial<OperationDone> = {}): OperationDone => ({
  operation,
  slug: "dr-a",
  steps: [],
  warnings: [],
  url: null,
  ...extra,
});

// The example doctor site, as the editor's services sets see it (moved from practice-form.test.ts: site-repo files never
// import the control plane).
const EXAMPLE = parseContent(JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8")));
assert.ok(EXAMPLE.vertical === "doctor" && EXAMPLE.practice.services.length > 0, "the example has services");
/** The example with one more service at `slug`: a saved document that a publish could send. */
const withService = (slug: string): Content =>
  ({ ...EXAMPLE, practice: { ...EXAMPLE.practice, services: [...EXAMPLE.practice.services, { ...EXAMPLE.practice.services[0], slug }] } }) as Content;

test("REGRESSION2-03: a publish and a first publish finish a publish; nothing else does", () => {
  const publishing = PUBLISH_OPERATIONS.filter((operation) => isFinishedPublish(done(operation), "dr-a"));
  assert.deepEqual(publishing, ["provision", "publish"]);
  assert.equal(isFinishedPublish(undefined, "dr-a"), false, "a change with no finished operation (settings saved) is no publish");
});

test("REGRESSION2-03: «Λήψη αλλαγών» publishes nothing", () => {
  assert.equal(isFinishedPublish(done("publish", { imported: true }), "dr-a"), false);
});

test("REGRESSION2-03: another site's finished publish is none of this editor's", () => {
  assert.equal(isFinishedPublish(done("publish", { slug: "dr-b" }), "dr-a"), false);
});

test("REGRESSION2-03: the tray's «Νέα κατασκευή» rebuilds the published version and publishes nothing new", () => {
  assert.equal(isFinishedPublish(done("publish", { rebuilt: true }), "dr-a"), false);
});

test("REGRESSION2-03: a first publish that stopped for the Owner put no page online; a finished one did", () => {
  const stopped = [{ id: "P1", title: "Αποθετήριο", state: "done" as const }, { id: "P2", title: "Λογαριασμός", state: "needs_you" as const }];
  assert.equal(isFinishedPublish(done("provision", { steps: stopped }), "dr-a"), false);
  assert.equal(isFinishedPublish(done("provision", { steps: [stopped[0]] }), "dr-a"), true);
});

test("REGRESSION2-03: a published revision that changes unseen is a publish from another tab; the tracker tells its listeners", () => {
  const tracker = createPublishTracker(3);
  const told: string[] = [];
  const stop = tracker.listen((source) => told.push(source));
  assert.equal(tracker.sawRevision(3), false, "the same revision is nothing new");
  assert.equal(tracker.sawRevision(null), false, "an unpublished site is no publish");
  assert.equal(tracker.sawRevision(5), true, "a newer published revision is a publish elsewhere");
  assert.equal(tracker.sawRevision(5), false, "and is told once");
  tracker.notify("elsewhere");
  tracker.notify("own");
  stop();
  tracker.notify("own");
  assert.deepEqual(told, ["elsewhere", "own"], "each listener hears who published; a stopped one hears nothing");
});

test("RES-CPE-01: a publish from another tab seen by a read that does not tell is still told once by the next read that does", () => {
  const tracker = createPublishTracker(3);
  const told: string[] = [];
  tracker.listen((source) => told.push(source));
  assert.equal(tracker.observe(5, { tell: false, own: false }), false, "a quiet read tells nobody");
  assert.deepEqual(told, []);
  assert.equal(tracker.observe(5, { tell: true, own: false }), true, "the next telling read owes the publish elsewhere");
  assert.equal(tracker.observe(5, { tell: true, own: false }), false, "and tells it once");
  assert.deepEqual(told, ["elsewhere"]);
});

test("RES-CPE-01: a telling read tells a changed revision at once; an unchanged or unpublished one is nothing", () => {
  const tracker = createPublishTracker(3);
  const told: string[] = [];
  tracker.listen((source) => told.push(source));
  assert.equal(tracker.observe(3, { tell: true, own: false }), false);
  assert.equal(tracker.observe(null, { tell: true, own: false }), false);
  assert.equal(tracker.observe(4, { tell: true, own: false }), true);
  assert.deepEqual(told, ["elsewhere"]);
});

test("RES-CPE-01: this editor's own publish, running or finished, is never told as elsewhere, and clears what a quiet read kept", () => {
  const tracker = createPublishTracker(3);
  const told: string[] = [];
  tracker.listen((source) => told.push(source));
  assert.equal(tracker.observe(4, { tell: true, own: true }), false, "the server records the revision before the running publish reports back");
  assert.equal(tracker.observe(5, { tell: false, own: false }), false);
  assert.equal(tracker.observe(6, { tell: true, own: true }), false, "the finished own publish");
  assert.equal(tracker.observe(6, { tell: true, own: false }), false, "nothing is left to tell afterwards");
  assert.deepEqual(told, []);
});


test("RES-CPE-02: a first publish stopped at a step for the Owner, and «Λήψη αλλαγών», write the revision: both are this editor's own", () => {
  const stopped = [{ id: "P2", title: "Λογαριασμός", state: "needs_you" as const }];
  assert.equal(ownsPublishedRevision(done("provision", { steps: stopped }), "dr-a"), true, "pages were pushed before the stop");
  assert.equal(ownsPublishedRevision(done("publish", { imported: true }), "dr-a"), true);
  assert.equal(ownsPublishedRevision(done("publish"), "dr-a"), true, "a finished publish");
});

test("RES3-01: the tray's «Νέα κατασκευή» writes no revision, so a publish from another tab seen after it is told as elsewhere once", () => {
  assert.equal(ownsPublishedRevision(done("publish", { rebuilt: true }), "dr-a"), false);
  const tracker = createPublishTracker(5);
  const told: string[] = [];
  tracker.listen((source) => told.push(source));
  assert.equal(tracker.observe(6, readAfterOperation(done("publish", { rebuilt: true }), "dr-a")), true);
  assert.equal(tracker.observe(6, readAfterOperation(done("status"), "dr-a")), false, "told once");
  assert.deepEqual(told, ["elsewhere"]);
});

test("RES-CPE-02: a status, rollback, offline, upgrade, domain or invite of this site, and any operation of another site, are not its own publish", () => {
  for (const operation of PUBLISH_OPERATIONS.filter((name) => name !== "publish" && name !== "provision")) {
    assert.equal(ownsPublishedRevision(done(operation), "dr-a"), false, operation);
  }
  assert.equal(ownsPublishedRevision(done("publish", { slug: "dr-b" }), "dr-a"), false);
  assert.equal(ownsPublishedRevision(undefined, "dr-a"), false, "settings saved: no operation");
});

test("RES-CPE-01: the read after an operation always tells, and says whether the revision is its own", () => {
  assert.deepEqual(readAfterOperation(undefined, "dr-a"), { tell: true, own: false });
  assert.deepEqual(readAfterOperation(done("publish"), "dr-a"), { tell: true, own: true });
  assert.deepEqual(readAfterOperation(done("publish", { imported: true }), "dr-a"), { tell: true, own: true });
  assert.deepEqual(readAfterOperation(done("rollback"), "dr-a"), { tell: true, own: false });
});

test("RES-CPE-01: only this site's running publish in the tray makes the revision a read sees its own", () => {
  const tray = (slug: string, phase: string) => ({ site: { slug }, state: { phase } });
  assert.equal(ownRunning(tray("dr-a", "running"), "dr-a"), true);
  assert.equal(ownRunning(tray("dr-a", "done"), "dr-a"), false, "a finished one was reported by its own flow");
  assert.equal(ownRunning(tray("dr-b", "running"), "dr-a"), false, "another site's");
  assert.equal(ownRunning(null, "dr-a"), false);
});

test("RES-CPE-01: the publish item reads the facts before it records its start, and returns what it read", async () => {
  const order: string[] = [];
  const fresh = await refreshThenMarkStart(
    async () => {
      await Promise.resolve();
      order.push("refresh");
      return "facts";
    },
    () => order.push("markStart"),
  );
  assert.deepEqual(order, ["refresh", "markStart"]);
  assert.equal(fresh, "facts");
});

test("REGRESSION2-03: the sets learn of a finished publish only: a save tells nothing, a publish from this editor or from another tab does", () => {
  const sets = createServiceSlugSets(EXAMPLE);
  const saved = withService;
  // The editor's wiring: the tracker's listener is what the shell hands to `rememberPublished` with the saved document.
  let savedNow = saved("autosaved");
  const tracker = createPublishTracker(3);
  tracker.listen((source) => sets.rememberPublished(savedNow, source));
  // An autosave tells nobody; the page read the same revision again.
  tracker.observe(3, { tell: true, own: false });
  assert.ok(!sets.followedServiceSlugs.has("autosaved") && !sets.warnedServiceSlugs.has("autosaved"), "a save is no publish");
  // A publish from another tab: the revision moved, the saved document is frozen as it is.
  savedNow = saved("other-tab");
  tracker.observe(5, { tell: true, own: false });
  assert.ok(sets.followedServiceSlugs.has("other-tab") && sets.warnedServiceSlugs.has("other-tab"));
  // This editor's own finished publish: its start copy is frozen, not the autosaves made while it ran.
  sets.publishStarted(saved("sent"));
  savedNow = saved("typed-meanwhile");
  tracker.notify("own");
  assert.ok(sets.followedServiceSlugs.has("sent"));
  assert.ok(!sets.followedServiceSlugs.has("typed-meanwhile"));
});

test("RS-UI-E13-e: the end screen says «Έγινε: …», then the live address, the warnings, the steps folded away and the buttons", () => {
  const screen = createElement(OperationDoneScreen, {
    done: done("publish", { url: "https://dr-a.gr", warnings: ["Μια προειδοποίηση."] }),
    title: "Δημοσίευση…",
    settings: createElement("button", null, "S"),
    actions: createElement("button", null, "A"),
  });
  const markup = renderToStaticMarkup(screen);
  assert.match(markup, /<p class="cp-done-title"><svg [^>]*aria-hidden="true"[\s\S]*?<\/svg> (?:<!-- -->)?Έγινε: Δημοσίευση<\/p>/);
  const order = ["cp-done-title", "Διεύθυνση:", "https://dr-a.gr", "Σημειώσεις (1)", "Μια προειδοποίηση.", '<details class="cp-done-steps"><summary>Βήματα</summary>', "<button>S</button>", "<button>A</button>"];
  const places = order.map((part) => markup.indexOf(part));
  assert.ok(places.every((place, index) => place >= 0 && (index === 0 || place > places[index - 1])), JSON.stringify(places));
  assert.ok(!markup.includes("role=\"status\""), "no live region of its own");
});

test("the end screen folds its warnings under one closed «Σημειώσεις (N)»; no warning, no fold", () => {
  const draw = (warnings: string[]) =>
    renderToStaticMarkup(createElement(OperationDoneScreen, { done: done("publish", { url: "https://dr-a.gr", warnings }), title: "Δημοσίευση…", settings: null, actions: null }));
  const folded = draw(["Α.", "Β.", "Γ."]);
  assert.ok(folded.includes('<details class="cp-done-steps"><summary>Σημειώσεις (3)</summary><ul class="cp-sentences"><li>Α.</li><li>Β.</li><li>Γ.</li></ul></details>'), folded);
  assert.ok(!/<details[^>]* open/.test(folded), "closed");
  assert.ok(!draw([]).includes("Σημειώσεις"), "nothing to fold");
});
