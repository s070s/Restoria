import type { ReactNode } from "react";
import { childHeading } from "@/lib/heading-level";
import type { EpisodeEntry, MediaLink } from "@/lib/episode-list";
import { localizedHref } from "@/lib/localized-href";
import { headingText } from "@/lib/section-heading-text";
import { toneClass, type SectionTone } from "@/lib/tone";
import {
  EPISODE_LIST_BUTTON_CLASS,
  EPISODE_LIST_CLASS,
  EPISODE_LIST_DATE_CLASS,
  EPISODE_LIST_INNER_CLASS,
  EPISODE_LIST_ITEM_CLASS,
  EPISODE_LIST_SHOW_BUTTON_CLASS,
  EPISODE_LIST_SHOWS_CLASS,
  EPISODE_LIST_TEXT_CLASS,
  EPISODE_LIST_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox, taggedText } from "./inline-parts";
import { sectionHeadingBox, type RecipeMap } from "./shared";

/*
 * `episode-list` as a preset tree (plan 71): the heading, the platform buttons of the show (Spotify…), then one entry
 * per episode with its date, title, short text and a «Ακούστε» link. With «Αναπαραγωγή στη σελίδα» (`renderAudio`) the
 * link is an audio facade instead: a card that loads the platform's player only after a click, or a plain link.
 */

/** What the section reads: its props, its rows (`episodeEntries`, `mediaLinks`) and its `episodeList.*` messages. */
interface EpisodeListInput {
  episodes: readonly EpisodeEntry[];
  shows: readonly MediaLink[];
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  as: "h1" | "h2";
  messages: { kicker: string; title: string; listen: string; listenTo: (title: string) => string };
  /**
   * The «Αναπαραγωγή στη σελίδα» switch: draws the link of an episode that leads to another site as the audio facade
   * (`AudioFacade`, a client island the section builds, so this file stays free of React). Absent = the plain «Ακούστε» link.
   */
  renderAudio?: (href: string, title: string) => ReactNode;
}

/** The space above an episode's player, like the button it replaces. */
const EPISODE_PLAYER_CLASS = "mt-3";

/** A link as a button part (another site opens in a new tab: the button part decides from the address). */
function linkButton(id: string, label: string, href: string, look: "primary" | "outline", className: string, recipes: RecipeMap, ariaLabel?: string): Part {
  recipes[id] = ariaLabel ? { className, ariaLabel } : className;
  return { id, kind: "button", props: { label, look, target: { type: "link", href: localizedHref(href) } } };
}

/** One episode: date, title, text (each only when written) and the link. */
function episodeItem(episode: EpisodeEntry, index: number, input: EpisodeListInput, recipes: RecipeMap): Part {
  const id = `episode-list-${index}`;
  const children: Part[] = [];
  if (episode.dateLabel) children.push(taggedText(`${id}-date`, episode.dateLabel, EPISODE_LIST_DATE_CLASS, recipes));
  if (episode.title) {
    children.push({ id: `${id}-title`, kind: "text", props: { role: "title", text: episode.title } });
    recipes[`${id}-title`] = { className: EPISODE_LIST_TITLE_CLASS, level: childHeading(input.as) };
  }
  if (episode.description) children.push(taggedText(`${id}-text`, episode.description, EPISODE_LIST_TEXT_CLASS, recipes));
  // Every link reads «Ακούστε», so the episode's title names which one it is for a screen reader.
  const ariaLabel = episode.title ? input.messages.listenTo(episode.title) : undefined;
  // A player is for a link to another site; a site path, `mailto:` or `tel:` keeps its button.
  if (input.renderAudio && episode.external) {
    const player: Part = { id: `${id}-player-island`, kind: "box" };
    recipes[player.id] = { className: "", component: input.renderAudio(episode.href, episode.title) };
    children.push(taggedBox(`${id}-player`, "div", EPISODE_PLAYER_CLASS, [player], recipes));
  } else {
    children.push(linkButton(`${id}-link`, input.messages.listen, episode.href, "outline", EPISODE_LIST_BUTTON_CLASS, recipes, ariaLabel));
  }
  return taggedBox(id, "li", EPISODE_LIST_ITEM_CLASS, children, recipes);
}

/** The section as a part tree, or null without a drawable episode (the section then draws nothing). */
export function episodeListPreset(input: EpisodeListInput): PresetTree | null {
  const { episodes, shows, kicker, title, intro, messages } = input;
  if (episodes.length === 0) return null;
  const recipes: RecipeMap = { "episode-list": toneClass(input.tone), "episode-list-inner": EPISODE_LIST_INNER_CLASS };
  const heading = headingText(kicker, title, messages);
  const inner: Part[] = [sectionHeadingBox("episode-list-heading", { ...heading, subtitle: intro }, recipes)];
  if (shows.length > 0) {
    const buttons = shows.map((show, index) => linkButton(`episode-list-show-${index}`, show.label, show.href, "primary", EPISODE_LIST_SHOW_BUTTON_CLASS, recipes));
    inner.push(taggedBox("episode-list-shows", "div", EPISODE_LIST_SHOWS_CLASS, buttons, recipes));
  }
  const items = episodes.map((episode, index) => episodeItem(episode, index, input, recipes));
  inner.push(taggedBox("episode-list-items", "ul", EPISODE_LIST_CLASS, items, recipes));
  return { tree: { id: "episode-list", kind: "box", children: [{ id: "episode-list-inner", kind: "box", children: inner }] }, recipes };
}
