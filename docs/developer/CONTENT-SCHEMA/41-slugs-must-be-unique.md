# Slugs must be unique

`practice.services[].slug` is validated as unique within its list. A slug is an identity —
React's key for the card, and the address of the service's own page — so two rows sharing one
would be a single row to every consumer, and React keeps whichever it rendered first. Duplicates
fail the parse with the offending slug and its index. Because it is also a URL segment it must
additionally match `SERVICE_SLUG_PATTERN` (`src/lib/service-pages.ts`: lowercase latin letters and
digits separated by single hyphens).
