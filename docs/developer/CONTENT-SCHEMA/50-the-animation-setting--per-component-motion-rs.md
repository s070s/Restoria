# The `animation` setting — per component motion (RS-ANIM-02)

One optional object, `animation`, that every attach point shares. Optional everywhere and **never defaulted**: a document that sets none
parses, saves, renders and builds exactly as before, and `CURRENT_SCHEMA_VERSION` stays 2 (no migration, no fixture, no key stripped:
`dropped-keys.ts` is unchanged, and `animation-schema.test.ts` checks a document carrying each key). The shape is `src/lib/animation/schema.ts`
(zod; the effect lists and what each effect takes are in `src/lib/animation/vocabulary.ts`).

| Where | Key | Groups it may hold |
|---|---|---|
| A section (an inline entry only) | `pages[].sections[].animation` | `enter`, `stillOn`, `reducedMotion` |
| A doctor hero's portrait (split layout only; the other layouts ignore it) | `pages[].sections[].props.portraitAnimation` (RS-ANIM-08; the preset draws it as the portrait wrapper part's own `style.animation`, frame and photo together, in place of the level's reveal) | `enter`, `stillOn`, `reducedMotion` |
| A freeform element | `props.elements[].layout.animation` (replaces `layout.animations`) | all four |
| A part (box, text, rich, image, button, icon, list, video, map, form, divider; a video embed, a map and a display list are not drawn, see below) | `style.animation` (replaces `style.hover` and `style.reveal`) | all four |
| The site, per component kind | `theme.motion.components.{button,card,image,icon}` | `hover`, `play` (on hover or click), `follow` (the image kind only), `stillOn`, `reducedMotion` |

```json
"animation": {
  "enter":  { "effect": "slide", "direction": "up", "distance": 40, "duration": 600, "trigger": "scroll", "items": true, "stagger": 90 },
  "hover":  { "effect": "lift", "distance": 6, "shadow": true },
  "play":   { "effect": "pulse", "trigger": "hover", "repeat": "infinite" },
  "follow": { "effect": "parallax", "intensity": 60 },
  "stillOn": { "phone": true },
  "reducedMotion": "fade"
}
```

- **Four groups, one effect each.** `enter` (on load or on scroll), `hover` (the pointer or the keyboard focus), `play` (an attention
  motion started on load, scroll, hover or click) and `follow` (scroll-linked). `effect: "none"` in a group is an explicit «not this one»; a group
  that is absent inherits. Every other field is optional and absent means «from the site's motion level, then the engine's constant».
- **Ranges** (zod): `duration` 100–3000 ms (hover 100–1000, play 300–3000), `delay` 0–3000, `distance` 0–200 px (hover 0–40), `intensity` and
  `visible` 0–100, `stagger` 0–300, `repeat` 1–10 or `"infinite"` (only with the trigger `hover`), an easing preset or `{x1,y1,x2,y2}` (x 0–1,
  y −1–2, two decimals). A `direction`, `variant` or `target` the effect does not take, `stillOn` naming all three devices, an object with nothing in
  it, and a pair that fights over one property (a lift with a parallax, a flash or an entrance with a scroll fade) are refused on parse, with the path in the message.
  The site's kinds add: `follow` only on `image`, a play only on hover or click, and no `target` on `image` and `icon` (there the element is the picture
  or the icon itself). Three timing rules are not parse errors (a load entrance over 1500 ms with its delay, a flash under 500 ms, an automatic play over 5 s):
  `animationProblems` (`src/lib/animation/checks.ts`) reports them: the server cuts an automatic play to 5 s; the flash clamp is CSS (RS-ANIM-04); the load rule is an editor clamp and a publish warning.
  **Publish** (`publish/animation-checks.ts`, `checks.ts`): `animation_flashing`, `animation_long_motion`, `animation_lcp` (a load entrance in a page's first section), `animation_playful_medical` (a playful or flashing tone on a doctor site), `animation_budget` (per page: over 3 automatic plays, 2 parallax or 24 entrances) are warnings; `animation_engine_too_old` blocks, because an engine without `src/lib/animation/schema.ts` refuses the keys (`docs/owner/MOTION-AUDIT/` §6 lists them).
  **Not drawn:** a stored animation on a video embed, a map, or a list shown as a carousel, accordion, gallery or tabs is not written (their element is a facade or a client island, not a plain element); `animationProblems` warns `not_drawn` for those owners. A video file, a text, a rich text, a form, a divider, a box and a grid or stack list take it.
- **Old presets.** `layout.animations`, `style.hover` and `style.reveal` stay valid and draw exactly as before. When `animation` is present on the same
  owner the old keys are ignored, and a value that equals an old preset field for field (`fromLegacy` / `toLegacy`, `src/lib/animation/legacy.ts`) is drawn as
  that preset, so its bytes do not change. The editor (RS-ANIM-05) writes `animation` and deletes the old key only when the Owner changes the element.
- **The server writes the result** (`src/lib/animation/resolve.ts`): `data-ra-*` attributes and `--ra-*` custom properties on the element's own tag, only
  the values that are set. `data-ra-enter`, `data-ra-enter-on` (`load`), `data-ra-replay`, `data-ra-anchor`, `data-ra-items`, `data-ra-hover` (+ `-target`, `-variant`,
  `-shadow`), `data-ra-play` (+ `-on`, `-target`, `-variant`), `data-ra-follow`, `data-ra-still` (the devices in the order phone tablet desktop), `data-ra-rm` (`fade`),
  `data-ra-tone`, `data-ra-trigger="host"`, a bare `data-ra-host` and, on a section's wrapper, `data-ra-scope="section"`; and `--ra-enter-dur`, `-delay`, `-ease`,
  `-x`, `-y`, `-o`, `-i`, `--ra-visible`, `--ra-stagger`, `--ra-hover-dur`, `-ease`, `-x`, `-y`, `-i`, `--ra-play-dur`, `-delay`, `-ease`, `-i`, `-n`, `--ra-follow-i`.
  `data-ra-state` is never written by the server. A downward `bob` or parallax is a negative `-i`; a `flip`'s axis is `data-ra-enter-dir`. The stylesheet that
  reads them (`animationStyleSheet`, `src/lib/animation/css.ts`) and the two client scripts (`animation-runtime-core.ts`, `animation-runtime-play.ts`) draw them; `docs/owner/MOTION-AUDIT/` §6 says how.
- **A section's own entrance** sits on a `<div class="contents">` around the section (the `MotionOffScope` pattern) with its attributes and `data-ra-scope="section"`;
  the wrapper has no box, so the runtime moves its element children. The editor's preview slot carries the same attributes. A section with `motion: "off"` draws no `data-ra-*` at all.
- **A section's `stillOn` and `reducedMotion`** are copied into every element inside that gets attributes. `renderSection` hands them to the section component
  as `SectionComponentProps.section` (`{ off?, stillOn?, reducedMotion? }`) only when the section is off (`motion: "off"`) or sets those two; entries pass them on as the `section` prop and
  `PartsData.section`. An element's value equal to an old preset is then drawn with attributes, not through `toLegacy`, so the section's rule reaches it.
- **Site kinds** (`theme.motion.components`) are never a CSS selector: each drawing point of the design's table decides its element's kind and merges the kind into the
  element's own attributes. `componentDefaults(theme)` (`src/lib/animation/components.ts`) returns `undefined` when nothing is set, and then no prop, no `PartsData` key and no
  attribute is added. Every section component that draws a preset takes optional `components` and `section` props (set by its registry entry through `motionProps`,
  each key only when set); `social-links`, the service page (`ServiceDetailProps.components`) and the blog pages take `components`. The merge, per element: an own group replaces the
  kind's group of the same name (`none` included); an image or icon of a kind gets its hover and play only inside a pressable host (a button, a clickable box, a card link: bare `data-ra-host`,
  nearest host only) that does not already move it, and its `follow` only when lazy; a site group that clashes with another group is dropped with a warning; `stillOn` / `reducedMotion` are the
  element's own, else the kind's when every group came from the kind, else the section's.
- **`withMotionLevel(theme, null)`** («Όπως πριν») removes only `theme.motion.level`, and `theme.motion` itself only when nothing else is left, so it never wipes `components`.
- **Editor labels.** Every new schema leaf has a Greek label and description in `src/lib/editor-labels.el.ts` (`pages.sections.animation.*`, `unassigned.animation.*`,
  `theme.motion.components.*`) and an English entry in `src/lib/ui-text/en/animation.ts`; `npm run lint:editor-labels` checks both.
