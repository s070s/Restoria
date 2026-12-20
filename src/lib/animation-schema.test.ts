import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { test } from "node:test";
import { Animation, ComponentAnimations, ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS, PortraitAnimation, SectionAnimation } from "@/lib/animation/schema";
import { EFFECT_OPTIONS, GROUP_EFFECTS, animationTone } from "@/lib/animation/vocabulary";
import { findDroppedKeys } from "@/lib/dropped-keys";
import { CURRENT_SCHEMA_VERSION } from "@/lib/migrations";
import { Part } from "@/lib/parts/schema";
import { ElementLayout, parseContent } from "@/lib/schema";

/*
 * RS-ANIM-02, FR-001 and FR-003: the optional `animation` setting parses, refuses the shapes the design refuses with a
 * message that names the path, is never defaulted, and adds no dropped key. The effect words come from
 * `src/lib/animation/` (a test file is scanned by Tailwind like any source, so none is spelled here that a utility could match).
 */

function issuesOf(schema: { safeParse: (value: unknown) => { success: boolean; error?: { issues: { path: PropertyKey[]; message: string }[] } } }, value: unknown): { path: string; message: string }[] {
  const result = schema.safeParse(value);
  assert.equal(result.success, false, "expected the value to be refused");
  return (result.error?.issues ?? []).map((issue) => ({ path: issue.path.join("."), message: issue.message }));
}

const [ENTER_FADE, ENTER_SLIDE] = [ENTER_EFFECTS[1], ENTER_EFFECTS[2]];
const HOVER_LIFT = HOVER_EFFECTS[1];
const HOVER_FILL = HOVER_EFFECTS[7];
const PLAY_PULSE = PLAY_EFFECTS[1];
const PLAY_FLASH = PLAY_EFFECTS[PLAY_EFFECTS.length - 1];
const FOLLOW_FADE = FOLLOW_EFFECTS[1];
const FOLLOW_PARALLAX = FOLLOW_EFFECTS[2];

test("every effect of the four groups parses with its own fields absent, and `none` is an explicit choice in each group", () => {
  for (const effect of ENTER_EFFECTS) assert.ok(Animation.safeParse({ enter: { effect } }).success, `enter ${effect}`);
  for (const effect of HOVER_EFFECTS) assert.ok(Animation.safeParse({ hover: { effect } }).success, `hover ${effect}`);
  for (const effect of PLAY_EFFECTS) assert.ok(Animation.safeParse({ play: { effect, trigger: "click" } }).success, `play ${effect}`);
  for (const effect of FOLLOW_EFFECTS) assert.ok(Animation.safeParse({ follow: { effect } }).success, `follow ${effect}`);
  for (const group of ["enter", "hover", "play", "follow"] as const) assert.equal(GROUP_EFFECTS[group][0], "none");
});

test("a full animation parses and keeps every field; nothing is defaulted", () => {
  const full = {
    enter: { effect: ENTER_SLIDE, trigger: "load", duration: 600, delay: 100, easing: "spring", distance: 40, intensity: 70, direction: "upLeft", fade: false, replay: "mirror", anchor: "center", visible: 30, items: true, stagger: 120 },
    hover: { effect: HOVER_LIFT, duration: 250, easing: { x1: 0.25, y1: 0.1, x2: 0.25, y2: 1 }, distance: 8, intensity: 40, direction: "down", tone: "primary", target: "icon", shadow: false },
    play: { effect: PLAY_PULSE, trigger: "hover", duration: 900, delay: 0, easing: "linear", intensity: 20, variant: "shrink", repeat: "infinite", target: "icon" },
    follow: { effect: FOLLOW_PARALLAX, intensity: 60, direction: "down" },
    stillOn: { phone: true },
    reducedMotion: "fade",
  };
  // lift and parallax share translate, so this one is refused as a whole; each half is checked on its own.
  assert.equal(Animation.safeParse(full).success, false);
  const { follow, ...withoutFollow } = full;
  assert.deepEqual(Animation.parse(withoutFollow), withoutFollow);
  assert.deepEqual(Animation.parse({ follow }), { follow });
  assert.deepEqual(Animation.parse({ enter: { effect: ENTER_FADE } }), { enter: { effect: ENTER_FADE } }, "no default is filled in");
});

test("an empty animation is refused; one that holds only stillOn and reducedMotion is valid (a section passes them down)", () => {
  assert.match(issuesOf(Animation, {})[0].message, /nothing in it/);
  assert.ok(SectionAnimation.safeParse({ stillOn: { tablet: true }, reducedMotion: "fade" }).success);
  assert.match(issuesOf(SectionAnimation, {})[0].message, /nothing in it/);
});

test("ranges: each field's bounds hold and the error names the path", () => {
  const cases: [unknown, string][] = [
    [{ enter: { effect: ENTER_FADE, duration: 99 } }, "enter.duration"],
    [{ enter: { effect: ENTER_FADE, duration: 3001 } }, "enter.duration"],
    [{ enter: { effect: ENTER_FADE, delay: -1 } }, "enter.delay"],
    [{ enter: { effect: ENTER_SLIDE, distance: 201 } }, "enter.distance"],
    [{ enter: { effect: ENTER_FADE, intensity: 101 } }, "enter.intensity"],
    [{ enter: { effect: ENTER_FADE, visible: 101 } }, "enter.visible"],
    [{ enter: { effect: ENTER_FADE, stagger: 301 } }, "enter.stagger"],
    [{ enter: { effect: ENTER_FADE, duration: 100.5 } }, "enter.duration"],
    [{ hover: { effect: HOVER_LIFT, duration: 1001 } }, "hover.duration"],
    [{ hover: { effect: HOVER_LIFT, distance: 41 } }, "hover.distance"],
    [{ play: { effect: PLAY_PULSE, trigger: "click", duration: 299 } }, "play.duration"],
    [{ play: { effect: PLAY_PULSE, trigger: "click", repeat: 11 } }, "play.repeat"],
    [{ play: { effect: PLAY_PULSE, trigger: "click", repeat: 0 } }, "play.repeat"],
    [{ play: { effect: PLAY_PULSE } }, "play.trigger"],
    [{ hover: { effect: HOVER_LIFT, easing: { x1: 1.5, y1: 0, x2: 0.5, y2: 1 } } }, "hover.easing"],
    [{ hover: { effect: HOVER_LIFT, easing: { x1: 0.123, y1: 0, x2: 0.5, y2: 1 } } }, "hover.easing"],
    [{ hover: { effect: HOVER_LIFT, easing: { x1: 0.5, y1: 2.5, x2: 0.5, y2: 1 } } }, "hover.easing"],
    [{ hover: { effect: "wiggle" } }, "hover.effect"],
    [{ enter: { effect: ENTER_FADE, colour: "red" } }, "enter"],
    [{ hover: { effect: HOVER_LIFT, tone: "red" } }, "hover.tone"],
  ];
  for (const [value, path] of cases) {
    const issues = issuesOf(Animation, value);
    assert.ok(issues.some((issue) => issue.path === path || issue.path.startsWith(`${path}.`)), `${JSON.stringify(value)} -> ${path}, got ${JSON.stringify(issues)}`);
  }
  assert.ok(Animation.safeParse({ hover: { effect: HOVER_LIFT, easing: { x1: 0, y1: -1, x2: 1, y2: 2 } } }).success, "the curve's outer limits are allowed");
});

test("a direction, variant or target an effect does not take is refused at its own path", () => {
  assert.ok(issuesOf(Animation, { enter: { effect: ENTER_FADE, direction: "up" } }).some((issue) => issue.path === "enter.direction"));
  assert.ok(issuesOf(Animation, { enter: { effect: "lightSpeed", direction: "up" } }).some((issue) => issue.path === "enter.direction"));
  assert.ok(Animation.safeParse({ enter: { effect: "lightSpeed", direction: "left" } }).success);
  assert.ok(issuesOf(Animation, { hover: { effect: HOVER_FILL, variant: "grow" } }).some((issue) => issue.path === "hover.variant"));
  assert.ok(Animation.safeParse({ hover: { effect: HOVER_FILL, variant: "sweepLeft" } }).success);
  assert.ok(issuesOf(Animation, { hover: { effect: "glow", target: "icon" } }).some((issue) => issue.path === "hover.target"));
  assert.ok(issuesOf(Animation, { play: { effect: PLAY_FLASH, trigger: "click", target: "icon" } }).some((issue) => issue.path === "play.target"));
  assert.ok(issuesOf(Animation, { follow: { effect: FOLLOW_FADE, direction: "up" } }).some((issue) => issue.path === "follow.direction"));
  assert.ok(Animation.safeParse({ follow: { effect: FOLLOW_PARALLAX, direction: "up" } }).success);
  // every direction, variant and target the table lists is accepted, so the schema and `EFFECT_OPTIONS` cannot drift apart
  for (const [group, effects] of Object.entries(EFFECT_OPTIONS)) {
    for (const [effect, options] of Object.entries(effects)) {
      for (const direction of options.directions ?? []) {
        const value = group === "play" ? { effect, trigger: "click", direction } : { effect, direction };
        assert.ok(Animation.safeParse({ [group]: value }).success, `${group}.${effect} direction ${direction}`);
      }
      for (const variant of options.variants ?? []) {
        const value = group === "play" ? { effect, trigger: "click", variant } : { effect, variant };
        assert.ok(Animation.safeParse({ [group]: value }).success, `${group}.${effect} variant ${variant}`);
      }
    }
  }
});

test("the shape rules that hold on any owner: infinite only on hover, stillOn never all three, no property fights", () => {
  assert.ok(issuesOf(Animation, { play: { effect: PLAY_PULSE, trigger: "load", repeat: "infinite" } }).some((issue) => issue.path === "play.repeat"));
  assert.ok(Animation.safeParse({ play: { effect: PLAY_PULSE, trigger: "hover", repeat: "infinite" } }).success);
  assert.ok(issuesOf(SectionAnimation, { stillOn: { phone: true, tablet: true, desktop: true } }).some((issue) => issue.path === "stillOn"));
  assert.ok(SectionAnimation.safeParse({ stillOn: { phone: true, tablet: true } }).success);
  // hover lift and parallax both drive translate; flash and a scroll fade both drive opacity; an entrance already fades
  assert.ok(issuesOf(Animation, { hover: { effect: HOVER_LIFT }, follow: { effect: FOLLOW_PARALLAX } }).some((issue) => issue.path === "follow"));
  assert.ok(issuesOf(Animation, { play: { effect: PLAY_FLASH, trigger: "click" }, follow: { effect: FOLLOW_FADE } }).some((issue) => issue.path === "follow"));
  assert.ok(issuesOf(Animation, { enter: { effect: ENTER_FADE }, follow: { effect: FOLLOW_FADE } }).some((issue) => issue.path === "follow"));
  assert.ok(Animation.safeParse({ enter: { effect: "none" }, follow: { effect: FOLLOW_FADE } }).success, "an entrance that is `none` fades nothing");
  assert.ok(Animation.safeParse({ hover: { effect: "scaleUp" }, follow: { effect: FOLLOW_PARALLAX } }).success);
  // a lifting effect cannot move the picture inside its frame
  assert.ok(issuesOf(Animation, { hover: { effect: HOVER_LIFT, target: "image" } }).length > 0);
  assert.ok(Animation.safeParse({ hover: { effect: "scaleUp", target: "image" } }).success);
  // the target lists are per group: a lift on the element and a pulse on its picture, or a zoom of the picture and a bob, are fine
  assert.ok(Animation.safeParse({ hover: { effect: HOVER_LIFT }, play: { effect: PLAY_PULSE, trigger: "click", target: "image" } }).success);
  assert.ok(Animation.safeParse({ hover: { effect: "scaleUp", target: "image" }, play: { effect: "bob", trigger: "click" } }).success);
  // a bob cannot move a picture: exactly one error, at play.target
  const bob = issuesOf(Animation, { play: { effect: "bob", trigger: "click", target: "image" } });
  assert.deepEqual(bob.map((issue) => issue.path), ["play.target"]);
});

test("a section's animation holds an entrance and what its elements inherit, and no hover, play or follow", () => {
  assert.ok(SectionAnimation.safeParse({ enter: { effect: ENTER_SLIDE, items: true, stagger: 90 }, stillOn: { phone: true }, reducedMotion: "fade" }).success);
  assert.equal(SectionAnimation.safeParse({ hover: { effect: HOVER_LIFT } }).success, false);
});

test("RS-ANIM-08: the doctor hero's portrait animation takes the entrance, stillOn and reducedMotion, and refuses a hover, a play or a follow naming the key", () => {
  const entrance = { enter: { effect: ENTER_SLIDE, trigger: "load", duration: 800 }, stillOn: { phone: true }, reducedMotion: "fade" };
  assert.deepEqual(PortraitAnimation.parse(entrance), entrance);
  assert.ok(PortraitAnimation.safeParse({ enter: { effect: ENTER_FADE } }).success);
  const refused = [
    ["hover", { enter: { effect: ENTER_SLIDE }, hover: { effect: HOVER_LIFT } }],
    ["play", { play: { effect: PLAY_PULSE, trigger: "click" } }],
    ["follow", { follow: { effect: FOLLOW_PARALLAX } }],
  ] as const;
  for (const [key, value] of refused) {
    const issues = issuesOf(PortraitAnimation, value);
    assert.ok(issues.some((issue) => issue.message.includes(key)), `${key}: the issue names the key: ${JSON.stringify(issues)}`);
  }
  assert.equal(PortraitAnimation.safeParse({}).success, false, "an empty animation is stored as no key");
});

test("site component kinds: hover and play on every kind, follow only on the image kind, a play only on hover or click, no target on the image and icon kinds", () => {
  assert.ok(ComponentAnimations.safeParse({ button: { hover: { effect: HOVER_LIFT, distance: 6 } }, card: { hover: { effect: "scaleUp" } }, icon: { hover: { effect: "scaleUp" } } }).success);
  assert.ok(ComponentAnimations.safeParse({ image: { follow: { effect: FOLLOW_FADE }, hover: { effect: "scaleUp" } } }).success);
  assert.ok(issuesOf(ComponentAnimations, { button: { follow: { effect: FOLLOW_FADE } } }).some((issue) => issue.path === "button.follow"));
  assert.ok(issuesOf(ComponentAnimations, { card: { play: { effect: PLAY_PULSE, trigger: "load" } } }).some((issue) => issue.path === "card.play.trigger"));
  assert.ok(ComponentAnimations.safeParse({ button: { play: { effect: PLAY_PULSE, trigger: "click" } } }).success);
  assert.ok(issuesOf(ComponentAnimations, { image: { hover: { effect: "scaleUp", target: "image" } } }).some((issue) => issue.path === "image.hover.target"));
  assert.ok(issuesOf(ComponentAnimations, { icon: { play: { effect: PLAY_PULSE, trigger: "hover", target: "icon" } } }).some((issue) => issue.path === "icon.play.target"));
  assert.ok(ComponentAnimations.safeParse({ button: { hover: { effect: HOVER_LIFT, target: "icon" } } }).success, "a button's hover may move its icon");
  assert.equal(ComponentAnimations.safeParse({ heading: { hover: { effect: HOVER_LIFT } } }).success, false, "no other kind");
  assert.equal(ComponentAnimations.safeParse({ button: { enter: { effect: ENTER_FADE } } }).success, false, "a kind has no entrance");
});

test("the keys sit on the schema's attach points: freeform layout, the eleven visible part kinds, a section and the theme", () => {
  const lift = { hover: { effect: HOVER_LIFT } };
  assert.deepEqual(ElementLayout.parse({ animation: lift }).animation, lift);
  assert.equal(Object.hasOwn(ElementLayout.parse({}), "animation"), false, "an element that sets none stays without the key");
  assert.equal(ElementLayout.safeParse({ animation: { hover: { effect: "wiggle" } } }).success, false);

  const kinds: Record<string, Record<string, unknown>> = {
    box: {},
    text: { props: { text: "x" } },
    rich: { props: { text: "x" } },
    image: { props: { src: "content/media/a.jpg", decorative: true } },
    button: { props: { label: "x", target: { type: "link", href: "/a" } } },
    icon: { props: { icon: "lucide:star" } },
    list: { props: { source: "own" } },
    video: { props: { url: "https://www.youtube.com/watch?v=abcdefghijk" } },
    map: {},
    form: { props: { formId: "contact" } },
    divider: {},
  };
  for (const [kind, extra] of Object.entries(kinds)) {
    const part = { id: "p", kind, ...extra, style: { animation: lift } };
    const parsed = Part.safeParse(part);
    assert.ok(parsed.success, `${kind}: ${JSON.stringify(parsed.error?.issues)}`);
    assert.deepEqual((parsed.data as { style?: { animation?: unknown } }).style?.animation, lift, kind);
    assert.equal(Part.safeParse({ id: "p", kind, ...extra, style: { animation: { hover: { effect: "wiggle" } } } }).success, false, `${kind}: a bad value is refused`);
  }
  assert.equal(Part.safeParse({ id: "s", kind: "spacer", props: { height: "m" }, style: { animation: lift } }).success, false, "a spacer draws nothing: no animation");
  assert.equal(Part.safeParse({ id: "u", kind: "use", props: { component: "c" }, style: { animation: lift } }).success, false, "a use part's own parts carry theirs");
  // the old keys stay valid beside it
  assert.ok(Part.safeParse({ id: "b", kind: "box", style: { hover: "lift", reveal: "fade-in" } }).success);
});

/** The doctor example with an animation on every attach point the schema parses. */
function documentWithAnimations() {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const lift = { hover: { effect: HOVER_LIFT } };
  raw.theme.motion = { level: "calm", components: { button: lift, image: { follow: { effect: FOLLOW_FADE } } } };
  raw.pages[0].sections[0].animation = { enter: { effect: ENTER_FADE }, stillOn: { phone: true }, reducedMotion: "fade" };
  raw.pages[0].sections.push({ type: "parts", props: { partsVersion: 1, root: { id: "root", kind: "box", style: { animation: lift }, children: [{ id: "t", kind: "text", props: { text: "x" }, style: { animation: lift } }] } } });
  raw.pages[0].sections.push({ type: "freeform", props: { elements: [{ id: "e", type: "text", props: { text: "x" }, layout: { animation: lift } }] } });
  return raw;
}

test("FR-003: a document carrying each new key parses, keeps them and reports no dropped key; the schema version stays 2", () => {
  assert.equal(CURRENT_SCHEMA_VERSION, 2);
  const raw = documentWithAnimations();
  const parsed = parseContent(raw);
  assert.equal(parsed.schemaVersion, 2);
  assert.deepEqual(findDroppedKeys(raw, parsed, { ignore: ["contact.hours[].times"] }), []);
  assert.deepEqual(parsed.pages[0].sections[0] && "animation" in parsed.pages[0].sections[0] ? parsed.pages[0].sections[0].animation : null, raw.pages[0].sections[0].animation);
  assert.deepEqual(parsed.theme.motion?.components, raw.theme.motion.components);
});

test("a document with a bad animation is refused as a whole, naming where it is", () => {
  const raw = documentWithAnimations();
  raw.pages[0].sections[0].animation = { enter: { effect: ENTER_FADE, duration: 5 } };
  assert.throws(() => parseContent(raw), /duration/);
  const second = documentWithAnimations();
  second.theme.motion.components.button.follow = { effect: FOLLOW_FADE };
  assert.throws(() => parseContent(second), /follow/);
});

test("a document that sets no animation parses without any new key", () => {
  const raw = JSON.parse(readFileSync(resolve(process.cwd(), "content/examples/doctor.content.json"), "utf8"));
  const parsed = parseContent(raw);
  assert.ok(!JSON.stringify(parsed).includes('"animation"'));
  assert.ok(!JSON.stringify(parsed).includes('"components"'));
  assert.deepEqual(findDroppedKeys(raw, parsed, { ignore: ["contact.hours[].times"] }), []);
});

test("vocabulary: every effect the schema lists has a tone; a calm effect with all fields absent is calm at every site level, within 48 px entering and 8 px lifting", () => {
  for (const level of [null, "off", "calm", "lively"] as const) {
    for (const [group, effects] of Object.entries(EFFECT_OPTIONS)) {
      for (const [effect, options] of Object.entries(effects)) {
        const value = group === "play" ? { effect, trigger: "click" } : { effect };
        const tone = animationTone({ [group]: value } as Parameters<typeof animationTone>[0], level);
        assert.equal(tone, options.tone, `${group}.${effect} at level ${level}`);
      }
    }
  }
  const only = (group: "enter" | "hover" | "play", value: object) => animationTone({ [group]: value } as Parameters<typeof animationTone>[0]);
  assert.equal(only("enter", { effect: "slide", distance: 49 }), "playful");
  assert.equal(only("enter", { effect: "slide", distance: 48 }), "calm");
  assert.equal(only("enter", { effect: "zoomIn", intensity: 51 }), "playful");
  assert.equal(only("enter", { effect: "zoomIn", easing: "spring" }), "playful");
  assert.equal(only("hover", { effect: "lift", distance: 9 }), "playful");
  assert.equal(only("hover", { effect: "scaleUp", intensity: 80 }), "playful");
  assert.equal(only("play", { effect: "pulse", trigger: "hover", repeat: "infinite" }), "playful");
  assert.equal(only("play", { effect: "pop", trigger: "click", intensity: 60 }), "playful");
  assert.equal(animationTone({ enter: { effect: "fade" }, play: { effect: "flash", trigger: "click" } }), "flashing");
  assert.equal(animationTone({ enter: { effect: "fade" }, hover: { effect: "rotateTo" } }), "playful");
});
