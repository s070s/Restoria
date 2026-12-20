import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import { registry } from "@/components/sections";
import { AudioPlayerFrame } from "@/components/sections/audio-facade";
import { audioEmbed } from "@/lib/audio-embed";
import { audiobookCover, audiobookHasContent } from "@/lib/audiobook";
import { episodeDateLabel, episodeEntries, mediaLinks, rowLinkProblem } from "@/lib/episode-list";
import { listRowProblems } from "@/lib/list-row-checks";
import { specFor } from "@/lib/field-specs";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import { channelLink, videoListEntries, youtubeEmbedSrc, youtubeLinkProblem, youtubeVideoId } from "@/lib/video-list";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import { readFileSync } from "node:fs";

// The audio facade sits in its own chunk (`audio-facade-lazy.tsx`): load it so the static markup draws it.
await loadLazyComponents();

/** Plan 71: the YouTube link parser, the row filters and what the three media sections draw. */

const ID = "aqz-KE-bpKQ";
const FAKE_MEDIA = { mediaUrl: (path: string | null | undefined) => (path ? `/media/${path}` : null), mediaDimensions: () => null };

test("youtubeVideoId: every accepted address form gives the id", () => {
  const accepted = [
    `https://www.youtube.com/watch?v=${ID}`,
    `https://youtube.com/watch?v=${ID}&t=30s`,
    `https://m.youtube.com/watch?feature=share&v=${ID}`,
    `http://www.youtube.com/watch?v=${ID}`,
    `https://youtu.be/${ID}`,
    `https://youtu.be/${ID}?si=abc`,
    `https://www.youtube.com/shorts/${ID}`,
    `https://www.youtube.com/live/${ID}?feature=share`,
    `https://www.youtube.com/embed/${ID}`,
    `https://www.youtube-nocookie.com/embed/${ID}`,
    `youtu.be/${ID}`,
    `  https://youtu.be/${ID}/  `,
  ];
  for (const url of accepted) assert.equal(youtubeVideoId(url), ID, url);
});

test("youtubeVideoId: anything that is not one video is null", () => {
  const rejected = [
    "",
    "   ",
    "not a link",
    `https://vimeo.com/${ID}`,
    `https://evil.example/?youtube.com/watch?v=${ID}`,
    `https://youtube.com.evil.example/watch?v=${ID}`,
    `https://www.youtube.com/watch?v=short`,
    `https://www.youtube.com/watch?v=${ID}extra`,
    `https://www.youtube.com/watch`,
    "https://www.youtube.com/playlist?list=PL1234567890A",
    "https://www.youtube.com/@channel",
    `https://youtu.be/`,
    `https://youtu.be/${ID}/more`,
    `https://www.youtube.com/shorts/${ID}/more`,
    `https://www.youtube.com/channel/${ID}`,
    `https://user:pass@www.youtube.com/watch?v=${ID}`,
    `https://www.youtube.com:8080/watch?v=${ID}`,
    `javascript:alert(1)//youtu.be/${ID}`,
    `ftp://youtu.be/${ID}`,
    `https://www.youtube-nocookie.com/watch?v=${ID}`,
  ];
  for (const url of rejected) assert.equal(youtubeVideoId(url), null, url);
  assert.equal(youtubeVideoId(undefined as unknown as string), null);
});

test("the player address is the no-cookie embed that starts at once", () => {
  assert.equal(youtubeEmbedSrc(ID), `https://www.youtube-nocookie.com/embed/${ID}?autoplay=1`);
});

test("video rows: a row without a YouTube link is left out and warned about", () => {
  const rows = [
    { url: `https://youtu.be/${ID}`, title: " Ένα ", description: "", poster: "content/media/a.png" },
    { url: "", title: "x" },
    { url: "https://vimeo.com/1", title: "y" },
    null,
  ];
  const entries = videoListEntries(rows, FAKE_MEDIA);
  assert.equal(entries.length, 1);
  assert.deepEqual([entries[0].videoId, entries[0].title, entries[0].posterUrl], [ID, "Ένα", "/media/content/media/a.png"]);
  assert.deepEqual(rows.map(youtubeLinkProblem), [null, "Λείπει ο σύνδεσμος", "Δεν είναι σύνδεσμος YouTube", "Λείπει ο σύνδεσμος"]);
  assert.deepEqual(videoListEntries("nope", FAKE_MEDIA), []);
});

test("the channel button needs a safe link", () => {
  assert.equal(channelLink("https://www.youtube.com/@x"), "https://www.youtube.com/@x");
  assert.equal(channelLink(""), null);
  assert.equal(channelLink("javascript:alert(1)"), null);
});

test("episodes: a row without a safe link is left out, dates read in the page's language, external links are flagged", () => {
  const rows = [
    { title: "A", description: "d", date: "2026-03-14", href: "https://example.org/a" },
    { title: "B", description: "", date: "2026-04", href: "/el/contact" },
    { title: "C", description: "", date: "2026-13", href: "https://example.org/c" },
    { title: "D", description: "", date: "", href: "" },
    { title: "E", description: "", date: "", href: "javascript:alert(1)" },
  ];
  const entries = episodeEntries(rows, "en");
  assert.deepEqual(entries.map((entry) => entry.title), ["A", "B", "C"]);
  assert.deepEqual(entries.map((entry) => entry.external), [true, false, true]);
  assert.deepEqual(entries.map((entry) => entry.dateLabel), ["March 14, 2026", "April 2026", ""]);
  assert.equal(episodeDateLabel("2026-02-30", "en"), "");
  assert.notEqual(episodeDateLabel("2026-03", "el"), "");
  assert.deepEqual(rows.map(rowLinkProblem), [null, null, null, "Λείπει ο σύνδεσμος", "Λείπει ο σύνδεσμος"]);
});

test("a show or link row with a site path and no name is flagged; a web address names itself", () => {
  assert.equal(rowLinkProblem({ label: "", href: "/contact" }), "Λείπει το όνομα");
  assert.equal(rowLinkProblem({ label: "  ", href: "/contact" }), "Λείπει το όνομα");
  assert.equal(rowLinkProblem({ label: "", href: "https://example.org/a" }), null);
  assert.equal(rowLinkProblem({ label: "Σελίδα", href: "/contact" }), null);
  assert.equal(rowLinkProblem({ label: "", href: "" }), "Λείπει ο σύνδεσμος");
});

test("platform links: unlabelled ones are named after their site, linkless ones are left out", () => {
  const links = mediaLinks([{ label: "Spotify", href: "https://open.spotify.com/x" }, { label: "", href: "https://www.example.org/b" }, { label: "No", href: "" }]);
  assert.deepEqual(links.map((link) => link.label), ["Spotify", "example.org"]);
});

test("audiobook: nothing written, no cover and no link is nothing to draw", () => {
  assert.equal(audiobookHasContent({ kicker: " ", cover: null, linkCount: 0 }), false);
  assert.equal(audiobookHasContent({ title: "T", cover: null, linkCount: 0 }), true);
  assert.equal(audiobookHasContent({ cover: null, linkCount: 1 }), true);
  assert.equal(audiobookCover(null, FAKE_MEDIA), null);
  assert.equal(audiobookCover("content/media/c.png", FAKE_MEDIA)?.url, "/media/content/media/c.png");
});

test("the editor lists warn on the same rows the site leaves out", () => {
  const videos = specFor("video-list")?.fields.find((field) => field.name === "videos");
  assert.ok(videos?.kind === "list");
  assert.deepEqual(listRowProblems(videos, [{ url: "" }, { url: `https://youtu.be/${ID}` }]), ["Λείπει ο σύνδεσμος", null]);
  const episodes = specFor("episode-list")?.fields.find((field) => field.name === "episodes");
  assert.ok(episodes?.kind === "list");
  assert.deepEqual(listRowProblems(episodes, [{ href: "" }, { href: "https://example.org" }]), ["Λείπει ο σύνδεσμος", null]);
});

// --- what the sections draw ---------------------------------------------------------------------------------------

const document = parseContent(JSON.parse(readFileSync(new URL("./test-fixtures/golden/coverage.content.json", import.meta.url), "utf8")));
const readers = createReaders(document, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => 0 });

function draw(type: string, props: Record<string, unknown>, as: "h1" | "h2" = "h2"): string {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const node = registry[type]({ props, locale: "el", as, readers });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

test("video-list draws cards that request nothing from Google before a click", () => {
  const html = draw("video-list", { title: "Βίντεο", videos: [{ url: `https://youtu.be/${ID}`, title: "Πρώτο", description: "Περιγραφή", poster: null }] });
  assert.match(html, /<h2/);
  assert.match(html, /<h3[^>]*>Πρώτο<\/h3>/);
  assert.match(html, /<button/);
  assert.doesNotMatch(html, /<iframe|ytimg|(?:src|href)="https?:\/\/[^"]*(?:youtube|google|ggpht)/i);
  assert.match(draw("video-list", { title: "T", videos: [{ url: `https://youtu.be/${ID}`, title: "x" }] }, "h1"), /<h1/);
});

test("the three sections draw nothing without a drawable row", () => {
  assert.equal(draw("video-list", { title: "T", videos: [{ url: "https://vimeo.com/1", title: "x" }] }), "");
  assert.equal(draw("episode-list", { title: "T", episodes: [{ title: "x", href: "" }] }), "");
  assert.equal(draw("audiobook", {}), "");
});

test("episode-list opens other sites in a new tab and audiobook draws its links", () => {
  const html = draw("episode-list", { title: "P", shows: [{ label: "Spotify", href: "https://example.org/s" }], episodes: [{ title: "E", date: "2026-03", href: "https://example.org/e" }] });
  assert.match(html, /target="_blank"[^>]*rel="noopener noreferrer"/);
  assert.match(html, /<h3[^>]*>E<\/h3>/);
  assert.match(draw("audiobook", { title: "Βιβλίο", links: [{ label: "Κατάστημα", href: "https://example.org/b" }] }), /Κατάστημα/);
});

// --- DRK1112: «Αναπαραγωγή στη σελίδα» and the social links ----------------------------------------------------------------

/** What a page asks of other hosts when it loads: an element that fetches (`src`, `srcset`, `poster`, a stylesheet, a form action) pointing at a third party. */
function thirdPartyFetches(html: string): string[] {
  const found = [...html.matchAll(/(?:\ssrc|\ssrcset|\sposter|\sdata|\saction)="(https?:\/\/[^"]+)"|<link[^>]*\shref="(https?:\/\/[^"]+)"/g)];
  return found.map((match) => match[1] ?? match[2]);
}

test("episode-list with the switch off keeps the «Ακούστε» buttons; with it on each episode is an audio card that loads nothing before a click", () => {
  const episodes = [
    { title: "Πρώτο", date: "", href: "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk" },
    { title: "Δεύτερο", date: "", href: "https://example.org/e2" },
  ];
  const off = draw("episode-list", { title: "P", episodes });
  assert.equal((off.match(/>Ακούστε</g) ?? []).length, 2);
  assert.doesNotMatch(off, /data-audio-facade/);

  const on = draw("episode-list", { title: "P", episodes, playInPage: true });
  assert.match(on, /data-audio-facade="spotify"/, "the Spotify episode is a player card");
  assert.match(on, /<button[^>]*aria-label="Αναπαραγωγή: Πρώτο\. Η αναπαραγωγή φορτώνει το Spotify\."/, "the button has a name and says what pressing it loads");
  assert.match(on, /Άνοιγμα στο Spotify/, "a plain link stays beside the player");
  assert.match(on, /<a href="https:\/\/example\.org\/e2"[^>]*target="_blank"/, "a host that is not on the list is a plain link");
  assert.doesNotMatch(on, /<iframe/, "no frame exists before the click");
  assert.deepEqual(thirdPartyFetches(on), [], "nothing is fetched from a third party on load");
  assert.match(on, /<h3[^>]*>Πρώτο<\/h3>/, "the episode keeps its own heading");
});

test("audiobook with the switch on draws each link as a card that waits for a click; off, buttons", () => {
  const links = [{ label: "Apple Podcasts", href: "https://podcasts.apple.com/gr/podcast/to-podcast/id1234567890" }, { label: "Βιβλιοπωλείο", href: "https://example.org/book" }];
  const off = draw("audiobook", { title: "Βιβλίο", links });
  assert.doesNotMatch(off, /data-audio-facade/);
  const on = draw("audiobook", { title: "Βιβλίο", links, playInPage: true });
  assert.match(on, /data-audio-facade="apple-podcasts"/);
  assert.match(on, /<a href="https:\/\/example\.org\/book"[^>]*>[\s\S]*?Βιβλιοπωλείο/);
  assert.doesNotMatch(on, /<iframe/);
  assert.deepEqual(thirdPartyFetches(on), []);
});

test("a look-alike Spotify host is only a plain link, never a player", () => {
  const html = draw("audiobook", { title: "Βιβλίο", links: [{ label: "Fake", href: "https://open.spotify.com.evil.example/show/2MAi0BvDc6GTFvKFPXnkCL" }], playInPage: true });
  assert.doesNotMatch(html, /data-audio-facade/);
  assert.match(html, /Fake/);
});

const socialReaders = (socials: Record<string, string | null>) => {
  const withSocials = structuredClone(document);
  withSocials.contact.socials = { ...withSocials.contact.socials, ...socials };
  return createReaders(withSocials, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => 0 });
};

function drawSocial(props: Record<string, unknown>, socials: Record<string, string | null>, as: "h1" | "h2" = "h2"): string {
  const intl = { locale: "el", messages: el, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
  const node = registry["social-links"]({ props, locale: "el", as, readers: socialReaders(socials) });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, node));
}

test("social-links draws the site's visible profiles, then its own links, all plain links that request nothing", () => {
  const html = drawSocial(
    { title: "Ακολουθήστε μας", links: [{ label: "Η ομάδα μας", url: "https://www.facebook.com/groups/team" }, { label: "", url: "https://example.org/page" }, { label: "Bad", url: "javascript:alert(1)" }, { label: "Dup", url: "https://www.instagram.com/doc" }] },
    { instagram: "https://www.instagram.com/doc", youtube: "https://www.youtube.com/@doc", facebook: null, linkedin: null, tiktok: null, x: null, threads: null, pinterest: null },
  );
  assert.match(html, /<h2[^>]*>Ακολουθήστε μας<\/h2>/);
  const labels = [...html.matchAll(/<span class="block font-semibold break-words">([^<]*)<\/span>/g)].map((match) => match[1]);
  assert.deepEqual(labels, ["Instagram", "YouTube", "Η ομάδα μας", "example.org"], "profiles in the footer's order, then the links; a bad link and a duplicate are left out");
  assert.equal((html.match(/target="_blank"/g) ?? []).length, 4);
  assert.doesNotMatch(html, /javascript:/);
  assert.deepEqual(thirdPartyFetches(html), []);
  assert.match(drawSocial({}, { instagram: "https://www.instagram.com/doc" }, "h1"), /<h1/);
});

test("social-links draws nothing without a profile or a usable link", () => {
  const none = { facebook: null, instagram: null, linkedin: null, tiktok: null, youtube: null, x: null, threads: null, pinterest: null };
  assert.equal(drawSocial({ title: "T", links: [{ label: "x", url: "" }] }, none), "");
  assert.equal(drawSocial({ title: "T" }, none), "");
});

test("the social-links editor list warns on the rows the site leaves out", () => {
  const links = specFor("social-links")?.fields.find((field) => field.name === "links");
  assert.ok(links?.kind === "list");
  assert.deepEqual(listRowProblems(links, [{ url: "" }, { url: "mailto:a@b.gr" }, { url: "https://www.facebook.com/x" }]), [
    "Λείπει ο σύνδεσμος",
    "Ο σύνδεσμος πρέπει να είναι διεύθυνση ιστοσελίδας (να αρχίζει με https://)",
    null,
  ]);
});

test("the podcast and audiobook switch is off unless stored on, and the editor offers it", () => {
  for (const type of ["episode-list", "audiobook"]) {
    const field = specFor(type)?.fields.find((candidate) => candidate.name === "playInPage");
    assert.ok(field?.kind === "toggle", type);
    assert.equal(field.default, false);
    assert.equal(field.label, "Αναπαραγωγή στη σελίδα");
  }
});

test("the audio player frame is sandboxed, sends only the origin as referrer and keeps its allow list, for every provider", () => {
  for (const link of ["https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk", "https://podcasts.apple.com/gr/podcast/x/id1234567890", "https://soundcloud.com/iatreio-mavridi/episode-1"]) {
    const embed = audioEmbed(link);
    assert.ok(embed, link);
    const html = renderToStaticMarkup(createElement(AudioPlayerFrame, { src: embed.src, title: "T", height: embed.height }));
    assert.match(html, /referrerPolicy="strict-origin-when-cross-origin"/i, link);
    assert.match(html, /sandbox="allow-scripts allow-same-origin allow-popups allow-popups-to-escape-sandbox allow-presentation allow-forms allow-storage-access-by-user-activation allow-top-navigation-by-user-activation"/, link);
    assert.match(html, /allow="autoplay; encrypted-media; clipboard-write"/, link);
  }
});
