# Media metadata — `content/media/_index.json`

`content/media/_index.json` (plan 14 §4a.4/task 12) is a `MediaIndex` — a record keyed
by the same relative path every `photo`/`coverImage`/`logo` field already stores (e.g.
`"content/media/gallery/waiting-room.jpg"`), carrying `alt` text and `width`/`height`/`sizeBytes`
(a stored `uploadedAt` or `usage` is ignored; nothing read them):

```json
{
  "content/media/gallery/waiting-room.jpg": {
    "alt": { "el": "Η αίθουσα αναμονής", "en": "The waiting room" },
    "width": 1200,
    "height": 800,
    "sizeBytes": 204800
  }
}
```

**Purely additive, not a manifest gate:** a media file on disk with no entry here is not
a parse error and not a missing-file error — it just has no known alt text or dimensions
yet. `width`/`height`/`sizeBytes` reject negative values but every field is otherwise
optional, and an empty `{}` (today's reality — this file is authored, and nobody has had
a reason to author an entry yet) is exactly as valid as a fully-populated one.

`width`/`height` here are **authoritative when present**: `readers.mediaDimensions()`
merges this index over `src/generated/media-dimensions.json` (the decoder's own output,
see "Build-time image optimization" below) and the authored value wins, so an operator
correcting a wrong number is never overwritten by the next build, and nobody has to
hand-type sizes just to get a `srcset`. Everything else in this index is still read by
nothing but the editor's media list (`listMediaLibrary`), which copies `alt` and `sizeBytes` onto its entries.

**What the editor accepts as an upload into a site:** only
`content/media/<up to 3 dirs>/<name>.(png|jpg|jpeg|webp|gif)`, made of letters, digits,
`.`, `_` and `-` and starting with a letter or digit (at most 100 characters before the
extension, 64 per directory, 220 for the whole path), and no name Windows cannot hold (a device name
such as `aux`, `con`, `nul`, `com1` or `lpt1` before the first dot, in any case, or a name ending in a
dot; a new upload so named is saved with `-1` added, `aux-1.png`, SEC-002). The extension must match the image
type the upload declares (`.png` ↔ `image/png`, `.jpg`/`.jpeg` ↔ `image/jpeg`, `.webp` ↔
`image/webp`, `.gif` ↔ `image/gif`), and the decoded bytes must start with that type's magic
number (PNG `89 50 4E 47 0D 0A 1A 0A`, JPEG `FF D8 FF`, GIF `GIF87a`/`GIF89a`, WebP `RIFF`,
four size bytes, `WEBP`), so an empty file or a renamed non-image is refused; anything else is
refused by the local editor's media route (`invalid_media`). The build mirrors every file under `content/media/`
verbatim into `public/media/`, so a non-image name would otherwise be served as-is from the
site's own origin — and `scripts/optimize-media.mjs` fails the build on a committed
`.png`/`.jpg` it cannot read, at every build after it.
