import assert from "node:assert/strict";
import { test } from "node:test";
import { audioEmbed } from "@/lib/audio-embed";
import { hostIsOrUnder, safeAudioEmbedSrc } from "@/lib/safe-urls";

/** The audio allow-list (DRK1112): which links the page may play, and the address each one is played from. */

test("Spotify: an episode, a show and the language and share forms become the embed address", () => {
  const episode = audioEmbed("https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk?si=abc123");
  assert.deepEqual(episode, {
    provider: "spotify",
    providerName: "Spotify",
    src: "https://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    height: 152,
  });
  assert.equal(audioEmbed("https://open.spotify.com/intl-el/show/2MAi0BvDc6GTFvKFPXnkCL")?.src, "https://open.spotify.com/embed/show/2MAi0BvDc6GTFvKFPXnkCL");
  assert.equal(audioEmbed("https://open.spotify.com/show/2MAi0BvDc6GTFvKFPXnkCL")?.height, 352, "a show needs the tall player");
  assert.equal(audioEmbed("https://open.spotify.com/embed/track/11dFghVXANMlKmJXsNCbNl")?.src, "https://open.spotify.com/embed/track/11dFghVXANMlKmJXsNCbNl");
  assert.equal(audioEmbed("open.spotify.com/album/1DFixLWuPkv3KT3TnV35m3")?.provider, "spotify", "a missing https:// is added");
});

test("Spotify: a page with no player, a bad id or another kind of link gives none", () => {
  for (const link of [
    "https://open.spotify.com/",
    "https://open.spotify.com/search/skin",
    "https://open.spotify.com/user/someone",
    "https://open.spotify.com/episode/short",
    "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk/extra",
    "https://open.spotify.com/podcast/4rOoJ6Egrf8K2IrywzwOMk",
    "https://spotify.link/abc",
  ]) {
    assert.equal(audioEmbed(link), null, link);
  }
});

test("Apple Podcasts: a show and one episode become the embed address", () => {
  const show = audioEmbed("https://podcasts.apple.com/gr/podcast/to-podcast-mas/id1234567890");
  assert.deepEqual(show, {
    provider: "apple-podcasts",
    providerName: "Apple Podcasts",
    src: "https://embed.podcasts.apple.com/gr/podcast/to-podcast-mas/id1234567890",
    height: 450,
  });
  const episode = audioEmbed("https://podcasts.apple.com/us/podcast/the-skin/id1234567890?i=1000123456789&utm=x");
  assert.equal(episode?.src, "https://embed.podcasts.apple.com/us/podcast/the-skin/id1234567890?i=1000123456789");
  assert.equal(episode?.height, 175);
  assert.equal(audioEmbed("https://podcasts.apple.com/us/podcast/the-skin/id1234567890?i=notanumber")?.height, 450, "a bad episode id is dropped, the show plays");
});

test("Apple Podcasts: a page that is not one show gives none", () => {
  for (const link of [
    "https://podcasts.apple.com/",
    "https://podcasts.apple.com/gr/podcast/to-podcast-mas",
    "https://podcasts.apple.com/gr/browse",
    "https://podcasts.apple.com/gr/podcast/x/id12",
    "https://itunes.apple.com/gr/podcast/x/id1234567890",
  ]) {
    assert.equal(audioEmbed(link), null, link);
  }
});

test("SoundCloud: a track, a playlist and an artist become the player with the page address", () => {
  const track = audioEmbed("https://soundcloud.com/iatreio-mavridi/episode-1");
  assert.equal(track?.provider, "soundcloud");
  assert.equal(track?.providerName, "SoundCloud");
  assert.equal(track?.height, 166);
  assert.ok(track?.src.startsWith("https://w.soundcloud.com/player/?url=https%3A%2F%2Fsoundcloud.com%2Fiatreio-mavridi%2Fepisode-1&"));
  assert.ok(track?.src.includes("auto_play=true"), "the click was the consent");
  assert.equal(audioEmbed("https://www.soundcloud.com/iatreio-mavridi/sets/podcast")?.height, 352);
  assert.equal(audioEmbed("https://m.soundcloud.com/iatreio-mavridi")?.height, 352);
});

test("SoundCloud: a profile tab is the profile, not a track", () => {
  const profile = audioEmbed("https://soundcloud.com/iatreio-mavridi");
  for (const tab of ["likes", "followers", "following", "reposts", "albums", "tracks", "popular-tracks", "comments"]) {
    const embed = audioEmbed(`https://soundcloud.com/iatreio-mavridi/${tab}`);
    assert.equal(embed?.src, profile?.src, tab);
    assert.equal(embed?.height, 352, tab);
  }
  assert.equal(audioEmbed("https://soundcloud.com/iatreio-mavridi/Likes")?.src, profile?.src, "any letter case");
  assert.equal(audioEmbed("https://soundcloud.com/iatreio-mavridi/likes-of-spring")?.height, 166, "a track whose name only starts with a tab word is a track");
});

test("SoundCloud: a private track keeps its secret_token in the page address given to the player", () => {
  const embed = audioEmbed("https://soundcloud.com/iatreio-mavridi/episode-1?secret_token=s-AbC123xyz&utm_source=mail");
  const page = new URL(embed?.src ?? "").searchParams.get("url");
  assert.equal(page, "https://soundcloud.com/iatreio-mavridi/episode-1?secret_token=s-AbC123xyz");
  assert.equal(embed?.height, 166);
  const bad = audioEmbed("https://soundcloud.com/iatreio-mavridi/episode-1?secret_token=a%26url%3Dhttps%3A%2F%2Fevil.example");
  assert.equal(new URL(bad?.src ?? "").searchParams.get("url"), "https://soundcloud.com/iatreio-mavridi/episode-1", "a malformed token is dropped");
});

test("SoundCloud: a site page, a short link or a deep path gives none", () => {
  for (const link of ["https://soundcloud.com/", "https://soundcloud.com/discover", "https://soundcloud.com/you/likes", "https://on.soundcloud.com/AbCdEf", "https://soundcloud.com/a/b/c/d"]) {
    assert.equal(audioEmbed(link), null, link);
  }
});

test("look-alike hosts and tricks give none, for every platform", () => {
  for (const link of [
    "https://open.spotify.com.evil.example/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com@evil.example/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://evil.example/?https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open-spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://opensspotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com./episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com:8443/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://user:pass@open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://podcasts.apple.com.evil.example/gr/podcast/x/id1234567890",
    "https://podcastsXapple.com/gr/podcast/x/id1234567890",
    "https://soundcloud.com.evil.example/a/b",
    "https://soundcIoud.com/a/b",
    "https://sоundcloud.com/a/b",
    "javascript:alert(1)",
    "data:text/html,<iframe>",
    "ftp://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "",
    "   ",
  ]) {
    assert.equal(audioEmbed(link), null, link);
  }
  assert.equal(audioEmbed(null), null);
  assert.equal(audioEmbed(42), null);
});

test("every address audioEmbed builds passes safeAudioEmbedSrc; page addresses and other hosts do not", () => {
  for (const link of [
    "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://podcasts.apple.com/gr/podcast/the-skin/id1234567890?i=1000123456789",
    "https://soundcloud.com/iatreio-mavridi/episode-1",
  ]) {
    const embed = audioEmbed(link);
    assert.ok(embed, link);
    assert.equal(safeAudioEmbedSrc(embed.src), embed.src);
  }
  for (const src of [
    "https://open.spotify.com/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com/embed-podcast/show/2MAi0BvDc6GTFvKFPXnkCL",
    "http://open.spotify.com/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://open.spotify.com.evil.example/embed/episode/4rOoJ6Egrf8K2IrywzwOMk",
    "https://w.soundcloud.com/player/?url=https%3A%2F%2Fevil.example%2Fa",
    "https://w.soundcloud.com/player/",
    "https://w.soundcloud.com/other?url=https%3A%2F%2Fsoundcloud.com%2Fa%2Fb",
    "https://embed.podcasts.apple.com/gr/browse",
    "https://www.youtube.com/embed/abcdefghijk",
    undefined,
    7,
  ]) {
    assert.equal(safeAudioEmbedSrc(src), undefined, String(src));
  }
});

test("hostIsOrUnder matches whole labels only", () => {
  assert.equal(hostIsOrUnder("facebook.com", "facebook.com"), true);
  assert.equal(hostIsOrUnder("m.facebook.com", "facebook.com"), true);
  assert.equal(hostIsOrUnder("WWW.Facebook.COM", "facebook.com"), true);
  for (const host of ["facebook.com.evil.example", "notfacebook.com", "facebook.com.", "facebookxcom", "xn--facebook-9ea.com", "evil.example"]) {
    assert.equal(hostIsOrUnder(host, "facebook.com"), false, host);
  }
});

