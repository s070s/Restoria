# The shape at a glance

| Top-level key | What it holds | Where it is explained below |
|---|---|---|
| `schemaVersion` | The format number of the file (now `2`); old files are migrated when read | "What this is" |
| `vertical` | The kind of site; only `doctor` today | "Verticals" |
| `identity` | Domain, logo, browser icons, legal business data, hidden-from-search flag, extra `robots.txt` lines | "Browser icons", "Format-checked contact values", "Greek business-identity footer data", "Editor-facing robots.txt additions" |
| `theme` | Colors, fonts, text styles, letter case, roundness, motion (the level and the site's animation per component kind), the look of the sections | "Giving a client their own colors", "`theme.fonts` / `theme.textStyles` / `theme.baseFontSize`", "`theme.letterCase`", "`theme.shape` and `theme.motion`", "`theme.sections` and `theme.motion.enterExtra`" |
| `contact` | Phone, mobile, email, address, opening hours, social links | "Social links", "WhatsApp / Viber buttons", "Opening hours", "The address in English" |
| `integrations` | Outside services: the spam check (Turnstile), form delivery, booking, newsletter | "`presence` vs `integrations`", "Forms" |
| `presence` | The business's public profiles on other websites (links) | "`presence` vs `integrations`" |
| `rating` | The star rating snapshot, per-platform figures, chosen reviews | "The rating is a snapshot" |
| `announcement` | The bar at the top of the site | "The announcement bar" |
| `site` | Header, footer, menu groups, 404 page, mobile bar | "Site chrome", "Menu groups" |
| `blocks` | Reusable sections that pages point at with `$ref` | "Reusable sections" |
| `unassigned` | A holding pen for section content that has no page | "`unassigned`" |
| `pages` | The pages, each with its address (`slug`), menu entry (`nav`), search texts (`seo`) and `sections` | "Turning a page off", "Navigation from content", "Hiding a section", "Titles and descriptions" |
| `blog` | Blog switch and settings (the posts are separate files) | "Blog posts live outside content.json" |
| `redirects` | Old address to new address rules | "Server-side redirects" |
| `forms` | The form definitions, e.g. the contact form | "Forms" |
| `practice` | Doctor sites only: services, credentials, CV, expertise | "The doctor vertical" |
| `translationReview` | Machine translations not checked yet | "`translationReview`" |

## The section types

A page is a list of sections; each has a `type` and its `props`.

| `type` | What it shows |
|---|---|
| `doctor-hero` | The top banner: name, specialty, portrait, booking buttons |
| `intro-video` | The self-hosted introduction video |
| `services` | Cards for the services, linking to the service pages |
| `credentials` | Degrees and certificates |
| `insurance` | Which insurance funds are accepted |
| `cv` | Studies and experience |
| `expertise` | Areas of expertise |
| `about-doctor` | The doctor's presentation |
| `reviews-strip` | The rating and review quotes |
| `presence-links` | Buttons to the office's profiles on other websites |
| `cal-booking` | The online booking calendar |
| `newsletter` | The newsletter sign-up form |
| `contact-details` | Phone, address, opening hours |
| `contact-form` | The contact form |
| `map-embed` | An embedded map |
| `photo-gallery` | A photo gallery |
| `video-list` | YouTube videos that load only on a click |
| `episode-list` | Podcast episodes with links to the platforms |
| `audiobook` | An audiobook: cover, text and store links, or players |
| `social-links` | The site's social profiles and other links, as cards |
| `legal` | Legal text (privacy, terms) |
| `prose` | Free text with an optional heading |
| `faq` | Questions and answers |
| `steps` | The steps of a visit |
| `cta-band` | A bold band with one call-to-action button |
| `logo-strip` | Logos of partners |
| `concerns` | Complaints in the patient's words, each linking to a service page (doctor, «Τι σας απασχολεί») |
| `numbers` | Three or four large figures, each with a caption (Numbers («Αριθμοί»)) |
| `parts` | A section built from small parts (Composition («Σύνθεση»)) |
| `freeform` | A free layout of placed elements |
