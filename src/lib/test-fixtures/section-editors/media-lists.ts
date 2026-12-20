/**
 * `section-editors.test.ts` fixture, media lists group (video-list, episode-list, audiobook; plan 71).
 * See `people.ts` for what each export means.
 */

export const READS: Record<string, string[]> = {
  "video-list": ["kicker", "title", "intro", "channelLabel", "channelHref", "videos", "tone"],
  "episode-list": ["kicker", "title", "intro", "shows", "episodes", "playInPage", "tone"],
  audiobook: ["kicker", "title", "body", "cover", "coverFrame", "coverAlt", "links", "playInPage", "tone"],
  "social-links": ["kicker", "title", "intro", "links", "tone"],
};

export const VARIANT_BAGS: Record<string, Array<Record<string, unknown>>> = {};

export const EXPECTED_WIDGETS: Record<string, string[]> = {
  "video-list": ["kicker", "title", "intro", "videos", "channelLabel", "channelHref", "tone"].map((prop) => `sections.video-list.${prop}`),
  "episode-list": ["kicker", "title", "intro", "shows", "episodes", "playInPage", "tone"].map((prop) => `sections.episode-list.${prop}`),
  audiobook: ["kicker", "title", "body", "cover", "coverAlt", "links", "playInPage", "tone"].map((prop) => `sections.audiobook.${prop}`),
  "social-links": ["kicker", "title", "intro", "links", "tone"].map((prop) => `sections.social-links.${prop}`),
};
