# Media sections — `video-list`, `episode-list`, `audiobook` (plan 71), `social-links` (DRK1112)

Four section types for a «Πολυμέσα» page (any page may use them; «Νέα σελίδα» → «Πολυμέσα» seeds all four, the
audiobook and the social links `hidden`). Every text is a `{el, en}` pair; an image is a `content/media/…` path or `null`; each section
also takes `tone`. Full prop list: [`SECTION-PROPS.md`](../SECTION-PROPS.md).

| Type | Props | Renders |
|---|---|---|
| `video-list` | `kicker`, `title`, `intro`, `channelLabel`, `channelHref`, `videos: [{ url, title, description, poster }]` | a grid of cards (1 column on a phone, 2–3 wider). A card shows its own `poster` or a neutral play card — **nothing is fetched from Google before a click**; the click loads `https://www.youtube-nocookie.com/embed/<id>?autoplay=1` and moves focus to it. `url` may be any common YouTube link (`watch?v=`, `youtu.be`, `/shorts/`, `/live/`, `/embed/`; `youtubeVideoId`, `src/lib/video-list.ts`) |
| `episode-list` | `kicker`, `title`, `intro`, `shows: [{ label, href }]`, `episodes: [{ title, description, date, href }]`, `playInPage` | the show's platform buttons, then one row per episode with a «listen» link (new tab), or with `playInPage` an audio card (see below); `date` is `""`, `YYYY-MM` or `YYYY-MM-DD` |
| `audiobook` | `kicker`, `title`, `body` (rich text), `cover`, `coverFrame` (`"free"` or `"plain"`, optional, never stored by default; `"free"`: the cover without rounding or shadow, never larger than its own size; `"plain"`: as framed), `coverAlt`, `links: [{ label, href }]`, `playInPage` | the cover beside the text and the store/listening buttons, or with `playInPage` one audio card per link |
| `social-links` | `kicker`, `title`, `intro`, `links: [{ label, url }]` | one card per visible `contact.socials` profile (footer order), then one per usable row of `links`: the platform's glyph, the name (a row with no `label` is named after its site) and the site, opening in a new tab. Plain links, nothing is loaded from a platform. A row without an `http(s)` address, or repeating an earlier address, is left out; no profile and no link ⇒ nothing is drawn (`socialLinkEntries`, `src/lib/social-links.ts`) |

- **Rows without a usable link are left out** of the site (empty, unsafe, or for `video-list` not a YouTube link),
  and the editor marks the row («Λείπει ο σύνδεσμος», «Δεν είναι σύνδεσμος YouTube»). A section with nothing left
  to draw renders nothing, like `intro-video` without sources.
- Headings follow the page: the section title is the `h1` when the section opens the page, else `h2`; row titles
  sit one level below.
- **«Αναπαραγωγή στη σελίδα» (`playInPage`, default off; a missing key is off, so existing sites are unchanged).** Each
  episode's or audiobook link whose host is on the allow-list becomes a card (icon, title, platform, a play button, a
  plain «Άνοιγμα στο …» link). **No third-party request is made before the click**: the frame does not exist, and the
  click loads it and moves keyboard focus to it. The allow-list is Spotify (`open.spotify.com`: track, album, artist,
  playlist, show, episode), Apple Podcasts (`podcasts.apple.com/<country>/podcast/<name>/id<n>`, `?i=` for one episode)
  and SoundCloud (`soundcloud.com/<artist>[/<track>|/sets/<name>]`), each by its exact host (`audioEmbed`,
  `src/lib/audio-embed.ts`); the player address is checked again by `safeAudioEmbedSrc` (`src/lib/safe-urls.ts`), which
  refuses look-alike hosts (`open.spotify.com.evil.example`, a trailing dot, credentials, a port). Any other link (a
  bookshop, a short link) is shown as a plain link with the same name. The card is `AudioFacade`
  (`src/components/sections/audio-facade.tsx`), its words come from the `audioPlayer` messages.
- **A page of only media sections with no items is not served** (`isEmptyMediaPage`, `src/lib/media-items.ts`, used by
  `routablePages()`): its route answers 404, it has no menu entry and no sitemap line, and it is not built. Items are a
  YouTube video, an episode with a safe link, an audiobook (a link, a cover, or a title, body or kicker text in either language), and a profile or a link of `social-links`; a hidden
  section does not count. Any other section on the page (a `prose` text, say) keeps it served. A page that is switched
  off (`enabled: false`) stays off whatever it holds.
