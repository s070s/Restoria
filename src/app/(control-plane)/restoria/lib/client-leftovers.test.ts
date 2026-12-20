import assert from "node:assert/strict";
import { test } from "node:test";
import { UndoHistory, type UndoTimers } from "@/app/admin/undo-stack";
import { applyClientPreset, parseClientPreset, UNFILLED_LABELS } from "./client-preset";
import { clearableParts, siteLeftovers } from "./client-leftovers";
import { applyExampleClear } from "./missing-copy";
import { checkedContent, exampleSeed } from "./site-seeds";

/**
 * UXF-12: «Άδειασμα όλων»: the example's CV, credentials, expertise, insurance funds and listing links of a site made
 * from a client file, emptied as one step. The producer (`clearableParts`, what the «Τι λείπει» route reads) goes into
 * the consumer (`applyExampleClear`, what the editor applies) and the editor's own history (`UndoHistory`).
 */

const ENGINE = process.cwd();
const exampleDoctor = () => exampleSeed("doctor", ENGINE).content;

/** A wizard site: a doctor with a name and a specialty only, so every list of the example is still there (`keepExampleContent`: its links too). */
function wizardSite(keepExampleContent = false) {
  const parsed = parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { name: "Δρ. Σοφία Ρεβιού", specialty: "Αναισθησιολόγος" } });
  assert.ok(parsed.ok, JSON.stringify(!parsed.ok && parsed.problems));
  const example = exampleDoctor();
  const applied = applyClientPreset(example, parsed.preset, undefined, { keepExampleContent });
  return { example, content: applied.content, unfilled: applied.unfilled };
}

const NO_TIMERS: UndoTimers = { set: () => 0, clear: () => undefined };

test("the wizard site offers its example CV, credentials, expertise and insurance, each as a whole part; the links too while the example keeps them", () => {
  const { example, content, unfilled } = wizardSite();
  const parts = clearableParts(example, content, unfilled);
  assert.deepEqual(
    parts.map((part) => part.path.join(".")),
    ["practice.credentials", "practice.expertise", "practice.cv", "practice.insurance"],
  );
  assert.deepEqual(
    parts.map((part) => part.label),
    [UNFILLED_LABELS["practice.credentials"], UNFILLED_LABELS["practice.expertise"], UNFILLED_LABELS["practice.cv"], UNFILLED_LABELS["practice.insurance"]],
  );
  for (const part of parts) assert.notDeepEqual(part.empty, part.example, part.label);
  const kept = wizardSite(true);
  const keptParts = clearableParts(kept.example, kept.content, kept.unfilled);
  assert.deepEqual(keptParts.map((part) => part.path.join(".")).slice(-1), ["presence"]);
  assert.equal(keptParts.find((part) => part.label === UNFILLED_LABELS.links)?.empty && Object.values(keptParts.at(-1)?.empty as object).every((link) => link === null), true);
});

test("the bulk clear is one new document: the lists are empty, the links are null, the old document is unchanged, the result still parses", () => {
  const { example, content, unfilled } = wizardSite(true);
  const before = structuredClone(content);
  const { doc, cleared } = applyExampleClear(content, clearableParts(example, content, unfilled));
  assert.equal(cleared.length, 5);
  assert.deepEqual(content, before, "the editor's document is never changed in place (undo needs it)");
  const next = doc as Record<string, any>;
  assert.deepEqual(next.practice.credentials, []);
  assert.deepEqual(next.practice.insurance, []);
  assert.deepEqual(next.practice.cv.education, []);
  assert.equal(next.presence.google, null);
  assert.equal(next.practice.doctorName.el, "Δρ. Σοφία Ρεβιού", "nothing else is touched");
  assert.doesNotThrow(() => checkedContent(next, "the emptied wizard site"));
  // The rows are gone from the next reading.
  assert.deepEqual(clearableParts(example, doc, unfilled), []);
});

test("the bulk clear is one undo step: undo brings every part back, redo empties them again", () => {
  const { example, content, unfilled } = wizardSite(true);
  const history = new UndoHistory<unknown>(content, () => undefined, NO_TIMERS);
  const { doc } = applyExampleClear(content, clearableParts(example, content, unfilled));
  history.set(doc);
  history.settleBurst();
  history.undo();
  assert.deepEqual(history.view().content, content, "one undo restores all five parts");
  assert.equal(history.view().canUndo, false, "and it was one step");
  history.redo();
  assert.deepEqual(history.view().content, doc);
});

test("a part the Owner changed from the example since the list was read is never touched", () => {
  const { example, content, unfilled } = wizardSite(true);
  const parts = clearableParts(example, content, unfilled);
  const edited = structuredClone(content) as Record<string, any>;
  edited.practice.insurance = [{ el: "Ο δικός μου φορέας", en: "My own fund" }];
  edited.presence.google = "https://g.page/my-own-office";
  const { doc, cleared } = applyExampleClear(edited, parts);
  const next = doc as Record<string, any>;
  assert.deepEqual(next.practice.insurance, [{ el: "Ο δικός μου φορέας", en: "My own fund" }]);
  assert.equal(next.presence.google, "https://g.page/my-own-office");
  assert.deepEqual(
    cleared.map((part) => part.path.join(".")),
    ["practice.credentials", "practice.expertise", "practice.cv"],
    "only what still equals the example",
  );
  assert.deepEqual(applyExampleClear(edited, []).doc, edited);
});

test("a site that keeps its own data (a drk-shaped document) is offered nothing and loses nothing", () => {
  const example = exampleDoctor();
  const own = structuredClone(example) as Record<string, any>;
  own.practice.credentials = [{ title: { el: "Δικός μου τίτλος", en: "Own title" }, year: 2001, institution: { el: "Δικό μου ίδρυμα", en: "Own institution" } }];
  own.practice.expertise = [{ el: "Δική μου εξειδίκευση", en: "Own focus" }];
  own.practice.insurance = [{ el: "Δικό μου ταμείο", en: "Own fund" }];
  own.practice.cv = { education: [], experience: [], collaborations: [], memberships: [], publications: [] };
  own.presence = { google: "https://g.page/own", googleMaps: null, doctoranytime: null, xrysosOdigos: null, vrisko: null };
  // Not made from a client file: it has no unfilled list, so nothing is offered, whatever it holds.
  assert.deepEqual(clearableParts(example, own, []), []);
  // Even when every part were listed as unfilled, a value that differs from the example's is not the example's.
  const everything = Object.keys(UNFILLED_LABELS);
  assert.deepEqual(clearableParts(example, own, everything), []);
  // And a clear built from the example changes none of it.
  const fromExample = clearableParts(example, example, everything);
  assert.ok(fromExample.length > 0);
  const result = applyExampleClear(own, fromExample);
  assert.equal(result.cleared.length, 0);
  assert.equal(result.doc, own, "the very same document comes back");
});

/** AUD-06-d-001: the hero's hidden props (a centred hero draws no kicker or portrait) are no leftover the editor can open. */
const HERO_PROPS = "pages.0.sections.0.props.";
const HIDDEN_HERO_PROPS = ["kicker", "portrait", "portraitAlt"].map((name) => HERO_PROPS + name);

function leftoverPaths(hero: "centered" | "split"): string[] {
  const { example, content, unfilled } = wizardSite();
  assert.ok(unfilled.includes("practice.portrait"), "the wizard site has no portrait of its own");
  const site = structuredClone(content) as unknown as { pages: { sections: { props: Record<string, unknown> }[] }[] };
  site.pages[0].sections[0].props.layout = hero;
  return siteLeftovers(example, site, unfilled).map((row) => row.path);
}

test("a centred hero's kicker and portrait are not listed, and the portrait row moves to the next drawn portrait", () => {
  const paths = leftoverPaths("centered");
  for (const hidden of HIDDEN_HERO_PROPS) assert.ok(!paths.some((path) => path.startsWith(hidden)), hidden);
  assert.ok(paths.includes("pages.1.sections.0.props.portrait"));
});

test("a split hero's portrait and kicker are listed again", () => {
  const paths = leftoverPaths("split");
  assert.ok(paths.includes(`${HERO_PROPS}portrait`));
  assert.ok(paths.some((path) => path.startsWith(`${HERO_PROPS}kicker`)));
  // The portrait text carries the doctor's name, which the client file replaces, so it is no example leftover either way.
  assert.ok(!paths.some((path) => path.startsWith(`${HERO_PROPS}portraitAlt`)));
});

/** AUD-09-c-004: extra spaces around an example text do not make it another text; a changed word does. */
function brandLineRowPaths(change: (brandLine: { el: string }) => void): string[] {
  const { example, content, unfilled } = wizardSite();
  assert.ok(unfilled.includes("identity.brandLine"), "the wizard site has a slogan of its own");
  const site = structuredClone(content) as unknown as { identity: { brandLine: { el: string } } };
  site.identity.brandLine = structuredClone((example as { identity: { brandLine: { el: string } } }).identity.brandLine);
  change(site.identity.brandLine);
  return siteLeftovers(example, site, unfilled).map((row) => row.path);
}

test("an example slogan with a trailing or leading space is still the example's; a changed word is not", () => {
  assert.ok(brandLineRowPaths(() => undefined).includes("identity.brandLine"));
  assert.ok(brandLineRowPaths((brandLine) => { brandLine.el += " "; }).includes("identity.brandLine"));
  assert.ok(brandLineRowPaths((brandLine) => { brandLine.el = ` ${brandLine.el}`; }).includes("identity.brandLine"));
  assert.ok(!brandLineRowPaths((brandLine) => { brandLine.el = `${brandLine.el} νέο`; }).includes("identity.brandLine"));
});
