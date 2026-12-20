import assert from "node:assert/strict";
import { test } from "node:test";
import { errorSentence, LOCAL_ERROR_CODES, LOCAL_SENTENCES } from "@/lib/publish-status";
import { SiteError } from "../lib/site-error";
import { siteErrorResponse } from "../lib/route-guards";
import { publishError } from "./errors";
import { isConfirmedExecution, makePlan, planHash } from "./plan";
import {
  PUBLISH_BADGE_LABELS,
  PUBLISH_BADGES,
  PUBLISH_ERROR_CODES,
  PUBLISH_ERROR_STATUS,
  STEP_STATE_LABELS,
  STEP_STATES,
  type StepReport,
} from "./types";

/** The publishing contracts (plan 35 WP0): codes, sentences, statuses, labels, and the dry-run/confirm flow. */

test("every publishing code is a local code with its own Greek sentence and a status", () => {
  for (const code of PUBLISH_ERROR_CODES) {
    assert.ok((LOCAL_ERROR_CODES as readonly string[]).includes(code), code);
    assert.equal(errorSentence(code), LOCAL_SENTENCES[code]);
    assert.ok([409, 422, 502].includes(PUBLISH_ERROR_STATUS[code]), code);
  }
  const others = new Set(LOCAL_ERROR_CODES.filter((code) => !(PUBLISH_ERROR_CODES as readonly string[]).includes(code)).map((code) => LOCAL_SENTENCES[code]));
  const own = PUBLISH_ERROR_CODES.map((code) => LOCAL_SENTENCES[code]);
  assert.equal(new Set(own).size, own.length, "each publishing code has a sentence of its own");
  assert.ok(own.every((sentence) => !others.has(sentence)));
});

test("engine_dirty says what to do, not only what is wrong", () => {
  // UXF2-B5-E (B5-10): the Owner is not asked to commit or undo changes; the technician is (the command is in `technician`).
  assert.match(LOCAL_SENTENCES.engine_dirty, /Ζητήστε από τον τεχνικό σας να τον τακτοποιήσει και δοκιμάστε ξανά.$/);
});

test("publishError is a SiteError the routes answer like any other: code, status, the Greek sentence, redacted details", async () => {
  const err = publishError("busy", { slug: "dr-a" });
  assert.ok(err instanceof SiteError);
  const response = siteErrorResponse(err);
  assert.equal(response.status, 409);
  assert.deepEqual(await response.json(), { slug: "dr-a", error: "busy", message: LOCAL_SENTENCES.busy });
  assert.equal(publishError("remote_changed", {}, "Ειδική πρόταση.").message, "Ειδική πρόταση.");
});

test("the DESIGN §2/§3 labels are verbatim and cover every state and badge", () => {
  assert.deepEqual(Object.keys(STEP_STATE_LABELS).sort(), [...STEP_STATES].sort());
  assert.equal(STEP_STATE_LABELS.exists, "υπάρχει ήδη");
  assert.equal(STEP_STATE_LABELS.will_create, "θα δημιουργηθεί");
  assert.equal(STEP_STATE_LABELS.needs_you, "χρειάζεται εσάς");
  assert.deepEqual(Object.keys(PUBLISH_BADGE_LABELS).sort(), [...PUBLISH_BADGES].sort());
  assert.deepEqual(Object.values(PUBLISH_BADGE_LABELS), [
    "Μόνο στον υπολογιστή",
    "Δημοσιευμένος",
    "Κατασκευάζεται…",
    "Αποτυχία δημοσίευσης",
    "Κρυφός από το κοινό",
    "Μη δημοσιευμένες αλλαγές",
    "Δημοσιευμένη παλαιότερη έκδοση",
  ]);
});

const STEPS: StepReport[] = [
  { id: "P1", title: "Υποτομέας workers.dev", state: "exists", detail: "dr-a.workers.dev" },
  { id: "P2", title: "Χώρος KV", state: "will_create", detail: "dr-a-draft" },
];

test("planHash is stable for the same plan and changes with any shown step state, detail or warning", () => {
  const hash = planHash("provision", "dr-a", STEPS);
  assert.equal(planHash("provision", "dr-a", STEPS.map((step) => ({ ...step }))), hash);
  assert.notEqual(planHash("provision", "dr-a", [STEPS[0], { ...STEPS[1], state: "exists" }]), hash);
  assert.notEqual(planHash("provision", "dr-a", [STEPS[0], { ...STEPS[1], detail: "other" }]), hash);
  assert.notEqual(planHash("provision", "dr-b", STEPS), hash);
  assert.notEqual(planHash("publish", "dr-a", STEPS), hash);
  assert.notEqual(planHash("provision", "dr-a", STEPS, ["Προειδοποίηση."]), hash);
  assert.notEqual(planHash("provision", "dr-a", STEPS, ["Προειδοποίηση."]), planHash("provision", "dr-a", STEPS, ["Άλλη."]));
});

test("a test publish is part of the plan: same steps and warnings, another hash, and the plan says so", () => {
  const normal = makePlan("publish", "dr-a", STEPS, ["Προειδοποίηση."]);
  const testPlan = makePlan("publish", "dr-a", STEPS, ["Προειδοποίηση."], true);
  assert.notEqual(testPlan.planHash, normal.planHash);
  assert.equal(testPlan.planHash, planHash("publish", "dr-a", STEPS, ["Προειδοποίηση."], true));
  assert.equal(normal.planHash, planHash("publish", "dr-a", STEPS, ["Προειδοποίηση."], false), "a normal plan hashes as before");
  assert.equal(testPlan.test, true);
  assert.equal("test" in normal, false);
  assert.throws(() => isConfirmedExecution({ confirm: true, planHash: normal.planHash }, testPlan), (err: unknown) => err instanceof SiteError && err.code === "plan_changed");
});

test("a dry run is never an execution; a confirmation runs only the plan it names, else plan_changed with the new plan", () => {
  const plan = makePlan("provision", "dr-a", STEPS, ["Προειδοποίηση."]);
  assert.equal(plan.planHash, planHash("provision", "dr-a", STEPS, ["Προειδοποίηση."]));
  assert.equal(isConfirmedExecution({}, plan), false);
  assert.equal(isConfirmedExecution({ confirm: false, planHash: plan.planHash }, plan), false);
  assert.equal(isConfirmedExecution({ confirm: true, planHash: plan.planHash }, plan), true);
  for (const request of [{ confirm: true }, { confirm: true, planHash: "stale" }]) {
    assert.throws(
      () => isConfirmedExecution(request, plan),
      (err: unknown) => err instanceof SiteError && err.code === "plan_changed" && (err.details.plan as { planHash: string }).planHash === plan.planHash,
    );
  }
});

test("a plan with a destructive step runs only with the site's slug typed; other plans never need it", () => {
  const destructive = makePlan("offline", "dr-a", [{ id: "O1", title: "Αποσύνδεση τομέα", state: "will_create", destructive: true }]);
  const confirmed = { confirm: true, planHash: destructive.planHash };
  const refusedTyping = (err: unknown) =>
    err instanceof SiteError && err.code === "invalid_request" && err.details.field === "typedConfirmation" && err.message.includes("dr-a");
  assert.throws(() => isConfirmedExecution(confirmed, destructive), refusedTyping, "no typed text");
  assert.throws(() => isConfirmedExecution({ ...confirmed, typedConfirmation: "dr-b" }, destructive), refusedTyping, "wrong text");
  assert.throws(() => isConfirmedExecution({ ...confirmed, typedConfirmation: "" }, destructive), refusedTyping, "empty text");
  assert.equal(isConfirmedExecution({ ...confirmed, typedConfirmation: "dr-a" }, destructive), true);
  assert.equal(isConfirmedExecution({ ...confirmed, typedConfirmation: " dr-a " }, destructive), true, "spaces around are forgiven");
  assert.equal(isConfirmedExecution({ typedConfirmation: "dr-a" }, destructive), false, "still only a dry run without confirm");

  const harmless = makePlan("publish", "dr-a", [{ id: "U1", title: "Δημοσίευση", state: "will_create" }]);
  assert.equal(isConfirmedExecution({ confirm: true, planHash: harmless.planHash }, harmless), true);
});
