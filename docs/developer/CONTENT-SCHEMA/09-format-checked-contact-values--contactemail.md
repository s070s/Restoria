# Format-checked contact values — `contact.email`, `contact.phone`, `identity.domain`, `forms[].id`

These values become links or addresses, so a typo fails the parse (Save answers 400 `invalid_content` and the editor
names the field) instead of publishing a broken link — the same strictness as `Url` and `contact.mobile`. An empty
value is always allowed: a blank starter has no phone yet, and the editor writes `null` for an emptied email.

| Field | Accepted | Becomes |
|---|---|---|
| `contact.email` | `null`, `""`, or one `@` with a dotted domain and no spaces (`info@example.gr`) | `mailto:` links, JSON-LD |
| `contact.phone` | `""`, or an optional leading `+` then digits, spaces, `(`, `)`, `.`, `/`, `-`, with at least 5 digits (`+30 210 1234567`) | `tel:` links, the mobile bar's call button |
| `identity.domain` | `null`, `""`, or a host name without `http://`, path or spaces (`www.example.gr`) | canonical URLs, the newsletter's domain check |
| `forms[].id` | latin letters, digits, `-`, `_`, starting with a letter or digit, up to 64 (`contact`; the editor's own ids look like `form-lx3k2-1`) | `POST /api/forms/<id>` |
