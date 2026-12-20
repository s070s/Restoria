# How to read this

- **One file per site.** Everything a visitor sees comes from one `content.json`. The local editor writes it; you can
  also edit it by hand (for a test site: `data/sites/<slug>/content/content.json`).
- **A heading names a path.** `contact.hours` means the key `hours` inside the key `contact`. `pages[].nav` means
  the key `nav` of every entry of the `pages` list. `practice.services[].icon` is the `icon` of every service.
- **Bilingual text** is always a pair: `{ "el": "Greek text", "en": "English text" }`. A field shown as `el`/`en`
  takes both.
- **"Optional, no default"** means the key may be missing. A document that never sets it parses and saves
  unchanged, and the site uses its built-in behavior.
- **Strict.** A wrong value (a phone number that cannot be a phone number, two pages with one slug) is refused with
  a message that names the field. A key the schema does not know is not kept: the build stops and names it, so
  nothing is lost silently.
- **Section props** (the settings inside one section) are listed per section type in
  [`SECTION-PROPS.md`](../SECTION-PROPS.md); this file explains the rules around them.
- **Paths such as `src/lib/schema.ts`** are for developers; the source of truth is that file.
