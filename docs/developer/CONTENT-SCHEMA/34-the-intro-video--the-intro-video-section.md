# The intro video — the `intro-video` section

A heading, a poster with one play button, then the browser's own player: with no title of its own, headed by its
kicker alone («Γνωρίστε τον ιατρό»). It is registered in [`src/components/sections/index.tsx`](../../../src/components/sections/index.tsx)
and listed in [`src/lib/section-types.ts`](../../../src/lib/section-types.ts) as Intro video («Βίντεο εισαγωγής»). Nothing is fetched
until the visitor presses play: the `<video>` is `preload="none"` with no `src`, and the poster is a lazy `<img>`
with a `srcset`. Then ONE rendition is chosen: the smallest whose width covers the player's width times the
device pixel ratio, the largest when none does, and always the smallest on Data Saver or a 3G-or-slower
connection (`pickVideoSource`, `src/lib/intro-video-playback.ts`). The browser's own controls then appear, without
download, casting, playback speed or picture-in-picture (`controlsList` and `disablePictureInPicture`).

The engine ships no video file, and the doctor example has no such section: a placeholder would be a fake file
and a real one is tens of megabytes. The tests exercise the section with inline fixtures and parse the snippet
below, so both stay valid. `props` is one leaf to `lint:editor-labels`, so the Greek labels of these props are
not lint-enforced; they are written in the field spec and collected in `sectionPropLabels["intro-video"]`. The editor draws the section's form from
its field spec (`src/lib/field-specs/people.ts`), like every other section: no raw JSON.

| Prop | Drives | Unset or invalid |
|---|---|---|
| `kicker`, `title` (`{el, en}` pairs) | the small line and the heading over the player | `kicker`: the messages file's «Γνωρίστε τον ιατρό» (`introVideo.kicker`) — the doctor site's wording, so another vertical sets it. No `title`: the kicker is the heading («A kicker with no title», under «Section copy») |
| `hideKicker` | `true`: no kicker element at all, not even the default; with no `title` either the section has no heading. The editor's «Χωρίς υπέρτιτλο» checkbox | absent or anything but `true`: today's markup (the kicker, or the default, shows) |
| `videoTitle` | the video's accessible name, and the play button's «Αναπαραγωγή βίντεο: name» | «Εισαγωγικό βίντεο: `practice.doctorName`» on a doctor document; on a document with no office, the section's title, else the message `introVideo.title` («Μια εισαγωγή») |
| `sources` | the renditions of the same video, in any order: `[{ src, type?, width }]` — `width` is the file's frame width in pixels (1280 for 720p) | an entry with no path, no positive `width` or no video type is dropped; `type` may be left out for `.mp4`, `.m4v` and `.webm`. **With no usable source the section renders nothing**, not even its heading |
| `posters` | the still shown before play, one or more widths: `[{ src, width }]`, offered to the browser as a `srcset` | no poster: the play button on a plain dark box |
| `width`, `height` | the video's own pixel size (an ordinary content setting); it fixes the player box's `aspect-ratio`, so nothing shifts when the poster arrives and a portrait video keeps its shape | `16 / 9` |
| `captions` (plan 36) | caption files for the player: `[{ locale, src }]`, `locale` `"el"` or `"en"`, `src` a WebVTT (`.vtt`) file under the same path rules as a rendition. Drawn as one `<track kind="captions">` per file (`mapVideoCaptions`): `srclang` = `locale`, label = the language's name in the page's language (`languageNames` messages), the file of the page's own language `default`. A language other than the site's, a repeated language or an unusable path is dropped | no captions |
| `linkLabel` (`{el, en}`), `linkHref` (plan 36) | an outlined button under the intro text (both layouts), e.g. «Βιογραφικό» → `/about`. `linkHref` follows "Links and embeds — URL rules": a site path gets the locale prefix, a full `http(s)` link opens in a new tab. The editor draws `linkHref` as a page picker with «Εξωτερικός σύνδεσμος» (`pageLink` in its field spec, `PageLinkField`, plan 40); the stored value is still the path or the address | no button: it needs both a label and a link that passes those rules |

**Paths.** A `src` (in `sources` and in `posters`) has one of two forms, and anything else (`https://…`, `//host/…`, a bare
`video/x.mp4`, a path holding a tab, CR, LF or backslash) is dropped — the section serves its own files only:

- a **site-root path**, a single leading `/`, e.g. `/images/video/intro-720.mp4`, is a file under `public/`. It goes
  through `readers.mediaUrl` too, which returns it as written on the built site and, in the local editor's preview of a
  workspace site, prefixes it with that site's `public/` route (`publicBase`, see "Where `readers.mediaUrl` points").
  **This is the form for video**: `public/images/video/` is the folder the Worker answers HTTP byte ranges (`206`) for, which
  Safari and every iPhone require and Workers Static Assets never do (DEVELOPER-GUIDE §8, «The intro video», and §9);
- a **`content/media/...` path** goes through `readers.mediaUrl` like every other media prop (a file uploaded in the editor
  shows in its preview). It is served from `/media/...` and `prebuild` copies it into `public/media/`, a second copy
  in the build. The Worker answers byte ranges for `content/media/video/…` too (served as `/media/video/…`, plan 39
  A10), so a video kept in that folder plays everywhere; a file anywhere else under `content/media/` is served
  without ranges, which suits a poster but not a video for Safari or an iPhone.

**The 25 MiB limit.** Cloudflare's static assets refuse any file above 25 MiB. `npm test` fails when a file that a
section names (a rendition or a poster) exists and is 24 MiB or larger, and passes when no such file exists.

To add the section, paste it into a page's `sections[]` (the second section of `home`, after the hero, in the doctor
site) and put the files in `public/images/video/`:

```json
{
  "type": "intro-video",
  "props": {
    "kicker": { "el": "Γνωρίστε τον ιατρό", "en": "Meet the doctor" },
    "title": { "el": "Μια εισαγωγή", "en": "An introduction" },
    "width": 1920,
    "height": 1080,
    "sources": [
      { "src": "/images/video/intro-480.mp4", "type": "video/mp4", "width": 854 },
      { "src": "/images/video/intro-720.mp4", "type": "video/mp4", "width": 1280 },
      { "src": "/images/video/intro-1080.mp4", "type": "video/mp4", "width": 1920 }
    ],
    "posters": [
      { "src": "/images/video/intro-poster-640.webp", "width": 640 },
      { "src": "/images/video/intro-poster.webp", "width": 1280 }
    ]
  }
}
```
