/**
 * The stylesheet of the editor's live effect tiles (RS-ANIM-05, design 10): every effect's keyframes and rules exactly as the
 * generated sheet writes them (`css-enter.ts`, `css-hover.ts`, `css-play.ts` build them), for a tile that carries the effect's
 * own `data-ra-*` marks with no value set. So a tile shows what the site would draw, and can never drift from it.
 *
 * Only the pure builders are used (no `resolve.ts`, which reaches zod): the editor's bundle stays free of it. Hover and play
 * tiles are moved by the pointer or the keyboard on the tile itself; entrance tiles play once when drawn and again on a
 * pointer or keyboard on them; follow tiles (which need a scroll) loop while the tile is pointed at, with the same keyframes
 * over time instead of the scroll timeline. Reduced motion is the editor's own rule (`admin-styles.ts`).
 */
import { FOLLOW_KEYFRAMES, enterEffectRules, enterPlayRules } from "./css-enter";
import { hoverRules, isHoverEffect } from "./css-hover";
import { isPlayEffect, playRules } from "./css-play";
import { ROOT } from "./css-selectors";
import { ENTER_EFFECTS, FOLLOW_EFFECTS, HOVER_EFFECTS, PLAY_EFFECTS, feature } from "./vocabulary";

/** How long one pass of a follow tile takes, and the editor's own class for tiles that carry a follow mark. */
const TILE_FOLLOW_SECONDS = 1.6;

function followTileRules(): string[] {
  const rules: string[] = [];
  for (const effect of FOLLOW_EFFECTS) {
    if (effect === "none") continue;
    const { frames } = FOLLOW_KEYFRAMES[effect];
    rules.push(
      `@keyframes ra-follow-${effect}{${frames}}`,
      `${ROOT} [data-ra-follow="${effect}"]:is(:hover,:focus-within){animation:ra-follow-${effect} ${TILE_FOLLOW_SECONDS}s linear infinite alternate}`,
    );
  }
  return rules;
}

let sheet: string | null = null;

/** The sheet, built once. */
export function tileStyleSheet(): string {
  if (sheet !== null) return sheet;
  const rules: string[] = [];
  for (const effect of ENTER_EFFECTS) if (effect !== "none") rules.push(...enterEffectRules(effect));
  rules.push(...enterPlayRules(), ...followTileRules());
  rules.push(...hoverRules(HOVER_EFFECTS.filter((effect) => effect !== "none" && isHoverEffect(effect)), new Set()));
  const plays = PLAY_EFFECTS.filter((effect) => effect !== "none" && isPlayEffect(effect));
  rules.push(...playRules(plays, { enter: null, follow: null }, new Set([feature.trigger("hover")])));
  sheet = rules.join("");
  return sheet;
}
