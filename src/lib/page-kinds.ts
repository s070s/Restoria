import { defaultPropsFor } from "@/lib/field-spec-helpers";
import { specFor } from "@/lib/field-specs";
import type { SectionEntry } from "@/lib/section-ops";

/**
 * The page types «Νέα σελίδα» offers (plan 71, D71-5). A kind is the set of sections a new page starts with;
 * the next page type is one more entry in `PAGE_KINDS`. Types only from the schema, like `page-ops.ts`.
 */

export type PageKind = "text" | "media";

export const DEFAULT_PAGE_KIND: PageKind = "text";

/** A bilingual text the starter copy fills in; both languages say «write here», so the publish check warns on it. */
interface StarterText {
  el: string;
  en: string;
}

interface PageKindDef {
  /** The page title the dialog proposes when the owner picks this kind; "" = none. */
  suggestedTitle: string;
  /** The sections a new page of this kind starts with; `title` is the page's Greek title. */
  seed: (title: string) => SectionEntry[];
}

const EMPTY_TEXT: StarterText = { el: "", en: "" };
const ROW_TITLE: StarterText = { el: "Γράψτε εδώ τον τίτλο", en: "Write the title here" };
const ROW_DESCRIPTION: StarterText = { el: "Γράψτε εδώ μια σύντομη περιγραφή", en: "Write a short description here" };
const MEDIA_ROW_COUNT = 2;

function copyOf(text: StarterText): StarterText {
  return { ...text };
}

function rows<Row>(makeRow: () => Row): Row[] {
  return Array.from({ length: MEDIA_ROW_COUNT }, makeRow);
}

/** «Κείμενο»: one «Ελεύθερο κείμενο» section as the insert picker adds it, headed by the page title. */
function seedTextPage(title: string): SectionEntry[] {
  const prose = specFor("prose");
  return [{ type: "prose", props: { ...(prose ? defaultPropsFor(prose) : {}), heading: { el: title.trim(), en: "" } } }];
}

/**
 * «Πολυμέσα»: YouTube videos, podcast episodes, a hidden audiobook and hidden social links, every text a placeholder
 * and every link empty. The podcast and the audiobook play their links on the page (a plain link for a site that is
 * not Spotify, Apple Podcasts or SoundCloud). A page with no links yet is not served (`isEmptyMediaPage`).
 */
function seedMediaPage(): SectionEntry[] {
  return [
    {
      type: "video-list",
      props: {
        kicker: copyOf(EMPTY_TEXT),
        title: { el: "Βίντεο", en: "Videos" },
        intro: copyOf(EMPTY_TEXT),
        channelLabel: copyOf(EMPTY_TEXT),
        channelHref: "",
        videos: rows(() => ({ url: "", title: copyOf(ROW_TITLE), description: copyOf(ROW_DESCRIPTION), poster: null })),
      },
    },
    {
      type: "episode-list",
      props: {
        kicker: copyOf(EMPTY_TEXT),
        title: { el: "Podcast", en: "Podcast" },
        intro: copyOf(EMPTY_TEXT),
        shows: [],
        playInPage: true,
        episodes: rows(() => ({ title: copyOf(ROW_TITLE), description: copyOf(ROW_DESCRIPTION), date: "", href: "" })),
      },
    },
    {
      type: "audiobook",
      hidden: true,
      props: {
        kicker: copyOf(EMPTY_TEXT),
        title: { el: "Ηχητικό βιβλίο", en: "Audiobook" },
        body: copyOf(EMPTY_TEXT),
        cover: null,
        coverAlt: copyOf(EMPTY_TEXT),
        links: [],
        playInPage: true,
      },
    },
    {
      type: "social-links",
      hidden: true,
      props: {
        kicker: copyOf(EMPTY_TEXT),
        title: { el: "Ακολουθήστε μας", en: "Follow us" },
        intro: copyOf(EMPTY_TEXT),
        links: [],
      },
    },
  ];
}

export const PAGE_KINDS: Readonly<Record<PageKind, PageKindDef>> = {
  text: { suggestedTitle: "", seed: seedTextPage },
  media: { suggestedTitle: "Πολυμέσα", seed: seedMediaPage },
};

/** Whether `value` names a page kind (a request that carries none means «Κείμενο»). */
export function isPageKind(value: unknown): value is PageKind {
  return typeof value === "string" && Object.hasOwn(PAGE_KINDS, value);
}
