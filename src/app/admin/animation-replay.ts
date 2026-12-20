/**
 * The panel's replay (RS-ANIM-05): the panel asks, in the editor's own window, for the selected section's entrance (or one of its parts) to
 * play again in the preview; `live-preview.tsx` hears it and posts `PREVIEW_REPLAY` to the frame, which runs it (`PreviewApp.tsx`). Kept as a
 * window event so the panel, which sits deep inside the inspector, reaches the preview without a prop through the whole shell.
 */
export const ANIMATION_REPLAY_EVENT = "restoria-admin:replay-animation";

/** What the event carries: the part to replay, or nothing for the whole section. */
export interface AnimationReplayDetail {
  part?: string;
}

/** Asks the preview to play the selected section's entrance again (`part`: a «Σύνθεση» part's id). */
export function requestAnimationReplay(part?: string): void {
  if (typeof window === "undefined") return;
  window.dispatchEvent(new CustomEvent<AnimationReplayDetail>(ANIMATION_REPLAY_EVENT, { detail: part === undefined ? {} : { part } }));
}
