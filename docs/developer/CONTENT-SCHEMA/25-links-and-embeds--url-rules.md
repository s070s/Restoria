# Links and embeds — URL rules

Every URL an operator types ends up in an `<a href>` or an `<iframe src>` on the public site, and
The editor's content is typed by people, so it is not trusted: an unsafe
value **fails closed** — the link or frame is not drawn — rather than being rendered as typed.
Two mechanisms, both in code (`public/_headers` has a `script-src` for the site and three script hosts, but no `frame-src`; the allow-list of addresses in content is `src/lib/safe-urls.ts`):

- **The schema rejects the document.** `presence.*` and `contact.socials.*` are typed `Url`
  (`schema.ts`): a full `http://` or `https://` URL, or `null`. `javascript:`, `data:`, `ftp:`,
  `mailto:`, `tel:`, an app link such as `viber://…` and a bare host such as `www.instagram.com/x`
  all fail `parseContent` — the editor's save answers with the field's path and «must be a full
  http(s) URL». So is loading an older published version that carries one from the editor's
  history (`incompatible_version`).
- **The renderer draws nothing.** The other links and embeds are typed as any string (or sit in a
  section's untyped `props`), so they are checked where they are drawn, by `safeHref` and
  `safeEmbedSrc`:

| Field | Allowed | Anything else |
|---|---|---|
| freeform `button` / `link` `props.href`, `site.header.cta.href`, `announcement.link` | a site path with one leading slash (`/contact`; one typed with its language, `/el/contact`, loses it so the page's own language is added, never `/el/el/contact`), an in-page `#anchor`, or an absolute `http:`, `https:`, `mailto:` or `tel:` URL (`safeHref`) | not a link: no button or CTA; the announcement shows without its link |
| freeform `video` `props.url` | `https://` on `www.youtube.com`, `youtube.com`, `www.youtube-nocookie.com`, `youtu.be`, `player.vimeo.com` or `vimeo.com` (`videoEmbedSrc`, which runs `safeEmbedSrc` first): a player address (`/embed/…`, `player.vimeo.com/video/…`) as typed; a watch, `youtu.be`, shorts, playlist or `vimeo.com/<id>` page as its player address; any other page on those hosts (a channel, `vimeo.com/<user>`) draws nothing — or, for an uploaded file, its `content/media/…` path, played with `<video>` | nothing is drawn |
| freeform `map` `props.embedUrl`, `map-embed` `props.embedUrl` | `https://` on `www.google.com` or `maps.google.com`, and only a map: the path `/maps/embed…` (*Share → Embed a map*), `/maps/d/embed` or `/maps/d/u/<n>/embed` (My Maps), or exactly `/maps` with `output=embed` in the query — the form the engine itself builds from a `cid` or the coordinates and a doctor's stored `embedUrl` uses (`safeEmbedSrc`) | freeform: nothing is drawn. `map-embed`: the value is ignored, as if empty, and the map derived from `presence.googleMaps` / `contact.coords` shows |

Both checks run on the *parsed* URL, so a good host that is merely mentioned (`https://evil.example/?youtube.com`,
`https://www.youtube.com@evil.example/`) or a look-alike domain does not pass; an embed also needs `https` (not
`http://`) and no port or credentials in the URL. What never passes: `javascript:`, `data:`, `vbscript:`, `file:`,
`blob:`, an app-link scheme, a protocol-relative `//host`, a relative path with no leading `/`, a pasted
`<iframe …>` snippet (paste its `src`), and every other embed host. A `video` URL on a listed host that fails the
embed check draws nothing, not a broken player.

Not content URLs, so not checked here: the links the engine builds itself from validated facts — `tel:` from
`contact.phone`, the directions link, and any chat link (`https://wa.me/…`, `viber://chat?…`) built from a
validated phone number, which `Url` and `safeHref` would reject — and the Cal.com widget (`cal-booking` loads
it from a fixed script origin and takes only `integrations.calcom.username` / `eventType`). To let one more
embed host through, add it to `VIDEO_HOSTS` / `GOOGLE_HOSTS` in `src/lib/safe-urls.ts` and to
`src/lib/safe-urls.test.ts`.
