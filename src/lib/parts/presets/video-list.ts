import { childHeading } from "@/lib/heading-level";
import { localizedHref } from "@/lib/localized-href";
import { headingText } from "@/lib/section-heading-text";
import { toneClass, type SectionTone } from "@/lib/tone";
import type { VideoListEntry } from "@/lib/video-list";
import {
  VIDEO_LIST_ACTIONS_CLASS,
  VIDEO_LIST_BUTTON_CLASS,
  VIDEO_LIST_CARD_CLASS,
  VIDEO_LIST_GRID_CLASS,
  VIDEO_LIST_INNER_CLASS,
  VIDEO_LIST_TEXT_CLASS,
  VIDEO_LIST_TITLE_CLASS,
  type PresetTree,
} from "../recipes";
import type { Part } from "../schema";
import { taggedBox } from "./inline-parts";
import { sectionHeadingBox, type RecipeMap } from "./shared";

/*
 * `video-list` as a preset tree (plan 71): the heading, a grid of YouTube cards (poster or neutral surface, play
 * button, title, short text) and an optional channel button. A card is today's click-to-load idea: nothing reaches
 * Google before the click (`YoutubeFacade`, drawn for the `video` part by its `youtube` recipe).
 */

/** What the section reads: its props, its rows (`videoListEntries`) and its `videoList.*` messages. */
interface VideoListInput {
  entries: readonly VideoListEntry[];
  tone: SectionTone;
  kicker?: string;
  title?: string;
  intro?: string;
  /** The channel button's text (empty: the messages' default) and its safe address (null: no button). */
  channelLabel?: string;
  channelHref: string | null;
  /** The section's heading level: the cards' titles go one under it. */
  as: "h1" | "h2";
  messages: { kicker: string; title: string; play: string; loadNote: string; videoName: string; channel: string };
}

/** One card: the player, then the title and the text when they are written. */
function cardItem(entry: VideoListEntry, index: number, input: VideoListInput, recipes: RecipeMap): Part {
  const id = `video-list-${index}`;
  const { messages } = input;
  const name = entry.title || messages.videoName;
  const children: Part[] = [{ id: `${id}-video`, kind: "video", props: { url: `https://www.youtube.com/watch?v=${entry.videoId}` } }];
  recipes[`${id}-video`] = {
    className: "",
    youtube: {
      videoId: entry.videoId,
      title: name,
      playLabel: messages.play,
      loadNote: messages.loadNote,
      poster: { src: entry.posterSrc, url: entry.posterUrl, width: entry.posterWidth, height: entry.posterHeight },
    },
  };
  if (entry.title) {
    children.push({ id: `${id}-title`, kind: "text", props: { role: "title", text: entry.title } });
    recipes[`${id}-title`] = { className: VIDEO_LIST_TITLE_CLASS, level: childHeading(input.as) };
  }
  if (entry.description) {
    children.push({ id: `${id}-text`, kind: "text", props: { role: "paragraph", text: entry.description } });
    recipes[`${id}-text`] = VIDEO_LIST_TEXT_CLASS;
  }
  return taggedBox(id, "li", VIDEO_LIST_CARD_CLASS, children, recipes);
}

/** The section as a part tree, or null without a drawable video (the section then draws nothing). */
export function videoListPreset(input: VideoListInput): PresetTree | null {
  const { entries, kicker, title, intro, channelHref, channelLabel, messages } = input;
  if (entries.length === 0) return null;
  const recipes: RecipeMap = { "video-list": toneClass(input.tone), "video-list-inner": VIDEO_LIST_INNER_CLASS };
  const heading = headingText(kicker, title, messages);
  const cards = entries.map((entry, index) => cardItem(entry, index, input, recipes));
  const inner: Part[] = [
    sectionHeadingBox("video-list-heading", { ...heading, subtitle: intro }, recipes),
    taggedBox("video-list-grid", "ul", VIDEO_LIST_GRID_CLASS, cards, recipes),
  ];
  if (channelHref) {
    recipes["video-list-channel"] = VIDEO_LIST_BUTTON_CLASS;
    const label = channelLabel?.trim() || messages.channel;
    const button: Part = { id: "video-list-channel", kind: "button", props: { label, look: "outline", target: { type: "link", href: localizedHref(channelHref) } } };
    inner.push(taggedBox("video-list-actions", "div", VIDEO_LIST_ACTIONS_CLASS, [button], recipes));
  }
  return { tree: { id: "video-list", kind: "box", children: [{ id: "video-list-inner", kind: "box", children: inner }] }, recipes };
}
