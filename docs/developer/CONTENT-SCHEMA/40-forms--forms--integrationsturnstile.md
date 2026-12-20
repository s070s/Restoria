# Forms — `forms[]` + `integrations.turnstile`

The forms-builder contract (plan 23 §2/Task 1) — a typed shape for the Worker (later
plan 23 tasks) and the future editor (plan 15/26) to target. Purely additive: `forms`
defaults to `[]`, and `integrations.turnstile` defaults to `{siteKey: null}`, matching
the existing `calcom`/`brevo` placeholder pattern — a `content.json` with no `forms` key
at all is completely unaffected. The editor's «Κλειδί Brevo…» (also its «Μόνο έλεγχος Turnstile», for a form without a newsletter) writes
`integrations.turnstile.siteKey` itself (plan 45, B-09): it creates or finds the site's widget, so the newsletter form shows the check after the next
publish; the publish check `newsletter_without_turnstile` warns while a newsletter form with Brevo set has none.

```json
{
  "id": "contact-request",
  "name": { "el": "Αίτημα επικοινωνίας", "en": "Contact request" },
  "fields": [
    { "id": "email", "type": "email", "label": { "el": "Email", "en": "Email" }, "required": true },
    {
      "id": "topic",
      "type": "dropdown",
      "label": { "el": "Θέμα", "en": "Topic" },
      "options": [{ "id": "general", "label": { "el": "Γενικό", "en": "General" } }]
    }
  ],
  "submitLabel": null,
  "successMessage": null
}
```

- `FormFieldType` — one of `text`, `email`, `phone`, `message` (renders as a textarea),
  `dropdown`, `checkbox`, `date` (`YYYY-MM-DD`), `file`. The Worker accepts an attached file only under a
  declared `file` field of that form (`400 undeclared_file`, nothing sent).
- `FormFieldOption` — `{id, label}`. `id` is the stable, machine-validated value;
  `label` is display-only. **Validate a submission against `id`, never `label`** — a
  translator editing the Greek/English copy would otherwise break every existing
  submission silently.
- `FormField` — `{id, type, label, required, placeholder, hint, options}`. `options` is
  meaningful only when `type === "dropdown"`. `hint` is optional: a short help line
  shown under the label and read by screen readers.
- `FormDefinition` — `{id, name, fields, submitLabel, successMessage}`. `id` is the
  stable form id used as the `/api/forms/:formId` route param.

`ContentSchema` only validates the **definition** here, never a **submission** — a
submitted value (e.g. a dropdown pick) is validated by the Worker against a resolved
`FormDefinition` at request time; see plan 23 §3.2 for the full request-handling order
(Turnstile verified before any field validation, so a bot never learns the form's field
requirements from an error response). That handling lives in the Worker
(`src/worker/index.ts`, `forms.ts`, `turnstile.ts`, `email.ts`), not in this schema.

## Delivery flag — `integrations.formDelivery.enabled` (default `false`)

A form can only really send once the site's domain is onboarded to Cloudflare Email
Service and a Turnstile secret exists on the Worker (plan 23 §5's provisioning table;
h23-09). A site that has neither — the doctor demo, for one — must still build and show
its contact form, so sending sits behind one content-level flag,
`integrations.formDelivery.enabled`. It defaults to `false` (fail closed) and is purely
additive: no `schemaVersion` bump, a document without it keeps validating, and a
non-boolean such as the string `"true"` is refused rather than read as on. `{}` and a
missing key both mean off.

Two readers share it, so the page and the Worker can never disagree:

- **the `contact-form` section** draws no form while the flag is `false` — only a
  visible notice, then a «Καλέστε μας στο …» and a «Γράψτε μας στο …» line for the phone and email
  `contact` really has (none that is empty), no request ever sent and no Turnstile widget
  mounted — and just as inert while the flag is `true` but `integrations.turnstile.siteKey`
  is empty (no token could ever arrive, and the Worker refuses every submission without
  one); the Φόρμες tab says so under the «Αποστολή φορμών» switch, and the publish check
  `forms_without_turnstile` warns about that state on a site whose pages show a form (a form only in «Χωρίς θέση», in a block no page places or opens as a pop-up, in a hidden section, in a placed hidden block or on a page that is off does not count; `isFormPlaced`, `lib/form-placed.ts`);
- **the Worker's `POST /api/forms/:formId`** answers `503 {ok:false,
  error:"delivery_disabled"}` first, before it parses the body, asks Turnstile anything or
  looks the form up — so a visitor posting to the route directly learns nothing either.

The operator flips it last — sets it to `true` once the domain is onboarded, the
Turnstile secret is set and the verified destination address is in `wrangler.jsonc`
(plan 23 §5 table / h23-09; «Δημοσίευση» writes it there from «Παραλήπτης φόρμας», see below); the provisioning steps deliberately leave it alone. It is a technical field, not a
setting only the Owner changes: the editor labels it
«Αποστολή φορμών». The doctor example a new site starts from ships it `false`, so a new
site never inherits a delivery state it was not provisioned for.

## Form recipient — `integrations.formDelivery.recipient` (optional)

An optional email (the same rule as `contact.email`), absent in older documents, which load unchanged. It is the
«Παραλήπτης φόρμας» of «Ρυθμίσεις ιστότοπου» → «Φόρμες» → «Φόρμα επικοινωνίας» (empty shows «Email επικοινωνίας» as its hint; a line under it says whether the form is set to send, and to which address: the recipient, or «Email επικοινωνίας» named as the source while the recipient is empty; an address the publish would refuse does not count; it asks for a test message after publishing, because the editor cannot see whether the address is confirmed in the domain's email forwarding) and
the Word import's «Email παραλαβής μηνυμάτων». It is **used only by «Δημοσίευση»**, which writes it
as `send_email[0].destination_address` and `vars.FORM_EMAIL_TO` in `wrangler.jsonc`: recipient first; else a destination already in the file that
this editor did not write (a site set by hand keeps it); else `contact.email`; else the file stays as it is. An engine upgrade writes only a set recipient. The address this
editor wrote last is kept in the site's record (`deploy.github.formDestination`), so clearing the recipient or changing
`contact.email` takes effect at the next publish. No reader hands the recipient to a page: it is not in the built site. The
Doctor must verify the address in Cloudflare (Email Routing → Destination addresses) before the form can send.

## The `contact-form` section

A section-built page places a form with a `contact-form` section — the doctor site's contact
page is built from sections, so its form is one too (the doctor example ships one as the last
section of its contact page, over a `forms[]` entry `contact` with delivery off). It renders
the `forms[]` entry named by `formId` through `DefinitionForm`: the fields, labels, placeholders,
hints and dropdown options come from the definition, each still a `{el, en}` pair. A field's
optional `hint` is a visible line under its label (a placeholder vanishes while typing) that the
control's `aria-describedby` names, so a safety note such as «do not describe symptoms here» stays
readable; the editor's «Βοήθεια κάτω από την ετικέτα» box writes it. Every control is 44 px tall,
and the Privacy Policy link in the consent line (and the newsletter's) opens in a new tab with a
hidden notice, so what the visitor typed is not lost. The browser
validates with a schema derived from it (`buildSubmissionSchema`, which mirrors the Worker's
`validateSubmission` rule for rule); and the submission goes to `POST /api/forms/<formId>`.

| Prop | Drives | Unset or empty |
|---|---|---|
| `formId` | which `forms[]` entry to render | `"contact"`. An id no entry declares renders **nothing** — the section is skipped and the build does not fail |
| `title`, `intro` | the heading over the form and the sentence under it | omitted — nothing falls back to messages wording |
| `consentText` | the consent wording. When the form has a required checkbox it becomes that checkbox's label (one affirmative act, not a notice beside a second box); when it has none, it is a notice above the button. The «Πολιτική Απορρήτου» link follows it and is not overridable | the checkbox keeps its own label; no checkbox and no `consentText` means no notice. The Privacy link follows a required checkbox either way |
| `disabledNotice` | the notice shown while delivery is off | «Η φόρμα θα ενεργοποιηθεί σύντομα.» / "This form will be enabled soon." |

Besides the definition the section reads two integration values: `integrations.turnstile.siteKey`
(the Turnstile widget — mounted only when delivery is on **and** a key is set, so a form with no
key still builds and shows only the notice and the contact lines) and `integrations.formDelivery.enabled` (above — off, the public site draws
only the notice and the contact lines, no fields, no button, no widget, no request; the editor's preview draws the form grayed out under the notice). The Turnstile
script is fetched on the visitor's first focus or typing inside a form (never on page load) and runs with
`appearance: "interaction-only"`, so nothing shows unless Cloudflare needs a click. Required fields carry
«(υποχρεωτικό)» in their label, a send shows «Αποστολή…» on the button, and a success is a status panel
with an icon. Both forms keep `method="post"` only as a safety net: without JavaScript the send button stays disabled (in the
server HTML, until the scripts have started) and the contact form shows the office phone and email above it in a `<noscript>`
line, the newsletter a short «needs JavaScript» line. A second press while a send is on its way does nothing. An expired Turnstile token
(about 5 minutes) is forgotten and a fresh widget is drawn. The heading is an `h1`
when the section opens a page and an `h2` otherwise, like every section's. There is no built-in
consent text: what a visitor is told about their data is content, and it is written per site.
