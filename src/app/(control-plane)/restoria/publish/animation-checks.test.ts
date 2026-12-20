import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS } from "@/lib/animation/vocabulary";
import { parseContent } from "@/lib/schema";
import { updateSiteDeploy } from "../lib/sites";
import { blankContent } from "../lib/site-seeds";
import { usesAnimationKeys } from "./animation-checks";
import { CHECK_IDS, CHECK_SEVERITY, runPrePublishChecks, type CheckId, type PrePublishReport } from "./checks";
import { operationsWorkspace, provisionedSite, SLUG } from "./operations-fixture";
import type { PublishCommandRunner } from "./run-command";
import { sitePrePublishChecks } from "./site-checks";

/*
 * The animation setting's publish checks (ANIMATION-DESIGN 9.2, RS-ANIM-06): `animation_engine_too_old` blocks (the engine's strict
 * parts schema refuses the keys, so its build would fail); the five others are warnings. Each fires on its minimal bad document,
 * is silent on the good one and on a document with no animation at all.
 */

const EXAMPLE: unknown = JSON.parse(readFileSync(join(process.cwd(), "content", "examples", "doctor.content.json"), "utf8"));
const SHARE_CARD = "content/media/og-el.png";
const ANIMATION_IDS: readonly CheckId[] = ["animation_engine_too_old", "animation_flashing", "animation_long_motion", "animation_playful_medical", "animation_budget", "animation_lcp"];
const WARNING_IDS = ANIMATION_IDS.filter((id) => id !== "animation_engine_too_old");

type Doc = Record<string, any>;
type Section = Record<string, any>;

/** A finished blank site (as `checks.test.ts` builds it), so that the only findings left are the ones a test adds. */
function cleanSite(): Doc {
  const site: Doc = JSON.parse(JSON.stringify(blankContent(parseContent(EXAMPLE), "Ιατρείο Νικολάου")));
  site.pages[0].seo = {
    title: { el: "Ιατρείο Νικολάου – Παθολόγος στη Λάρισα", en: "Nikolaou Practice – Internist in Larissa" },
    description: { el: "Παθολογικό ιατρείο στο κέντρο της Λάρισας. Κλείστε ραντεβού.", en: "Internal medicine in central Larissa." },
    ogImage: SHARE_CARD,
  };
  site.pages[0].sections[0].props.trustLine = { el: "Πάνω από 20 χρόνια εμπειρίας.", en: "Over 20 years of experience." };
  site.site.footer.blurb = { el: "Παθολογικό ιατρείο στη Λάρισα.", en: "Internal medicine in Larissa." };
  return site;
}

const HOME_SECTION_COUNT = 6;

/** The clean site whose home page has `HOME_SECTION_COUNT` sections, the section at each index of `animations` carrying that animation. */
function withSectionAnimations(animations: Record<number, Record<string, unknown>>, theme: Doc = {}): Doc {
  const site = cleanSite();
  const sections: Section[] = site.pages[0].sections;
  while (sections.length < HOME_SECTION_COUNT) sections.push(JSON.parse(JSON.stringify(sections[0])));
  for (const [index, animation] of Object.entries(animations)) sections[Number(index)].animation = animation;
  site.theme = { ...site.theme, ...theme };
  return site;
}

/** A «Σύνθεση» section whose tree is a box holding `count` boxes, each with `style.animation`. */
function partsWith(count: number, animation: Record<string, unknown>): Section {
  const children = Array.from({ length: count }, (_, index) => ({ id: `item-${index}`, kind: "box", style: { animation } }));
  return { type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children } } };
}

function withParts(section: Section): Doc {
  const site = cleanSite();
  site.pages[0].sections.push(section);
  return site;
}

function report(content: unknown): PrePublishReport {
  return runPrePublishChecks({ content, mediaPaths: [SHARE_CARD], examples: [EXAMPLE], wranglerConfig: null, domain: null });
}

/** The animation ids a document gets, blocking and warning together. */
function animationIds(content: unknown, extra: { engineLacksAnimation?: boolean } = {}): CheckId[] {
  const result = runPrePublishChecks({ content, mediaPaths: [SHARE_CARD], examples: [EXAMPLE], wranglerConfig: null, domain: null, ...extra });
  return [...result.blocking, ...result.warnings].map((item) => item.id).filter((id) => ANIMATION_IDS.includes(id));
}

// The effect ids are the engine's (design decision 16): picked from its lists, never spelled here.
const [, FADE, SLIDE_EFFECT] = ENTER_EFFECTS;
const [, LIFT] = HOVER_EFFECTS;
const [, PULSE, , , , , , , , , , , FLASH] = PLAY_EFFECTS;
const [, , PARALLAX] = FOLLOW_EFFECTS;

const SLIDE = { enter: { effect: SLIDE_EFFECT, trigger: "scroll", distance: 20 } };

test("only animation_engine_too_old blocks; the five others are warnings", () => {
  for (const id of ANIMATION_IDS) assert.ok(CHECK_IDS.includes(id), id);
  assert.equal(CHECK_SEVERITY.animation_engine_too_old, "blocking");
  for (const id of WARNING_IDS) assert.equal(CHECK_SEVERITY[id], "warning", id);
});

test("a document with no animation, and one with a calm entrance, get no animation finding", () => {
  assert.deepEqual(animationIds(cleanSite()), []);
  assert.deepEqual(animationIds(withSectionAnimations({ 1: SLIDE })), []);
  assert.equal(usesAnimationKeys(cleanSite()), false);
});

test("animation_flashing: a stored flash under 500 ms warns, at the section and page that hold it; 600 ms does not", () => {
  const bad = { play: { effect: FLASH, trigger: "hover", duration: 300 } };
  const good = { play: { effect: FLASH, trigger: "hover", duration: 600 } };
  const found = report(withParts(partsWith(1, bad))).warnings.find((item) => item.id === "animation_flashing");
  assert.ok(found, "fires");
  assert.equal(found.severity, "warning");
  assert.match(found.items[0], /^Αρχική → /);
  assert.deepEqual(found.links?.[0].path.slice(0, 3), ["pages", 0, "sections"]);
  assert.ok(!animationIds(withParts(partsWith(1, good))).includes("animation_flashing"));
});

test("animation_long_motion: an automatic play over 5 s as stored warns; a shorter one and a hover play do not", () => {
  const play = (extra: Record<string, unknown>) => withParts(partsWith(1, { play: { effect: PULSE, ...extra } }));
  assert.ok(animationIds(play({ trigger: "load", duration: 3000, repeat: 2 })).includes("animation_long_motion"));
  assert.ok(animationIds(play({ trigger: "scroll", duration: 3000, repeat: 3 })).includes("animation_long_motion"));
  assert.ok(!animationIds(play({ trigger: "load", duration: 3000, repeat: 1 })).includes("animation_long_motion"));
  assert.ok(!animationIds(play({ trigger: "hover", duration: 3000, repeat: 5 })).includes("animation_long_motion"));
});

test("animation_playful_medical: a playful or flashing tone on a doctor site warns, a calm one does not", () => {
  assert.equal(cleanSite().vertical, "doctor");
  assert.ok(animationIds(withSectionAnimations({ 1: { enter: { effect: SLIDE_EFFECT, trigger: "scroll", distance: 120 } } })).includes("animation_playful_medical"));
  assert.ok(animationIds(withParts(partsWith(1, { play: { effect: FLASH, trigger: "hover", duration: 600 } }))).includes("animation_playful_medical"));
  assert.ok(animationIds(withParts(partsWith(1, { play: { effect: PULSE, trigger: "hover", repeat: "infinite" } }))).includes("animation_playful_medical"));
  assert.ok(!animationIds(withSectionAnimations({ 1: SLIDE })).includes("animation_playful_medical"));
});

test("animation_playful_medical also reads the site's component kinds, and names «Στυλ → Κίνηση»", () => {
  const playful = withSectionAnimations({}, { motion: { components: { card: { hover: { effect: LIFT, distance: 30 } } } } });
  const found = report(playful).warnings.find((item) => item.id === "animation_playful_medical");
  assert.deepEqual(found?.items, ["Στυλ → Κίνηση"]);
  const calm = withSectionAnimations({}, { motion: { components: { card: { hover: { effect: LIFT, distance: 4 } } } } });
  assert.ok(!animationIds(calm).includes("animation_playful_medical"));
});

test("animation_budget: more than 3 automatic plays, 2 parallax or 24 entrances on one page warns, naming the page", () => {
  const plays = (count: number) => withParts(partsWith(count, { play: { effect: PULSE, trigger: "load", duration: 600 } }));
  const found = report(plays(4)).warnings.find((item) => item.id === "animation_budget");
  assert.ok(found, "4 automatic plays");
  assert.match(found.items[0], /^Αρχική \(4 αυτόματες κινήσεις/);
  assert.ok(!animationIds(plays(3)).includes("animation_budget"));

  const parallax = (count: number) => withParts(partsWith(count, { follow: { effect: PARALLAX } }));
  assert.ok(animationIds(parallax(3)).includes("animation_budget"));
  assert.ok(!animationIds(parallax(2)).includes("animation_budget"));

  const entrances = (count: number) => withParts(partsWith(count, { enter: { effect: FADE, trigger: "scroll" } }));
  assert.ok(animationIds(entrances(25)).includes("animation_budget"));
  assert.ok(!animationIds(entrances(24)).includes("animation_budget"));
});

test("animation_budget: the site's image kind parallax is one site-wide item, not a count on each page", () => {
  const theme = { motion: { components: { image: { follow: { effect: PARALLAX } } } } };
  const site = withParts(partsWith(2, { follow: { effect: PARALLAX } }));
  site.theme = { ...site.theme, ...theme };
  const found = report(site).warnings.find((item) => item.id === "animation_budget");
  assert.deepEqual(found?.items, ["Παράλλαξη σε κάθε εικόνα του ιστότοπου"], "one item, and the page's own 2 are not over the budget");
  assert.deepEqual(found?.links?.[0].path, ["theme", "motion", "components"]);
  // A page with no picture is not named for it, and a kind without a parallax raises nothing.
  const lift = withSectionAnimations({}, { motion: { components: { image: { hover: { effect: LIFT, distance: 4 } } } } });
  assert.ok(!animationIds(lift).includes("animation_budget"));
});

test("the walk skips a disabled page, a hidden entry and an entry placing a pop-up, and reads a copy-mode block by its own props", () => {
  const flash = { play: { effect: FLASH, trigger: "hover", duration: 300 } };
  const disabled = cleanSite();
  const extraPage = JSON.parse(JSON.stringify(disabled.pages[0]));
  extraPage.slug = "extra-page";
  extraPage.enabled = false;
  extraPage.sections.push(partsWith(1, flash));
  disabled.pages.push(extraPage);
  assert.deepEqual(animationIds(disabled), [], "a disabled page");
  extraPage.enabled = true;
  assert.ok(animationIds(disabled).includes("animation_flashing"), "the same page enabled");

  const hidden = withParts(partsWith(1, flash));
  hidden.pages[0].sections.at(-1).hidden = true;
  assert.deepEqual(animationIds(hidden), [], "a hidden entry");

  const popup = cleanSite();
  popup.blocks = { popup: { ...partsWith(1, flash), hidden: true } };
  popup.pages[0].sections.push({ $ref: "popup" });
  assert.deepEqual(animationIds(popup), [], "an entry placing a hidden block");

  const calmBlock = { type: "parts", props: partsWith(1, SLIDE).props };
  const copy = cleanSite();
  copy.blocks = { shared: calmBlock };
  copy.pages[0].sections.push({ $ref: "shared", mode: "copy", props: partsWith(1, flash).props });
  assert.ok(animationIds(copy).includes("animation_flashing"), "the copy's own props are drawn");
  const reverse = cleanSite();
  reverse.blocks = { shared: { type: "parts", props: partsWith(1, flash).props } };
  reverse.pages[0].sections.push({ $ref: "shared", mode: "copy", props: partsWith(1, SLIDE).props });
  assert.ok(!animationIds(reverse).includes("animation_flashing"), "the block's props are not drawn under a copy");
});

test("animation_lcp looks at the first section that is drawn: a hidden first entry stays silent and the next one warns", () => {
  const load = { enter: { effect: FADE, trigger: "load" } };
  const site = withSectionAnimations({ 0: load, 1: load });
  site.pages[0].sections[0].hidden = true;
  const found = report(site).warnings.find((item) => item.id === "animation_lcp");
  assert.equal(found?.items.length, 1, "only the visible first section");
  assert.match(found?.items[0] ?? "", /^Αρχική → 2\. /);
  const second = withSectionAnimations({ 0: load, 2: load });
  second.pages[0].sections[0].hidden = true;
  assert.ok(!animationIds(second).includes("animation_lcp"), "the drawn first section has no load entrance; the one below does not count");
});

test("an animation on a video embed, a map or a list shown as a carousel is not drawn: it is neither warned about nor counted", () => {
  const flash = { play: { effect: FLASH, trigger: "load", duration: 300 } };
  const owners: Section[] = [
    { id: "map", kind: "map", style: { animation: flash } },
    { id: "video", kind: "video", props: { url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ" }, style: { animation: flash } },
    { id: "list", kind: "list", props: { source: "own", display: "carousel", items: [{ title: "Α" }] }, children: [{ id: "row", kind: "text", props: { text: "Α" } }], style: { animation: flash } },
  ];
  for (const owner of owners) {
    // One drawn box beside four undrawn owners: its flash proves the tree parsed, and no budget warning proves the four were not counted.
    const control = { id: "control", kind: "box", style: { animation: flash } };
    // Every copy gets its own ids, its children's included (a repeated id makes the document invalid).
    const copy = (index: number): Section => ({ ...owner, id: `${owner.id}-${index}`, ...(owner.children ? { children: owner.children.map((child: Section) => ({ ...child, id: `${child.id}-${index}` })) } : {}) });
    const children = [copy(0), copy(1), copy(2), copy(3), control];
    const ids = animationIds(withParts({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children } } }));
    assert.ok(ids.includes("animation_flashing"), `${owner.kind}: the tree parsed`);
    assert.ok(!ids.includes("animation_budget"), `${owner.kind}: not counted`);
  }
  // The same animation on a box is drawn, so the walk does reach this kind of tree.
  assert.ok(animationIds(withParts(partsWith(4, flash))).includes("animation_flashing"));
});

test("a part hidden on every device, and a «Σύνθεση» the site leaves off as unfinished, draw nothing: their animations are not warned about", () => {
  const flash = { play: { effect: FLASH, trigger: "hover", duration: 300 } };
  const tree = (box: Record<string, unknown>, extra: Section[] = []): Section => ({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", children: [box, ...extra] } } });
  const inner = { id: "inner", kind: "box", style: { animation: flash } };
  assert.ok(animationIds(withParts(tree({ id: "outer", kind: "box", children: [inner] }))).includes("animation_flashing"), "drawn: warns");
  // `style.hidden` is the computer's, and the tablet and phone inherit it unless they set their own.
  const hidden = { id: "outer", kind: "box", style: { hidden: true }, children: [inner] };
  assert.ok(!animationIds(withParts(tree(hidden))).includes("animation_flashing"), "hidden everywhere: nothing inside is drawn");
  const phoneOnly = { id: "outer", kind: "box", style: { hidden: true }, phone: { hidden: false }, children: [inner] };
  assert.ok(animationIds(withParts(tree(phoneOnly))).includes("animation_flashing"), "shown on one device: still drawn");
  const unfinished = { id: "photo", kind: "image", props: { src: "content/media/a.webp", alt: { el: "Ιατρείο", en: "" } } };
  assert.ok(!animationIds(withParts(tree(inner, [unfinished]))).includes("animation_flashing"), "an unfinished part leaves the whole tree off");
  const finished = { id: "photo", kind: "image", props: { src: "content/media/a.webp", decorative: true } };
  assert.ok(animationIds(withParts(tree(inner, [finished]))).includes("animation_flashing"), "the finished tree is drawn");
});

test("animation_lcp: a load entrance in a page's first section warns; a scroll one, or one further down, does not", () => {
  const load = { enter: { effect: FADE, trigger: "load" } };
  const found = report(withSectionAnimations({ 0: load })).warnings.find((item) => item.id === "animation_lcp");
  assert.ok(found, "first section");
  assert.match(found.items[0], /^Αρχική → 1\. /);
  assert.ok(!animationIds(withSectionAnimations({ 0: { enter: { effect: FADE, trigger: "scroll" } } })).includes("animation_lcp"));
  assert.ok(!animationIds(withSectionAnimations({ 0: { enter: { effect: FADE } } })).includes("animation_lcp"));
  assert.ok(!animationIds(withSectionAnimations({ 1: load })).includes("animation_lcp"));
});

test("RS-ANIM-08: the doctor hero's portraitAnimation is walked like any part's: a load entrance on the first section's portrait warns animation_lcp, a scroll one, another layout or a hover does not", () => {
  const load = { enter: { effect: FADE, trigger: "load" } };
  const heroWith = (portraitAnimation: unknown, layout = "split"): Doc => {
    const site = cleanSite();
    assert.equal(site.pages[0].sections[0].type, "doctor-hero", "the home page opens with the hero");
    site.pages[0].sections[0].props = { ...site.pages[0].sections[0].props, layout, portraitAnimation };
    return site;
  };
  const found = report(heroWith(load)).warnings.find((item) => item.id === "animation_lcp");
  assert.ok(found, "a load entrance on the first section's portrait");
  assert.match(found.items[0], /^Αρχική → 1. /);
  assert.ok(!animationIds(heroWith({ enter: { effect: FADE, trigger: "scroll" } })).includes("animation_lcp"), "a scroll entrance");
  assert.ok(!animationIds(heroWith(load, "centered")).includes("animation_lcp"), "the centred layout does not draw it");
  assert.ok(!animationIds(heroWith({ hover: { effect: LIFT } })).includes("animation_lcp"), "a value the site would not draw");
  assert.ok(!animationIds(heroWith({ enter: load.enter, hover: { effect: LIFT } })).includes("animation_lcp"), "an entrance with a hover beside it does not parse, so it is not drawn and not walked");
  const below = heroWith(load);
  const second = JSON.parse(JSON.stringify(below.pages[0].sections[0]));
  delete below.pages[0].sections[0].props.portraitAnimation;
  below.pages[0].sections.push(second);
  assert.ok(!animationIds(below).includes("animation_lcp"), "a hero further down the page");
});

test("a section or a site whose motion is off draws nothing, so nothing is said about it", () => {
  const flash = { play: { effect: FLASH, trigger: "hover", duration: 300 } };
  const off = withParts(partsWith(1, flash));
  off.pages[0].sections.at(-1).motion = "off";
  assert.deepEqual(animationIds(off), []);
  const level = withParts(partsWith(1, flash));
  level.theme = { ...level.theme, motion: { level: "off" } };
  assert.deepEqual(animationIds(level), []);
});

test("the pure check reads the engine flag only: no flag, no finding; the flag gives the blocking finding", () => {
  const site = withSectionAnimations({ 1: SLIDE });
  assert.deepEqual(animationIds(site), []);
  assert.deepEqual(animationIds(site, { engineLacksAnimation: false }), []);
  const blocked = runPrePublishChecks({ content: site, mediaPaths: [SHARE_CARD], examples: [EXAMPLE], wranglerConfig: null, domain: null, engineLacksAnimation: true });
  assert.deepEqual(blocked.blocking.map((item) => item.id), ["animation_engine_too_old"]);
  assert.equal(blocked.ok, false);
});

test("usesAnimationKeys: a section's, a part's or a freeform element's animation, or the site's component kinds", () => {
  assert.equal(usesAnimationKeys(withSectionAnimations({ 1: SLIDE })), true);
  assert.equal(usesAnimationKeys(withParts(partsWith(1, SLIDE))), true);
  assert.equal(usesAnimationKeys({ pages: [{ sections: [{ type: "freeform", props: { elements: [{ layout: { animation: SLIDE } }] } }] }] }), true);
  assert.equal(usesAnimationKeys({ blocks: { a: { type: "parts", props: { root: { style: { animation: SLIDE } } } } } }), true);
  assert.equal(usesAnimationKeys({ theme: { motion: { components: { card: {} } } } }), true);
  assert.equal(usesAnimationKeys({ theme: { motion: { level: "calm" } }, pages: [{ sections: [{ animations: "x" }] }] }), false);
  assert.equal(usesAnimationKeys(null), false);
});

// ---------------------------------------------------------------------------------------------------------
// The engine commit of the site repository

const SITE_ENGINE = "d".repeat(40);

/** The provisioned site with `animation` on its home page's first section. */
function siteWithAnimation(workspace: ReturnType<typeof operationsWorkspace>, animation: Record<string, unknown> | null, recordsEngine = true): void {
  provisionedSite(workspace);
  const file = join(workspace.sites, SLUG, "content", "content.json");
  const document = JSON.parse(readFileSync(file, "utf8"));
  if (animation) document.pages[0].sections[0].animation = animation;
  writeFileSync(file, JSON.stringify(document));
  if (recordsEngine) updateSiteDeploy(SLUG, { github: { engineSha: SITE_ENGINE } });
}

/** `git ls-tree --name-only <sha> -- src/lib/animation/schema.ts` answers `listing` with `exitCode`; every other command answers «not behind». */
function engine(listing: string, exitCode = 0, asked: string[][] = []): PublishCommandRunner {
  return async (command) => {
    asked.push([...command.args]);
    if (command.args[0] === "ls-tree" && command.args.includes("src/lib/animation/schema.ts")) return { stdout: listing, stderr: "", exitCode, timedOut: false };
    if (command.args[0] === "ls-tree") return { stdout: "present\n", stderr: "", exitCode: 0, timedOut: false };
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
}

const tooOld = (lines: readonly string[]) => lines.filter((line) => line.includes("η μηχανή του είναι παλαιότερη και η κατασκευή θα αποτύχει") && line.includes("«Κίνηση»"));

test("animation keys on an engine commit without src/lib/animation/schema.ts block the publish; a current engine publishes", async (t) => {
  siteWithAnimation(operationsWorkspace(t), SLIDE);
  const asked: string[][] = [];
  const older = await sitePrePublishChecks(SLUG, {}, engine("", 0, asked));
  assert.equal(tooOld(older.blocking).length, 1, older.blocking.join("\n"));
  assert.deepEqual(tooOld(older.warnings), []);
  assert.ok(asked.some((args) => args.join(" ") === `ls-tree --name-only ${SITE_ENGINE} -- src/lib/animation/schema.ts`), "the probe is the file of the schema");

  const current = await sitePrePublishChecks(SLUG, {}, engine("src/lib/animation/schema.ts\n"));
  assert.deepEqual(tooOld(current.blocking), []);
});

test("an unknown engine commit, a failing git, a missing record, or a document with no animation says nothing and never asks", async (t) => {
  siteWithAnimation(operationsWorkspace(t), SLIDE);
  assert.deepEqual(tooOld((await sitePrePublishChecks(SLUG, {}, engine("", 128))).blocking), [], "unknown commit");
  const throwing: PublishCommandRunner = async (command) => {
    if (command.args[0] === "ls-tree" && command.args.includes("src/lib/animation/schema.ts")) throw new Error("git is gone");
    return { stdout: "0\n", stderr: "", exitCode: 0, timedOut: false };
  };
  assert.deepEqual(tooOld((await sitePrePublishChecks(SLUG, {}, throwing)).blocking), [], "git error");
  // A push that brings the engine leaves the site on its current one.
  const asked: string[][] = [];
  assert.deepEqual(tooOld((await sitePrePublishChecks(SLUG, { bringsEngine: true }, engine("", 0, asked))).blocking), []);
  assert.ok(!asked.some((args) => args.includes("src/lib/animation/schema.ts")));
});

test("a site with no engine commit recorded is never asked", async (t) => {
  siteWithAnimation(operationsWorkspace(t), SLIDE, false);
  const asked: string[][] = [];
  assert.deepEqual(tooOld((await sitePrePublishChecks(SLUG, {}, engine("", 0, asked))).blocking), []);
  assert.ok(!asked.some((args) => args.includes("src/lib/animation/schema.ts")));
});

test("a site with no animation keys is never asked, whatever its engine", async (t) => {
  siteWithAnimation(operationsWorkspace(t), null);
  const asked: string[][] = [];
  assert.deepEqual(tooOld((await sitePrePublishChecks(SLUG, {}, engine("", 0, asked))).blocking), []);
  assert.ok(!asked.some((args) => args.includes("src/lib/animation/schema.ts")));
});
