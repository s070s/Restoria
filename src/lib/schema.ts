import { z } from "zod";
import { Animation, ComponentAnimations, SectionAnimation } from "@/lib/animation/schema";
import { ANNOUNCEMENT_TONES } from "@/lib/announcement";
import { BRAND_ICON_MODES } from "@/lib/brand-colors";
import { normalizeDayHours, TIME_PATTERN } from "@/lib/hours";
import { IMAGE_FRAMES } from "@/lib/image-frame";
import { LIMITS } from "@/lib/limits";
import { MEDICAL_SPECIALTIES } from "@/lib/medical-specialty";
import { withBlankTextEmptied } from "@/lib/blank-text";
import { CURRENT_SCHEMA_VERSION, migrateContent } from "@/lib/migrations";
import { NAME_BESIDE_LOGO_SETTINGS } from "@/lib/header-fit";
import { MOBILE_LAYOUTS, MOBILE_MENUS } from "@/lib/mobile-layout";
import { ENTER_EXTRA_MAX, ENTER_EXTRA_STEP, MOTION_LEVELS } from "@/lib/motion";
import { parseMobile } from "@/lib/messengers";
import { partsDocumentIssues, partsPropsIssues } from "@/lib/parts/checks";
import { PARTS_SECTION_TYPE } from "@/lib/parts/tokens";
import {
  BLEND_LENGTH_RANGE,
  FOCUS_FLOOR_RANGE,
  FOCUS_REACH_RANGE,
  FOCUS_STRENGTHS,
  SECTION_BAND_COLORS,
  SECTION_BAND_EDGES,
  SECTION_BAND_MAX_COLORS,
  SECTION_BAND_PATTERNS,
  SECTION_FOCUS_MODES,
  TINT_PERCENT_RANGE,
  TINT_STRENGTHS,
} from "@/lib/section-look";
import { READING_STYLES } from "@/lib/reading-style";
import { STORED_SITE_STYLES } from "@/lib/site-style";
import { sizePropProblem } from "@/lib/section-size";
import { SERVICE_SLUG_PATTERN } from "@/lib/service-pages";
import { SLUG_MAX_LENGTH, SLUG_PATTERN } from "@/lib/slug";
import { isWindowsSafeFileName, isWindowsSafeName } from "@/lib/windows-names";
import { FOOTER_LAYOUTS } from "@/lib/footer-layout";
import { NEWSLETTER_PAGES } from "@/lib/footer-newsletter-pages";
import { MOBILE_BAR_ITEMS } from "@/lib/site-actions";
import { TOKEN_NAME, TOKEN_VALUE } from "@/lib/theme";
import { SHAPE_BUTTONS, SHAPE_CORNERS, SHAPE_MENU_BARS } from "@/lib/theme-shape";
import { FORM_ID_PATTERN, isDomainName, isEmailAddress, isPhoneNumber } from "@/lib/value-formats";

/**
 * The `content.json` schema — the single source of truth for a site's content
 * (plan 14). One `content.json` per site instance; the static build (plan 14)
 * and the custom CMS (plan 15) both read/write this shape. No database.
 *
 * NOTE: `src/lib/schemas.ts` (plural) holds the form-input schemas; this file
 * (singular) is the content model. They are unrelated.
 */

/** Bilingual text. `en` may be empty for a Greek value not yet translated. */
export const Localized = z.object({
  el: z.string(),
  en: z.string().default(""),
});
export type Localized = z.infer<typeof Localized>;

/**
 * A text in both languages that older documents stored as one plain string (audit SITE-006: a credential's
 * institution, the insurers, the registry number). A plain string still validates and is read as the Greek text
 * with no English, so an old document renders as before; the editor saves the `{ el, en }` form.
 */
export const LocalizedFromText = z
  .union([z.string(), Localized])
  .transform((value): Localized => (typeof value === "string" ? { el: value, en: "" } : value));

/**
 * An outbound link an operator types (`contact.socials.*`, `presence.*`): a full
 * `http(s)://` URL. `z.string().url()` accepted any scheme with a parseable body —
 * `javascript:`, `data:`, `ftp:` — and these values become `<a href>`s and JSON-LD
 * `sameAs` entries, so the protocol is pinned (zod also insists on the `://`).
 * Other content links and embeds are gated where they render — see `safe-urls.ts`.
 */
const Url = z.url({
  protocol: /^https?$/,
  error: 'must be a full http(s) URL such as "https://www.example.gr/page"',
});

/**
 * The chat number behind the WhatsApp / Viber buttons (`contact.mobile`). Stored RAW, as the owner typed it (like
 * `contact.phone`); `src/lib/messengers.ts` normalises it and derives the links. Strict on purpose: an unusable number
 * fails the parse (so Save/Publish answers 400 `invalid_content`) instead of silently publishing no buttons.
 */
const MobileNumber = z.string().refine((v) => parseMobile(v) !== null, {
  message:
    'must be a mobile number such as "69XXXXXXXX", "+30 69X XXX XXXX" or, abroad, "+<country code><number>"',
});

/*
 * Values that become links or addresses (`mailto:`, `tel:`, the site's domain, the YouTube embed, a form's
 * `/api/forms/<id>`): a typo must fail the parse (Save answers 400 `invalid_content` naming the field) instead of
 * publishing a broken link. Empty stays allowed — a blank starter has no phone yet, and "" is never a link.
 * The rules themselves live in `value-formats.ts`, which the editor shares to warn under a field before Save.
 */
const Email = z.string().refine((v) => isEmailAddress(v.trim()), { message: 'must be an e-mail address such as "info@example.gr"' });
const PhoneNumber = z.string().refine((v) => isPhoneNumber(v.trim()), { message: 'must be a phone number such as "210 1234567" or "+30 210 1234567"' });
const Domain = z.string().refine((v) => isDomainName(v.trim()), { message: 'must be a domain such as "www.example.gr", without http:// or spaces' });
const FormId = z.string().regex(FORM_ID_PATTERN, { message: 'must be latin letters, digits, "-" or "_", e.g. "contact"' });

/**
 * Slugs identify things — a service's URL segment and React key. A duplicate
 * is not a cosmetic problem: two services sharing one slug are one page to
 * every consumer, and React silently keeps whichever it rendered first.
 */
const uniqueSlugs = (what: string) =>
  <T extends { slug: string }>(rows: T[], ctx: z.RefinementCtx) => {
    const seen = new Set<string>();
    for (const [index, row] of rows.entries()) {
      if (seen.has(row.slug)) {
        ctx.addIssue({
          code: "custom",
          path: [index, "slug"],
          message: `duplicate ${what} slug "${row.slug}" — slugs must be unique`,
        });
      }
      seen.add(row.slug);
    }
  };

const WEEKDAYS = [
  "sunday",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
] as const;

// Validated, not trusted: `ranges` is the field docs/developer/CONTENT-SCHEMA/ tells
// owners to hand-write, and it feeds schema.org's opens/closes through
// json-ld.tsx — a malformed value is published, not merely displayed. The
// pattern is permissive ("9:00", "9.00" both pass); `normalizeDayHours`
// canonicalizes to HH:MM afterwards.
const ClockTime = z
  .string()
  .regex(TIME_PATTERN, 'must be a clock time such as "09:00"');
const TimeRange = z.object({ open: ClockTime, close: ClockTime });

/**
 * A weekday's opening hours, in either authored shape.
 *
 * `ranges` is canonical and the only thing that reaches the app — a clinic's
 * "09:00-13:00, 17:00-20:00" split shift has nowhere to go in a single `times`
 * string. `times` stays accepted, and is parsed into
 * `ranges` here, so existing content.json files keep validating unchanged and
 * a site can migrate a day at a time.
 */
const DayHours = z
  .object({
    day: z.enum(WEEKDAYS),
    open: z.boolean(),
    /** @deprecated Legacy single range. Write `ranges` instead. */
    times: z.string().nullable().optional(),
    ranges: z.array(TimeRange).optional(),
  })
  .transform(normalizeDayHours);

/** A calendar date, "YYYY-MM-DD" (e.g. the day the doctor approved a service page's text). */
const IsoDate = z.iso.date({ error: 'must be a calendar date written "YYYY-MM-DD", e.g. "2026-10-04"' });

const Identity = z.object({
  name: Localized,
  brandLine: Localized.optional(),
  /** Short logotype for the navbar/footer, when it differs from the full
   * `name` (e.g. «Δρ ΠΑΠΑΔΟΠΟΥΛΟΣ» for «Ιατρείο Ουρολογίας Δρ Παπαδόπουλος»).
   * Falls back to `name`, so a client whose logotype is their name just omits it. */
  wordmark: Localized.nullable().default(null),
  domain: Domain.nullable().default(null),
  /** `<title>`-tag site name, when it differs from the display `name`. */
  seoSiteName: Localized.nullable().default(null),
  /** Site-wide `noindex,nofollow` switch (plan 20) — e.g. for a pre-sale
   * demo on a throwaway URL. Additive, defaults false so existing sites are
   * unaffected. */
  noindex: z.boolean().default(false),
  /**
   * Whether the site is built in English as well (plan 39 A3). On (the default, so every existing site is
   * unchanged): `/en` pages, `en` hreflang and sitemap entries, the language switch. Off: the site is Greek only.
   * See `siteLocales()` (`src/lib/site-locales.ts`).
   */
  englishEnabled: z.boolean().default(true),
  /** Relative media path (e.g. "content/media/logo.png"), the last fallback
   * in the og:image chain (plan 20 task 9) after a page's own `seo.ogImage`. */
  logo: z.string().nullable().default(null),
  /**
   * The site's browser icons (engine-doctor-parity spec §3.9) — three
   * `content/media/` paths: `icon` (svg/png), `appleIcon` (png) and `favicon`
   * (ico). Set, the build serves the client's own files as the site's icons
   * (`/favicon.ico` included); `null` keeps the template's own
   * `src/app/favicon.ico`. Additive and defaulted, so a document without it
   * validates unchanged.
   */
  icons: z
    .object({
      icon: z.string().nullable().default(null),
      appleIcon: z.string().nullable().default(null),
      favicon: z.string().nullable().default(null),
    })
    .nullable()
    .default(null),
  /**
   * Narrow, editor-facing `robots.txt` additions (plan 20 task 12), e.g.
   * blocking `/staging/`. Deliberately cannot remove or override the
   * mandatory `Allow: /`/`Sitemap:` lines — `robotsPolicy()` in
   * `src/lib/seo.ts` only ever appends these, and only whole,
   * already-prefixed lines are accepted, so an entry can't smuggle in an
   * unrelated directive.
   */
  robotsExtra: z
    .array(
      z
        .string()
        .regex(
          /^(Disallow|Allow|Crawl-delay):[^\r\n]*$/,
          'must be one line that starts with "Disallow:", "Allow:", or "Crawl-delay:"',
        ),
    )
    .default([]),
  /**
   * Greek business-identity facts for the footer — legal
   * name, ΑΦΜ (VAT number), ΔΟΥ (tax office), ΓΕΜΗ (business registry
   * number), registered address. *Which* of these Greek law actually
   * mandates per entity type is a separate, still-open question (h22-03);
   * this field only carries whatever values exist. Every field is
   * independently optional and the whole block defaults to `null` — a site
   * with no legal identity set renders no footer block at all, not an empty
   * one.
   */
  legal: z
    .object({
      legalName: Localized.nullable().default(null),
      vatNumber: z.string().nullable().default(null),
      doy: z.string().nullable().default(null),
      gemi: z.string().nullable().default(null),
      registeredAddress: z.string().nullable().default(null),
    })
    .nullable()
    .default(null),
});

/**
 * Per-client CSS-variable overrides, layered over `globals.css`'s `:root`
 * block by `src/lib/theme.ts`. This is the rebrand seam: without it every
 * instance ships instance #1's gold-on-near-black.
 *
 * Validated, not trusted — the same reason `ClockTime` is. These strings are
 * written into a `<style>` element on every page of the site, so a value
 * carrying `<`, `;` or `{` is a content file rewriting the document. Caught
 * here it is a build failure naming the offending token; caught nowhere it is
 * a published page.
 */
/** A font a client's theme can name (plan 26 §5.1), keyed under `Theme.fonts`
 * e.g. `"heading"`/`"body"`. */
const FontRef = z.object({
  family: z.string(), // e.g. "Inter", "Playfair Display"
  source: z.enum(["google", "custom", "system"]),
  url: z.string().nullable().default(null), // custom upload path, content/media/fonts/…
  fallback: z.string(), // CSS fallback stack, e.g. "sans-serif"
  /**
   * The weights to load (engine-doctor-parity spec §3.1), passed to the
   * generated `next/font` call as `weight`. `next/font/google` requires them
   * for a non-variable family — omitting them on one fails the build with
   * next's own error naming the family — so leave `[]` only for a variable
   * one. Manrope is variable, but the doctor document lists 300/400/700
   * anyway, as the fork does.
   */
  weights: z.array(z.number().int()).default([]),
});

/**
 * A named text style (plan 26 §5.3) — "Heading 1," "Body," etc., defined
 * once and applied per element. `colorToken` is a string reference into
 * `Theme.tokens`, validated by `ContentSchema`'s document-level
 * `superRefine` below (the same pattern as a `BlockRefSection`'s `$ref`) —
 * a field-level check can't see the sibling `tokens` map. Every `tokens`
 * entry is a `{light, dark}` pair, so a text style's rendered color
 * automatically follows `prefers-color-scheme` the moment the token it
 * references does — nothing about `TextStyle` itself needs to know about
 * light/dark.
 *
 * `sizeRem`, `lineHeight` and `colorToken` are optional (spec §3.2): a style
 * sets only what it names, so it can set weight alone — the doctor fork's
 * h1–h3 rule is weight-only. Additive for every older document, but a
 * weight-only style written by a newer engine fails validation in an older
 * one that still requires them; `textStyles` is empty in every document
 * today, so that is accepted.
 */
const TextStyle = z.object({
  fontRef: z.string(), // key into theme.fonts, e.g. "heading"
  sizeRem: z.object({ desktop: z.number(), tablet: z.number(), mobile: z.number() }).optional(),
  weight: z.number().int(),
  lineHeight: z.number().optional(),
  letterSpacing: z.number().default(0),
  colorToken: z.string().optional(), // references a key in theme.tokens
});

/** A token's light- and dark-mode values (plan 14 §4a.6/task 14)
 * — every token requires both, no implicit single-value fallback. See
 * `src/lib/theme.ts`'s `themeStyleSheet()` for how the pair renders. */
const ThemeTokenPair = z.object({
  light: z.string().regex(TOKEN_VALUE, "must not contain <, >, {, }, ; or a backslash"),
  dark: z.string().regex(TOKEN_VALUE, "must not contain <, >, {, }, ; or a backslash"),
});

/** One group's letter case: `"upper"` (capitals, the engine's look) or `"normal"` (the text as typed). */
const LetterCase = z.enum(["upper", "normal"]);

const Theme = z.object({
  tokens: z
    .record(
      z.string().regex(TOKEN_NAME, 'must be a CSS custom property name such as "--gold"'),
      ThemeTokenPair,
    )
    .prefault({}),
  fonts: z.record(z.string(), FontRef).prefault({}), // keyed "heading" | "body" | …
  textStyles: z.record(z.string(), TextStyle).prefault({}), // keyed "heading1" | "body" | …
  /**
   * The root font size as a percentage of the browser's default (`106.25` →
   * `html { font-size: 106.25% }`, the doctor fork's), scaling every rem on
   * the site. `null` (the default) leaves the browser default untouched, so a
   * site that sets none renders as before.
   */
  baseFontSize: z.number().positive().nullable().default(null),
  /**
   * The «Κεφαλαία» switch (plan 49): per group of text the engine draws in capitals, `"normal"` draws it in
   * ordinary letters instead (`letterCaseStyleSheet`, src/lib/theme.ts). An absent group, or `"upper"`, keeps the
   * capitals. Optional, not prefaulted: the editor saves the parsed document, and a `letterCase: {}` written into
   * every saved document would stop an older engine's build (`check-dropped-keys`) for a field nobody set.
   */
  letterCase: z
    .object({
      titles: LetterCase.optional(),
      menu: LetterCase.optional(),
      buttons: LetterCase.optional(),
      labels: LetterCase.optional(),
    })
    .optional(),
  /**
   * The «Ανάγνωση κειμένου» choice (RS-UI-S27; `readingStyleSheet`, src/lib/reading-style.ts): `comfortable` holds running
   * text near 66 letters per line with body text at 18 px or more. An absent key renders exactly as before. Optional, not
   * prefaulted, like `letterCase`: the editor saves the parsed document, so an older document gains no key and its saved
   * bytes do not change.
   */
  reading: z.enum(READING_STYLES).optional(),
  /**
   * RS-UI-STYLE: the «Ύφος ιστότοπου» last applied (`src/lib/site-style.ts`); a record for the editor only, read by no
   * renderer. Absent = «Κλασικό». Optional, not prefaulted, like `letterCase`.
   */
  siteStyle: z.enum(STORED_SITE_STYLES).optional(),
  /**
   * The roundness of the site (DRK1112; `shapeStyleSheet`, src/lib/theme-shape.ts): the corners of cards and boxes,
   * the shape of the buttons and the menu bar's look. An absent key, or the keyword that names today's look
   * (`standard`, `pill`, `bar`), renders exactly as before. Optional, not prefaulted, like `letterCase`: the editor
   * saves the parsed document, and a `shape: {}` written into every saved document would stop an older engine's build
   * (`check-dropped-keys`) for a field nobody set.
   */
  shape: z
    .object({
      corners: z.enum(SHAPE_CORNERS).optional(),
      buttons: z.enum(SHAPE_BUTTONS).optional(),
      menuBar: z.enum(SHAPE_MENU_BARS).optional(),
    })
    .optional(),
  /**
   * The site's motion (DRK1112; `motionStyleSheet`, src/lib/motion.ts): `off`, `calm` or `lively`. An absent level
   * renders exactly as before (the engine's present reveal and hover values). Optional, not prefaulted, like `shape`.
   * `components` (RS-ANIM-02): the site's animation per component kind (button, card, image, icon), resolved by the
   * server into each matching element's own attributes (`src/lib/animation/components.ts`).
   */
  motion: z
    .object({
      level: z.enum(MOTION_LEVELS).optional(),
      /** RS-SITE-LOOK-01: milliseconds added to every entrance that sets no duration of its own (`resolveEnterExtra`, src/lib/motion.ts). */
      enterExtra: z.number().int().min(0).max(ENTER_EXTRA_MAX).multipleOf(ENTER_EXTRA_STEP).optional(),
      components: ComponentAnimations.optional(),
    })
    .optional(),
  /**
   * The look of the sections (RS-SITE-LOOK-01; `sectionLookStyleSheet`, src/lib/section-look.ts): `background`, a band
   * behind each content section (`pattern` alternate or flow, 1 to 3 theme colours, a soft or hard `edge`), and `focus`,
   * the dimming of the sections away from the middle of the window while the page scrolls. Absent = today's output byte
   * for byte. Optional, not prefaulted, like `shape`.
   */
  sections: z
    .object({
      background: z
        .object({
          pattern: z.enum(SECTION_BAND_PATTERNS),
          colors: z.array(z.enum(SECTION_BAND_COLORS)).min(1).max(SECTION_BAND_MAX_COLORS),
          edge: z.enum(SECTION_BAND_EDGES),
          /** How much of the brand colour the `tint` band colour holds (`TINT_PERCENTS`, section-look.ts); absent = soft (8%). */
          tint: z.enum(TINT_STRENGTHS).optional(),
          /** The tint's own percent of brand colour (0-40), in place of the keyword's; absent = the keyword's. */
          tintPercent: z.number().int().min(TINT_PERCENT_RANGE.min).max(TINT_PERCENT_RANGE.max).optional(),
          /** The soft blend's length in px (20-300), in place of 180; absent = 180. */
          blendLength: z.number().int().min(BLEND_LENGTH_RANGE.min).max(BLEND_LENGTH_RANGE.max).optional(),
        })
        .optional(),
      focus: z.enum(SECTION_FOCUS_MODES).optional(),
      /** How hard the focus fades (`FOCUS_STRONG_*`, section-look.ts); absent = soft, today's fade. */
      focusStrength: z.enum(FOCUS_STRENGTHS).optional(),
      /** The lowest visibility of a faded block, percent (0-90); absent = the strength's (40, strong 20). */
      focusFloor: z.number().int().min(FOCUS_FLOOR_RANGE.min).max(FOCUS_FLOOR_RANGE.max).optional(),
      /** Where the lowest visibility is reached, percent of the visible area's height from its middle (10-50); absent = the strength's (50, strong 33.3). */
      focusReach: z.number().int().min(FOCUS_REACH_RANGE.min).max(FOCUS_REACH_RANGE.max).optional(),
    })
    .optional(),
});

const Contact = z.object({
  phone: PhoneNumber,
  /**
   * The mobile behind the WhatsApp / Viber buttons (plan 33). Never printed as text, never a `tel:` link, never in
   * JSON-LD: the visible, callable number stays `phone`. `null` = no chat buttons. The links are derived from it
   * (`messengerLinks`, src/lib/messengers.ts), never stored, and never a `socials` key.
   */
  mobile: MobileNumber.nullable().default(null),
  /** Which chat buttons to show for `mobile` (untick Viber when the number has none). Both on by default. */
  mobileApps: z
    .object({
      whatsapp: z.boolean().default(true),
      viber: z.boolean().default(true),
    })
    .prefault({}),
  email: Email.nullable().default(null),
  address: z.object({
    street: z.string(),
    zip: z.string(),
    area: z.string(),
    city: z.string(),
    full: z.string(),
    /**
     * The English spelling of the street, area and city for the /en pages (plan 42; `localizedAddress`,
     * src/lib/address.ts). Optional and never defaulted: a document without them parses, saves and renders as
     * before, and a part left out shows its Greek text on the English pages.
     */
    streetEn: z.string().optional(),
    areaEn: z.string().optional(),
    cityEn: z.string().optional(),
    /**
     * The region of the address as the structured data states it (`PostalAddress.addressRegion`, SEO-13), e.g.
     * «Αττική». Never shown on a page. Optional and never defaulted: a document without it parses, saves and
     * publishes without an `addressRegion` (none is declared).
     */
    region: z.string().optional(),
  }),
  coords: z
    .object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) })
    .nullable()
    .default(null),
  hours: z.array(DayHours).default([]),
  /**
   * Days the office is closed whatever the weekly `hours` say (a holiday, leave): `from` and `to` are the first and the
   * last closed day, both included, as `YYYY-MM-DD` in Athens time. The «open now» line of the contact section reads them
   * (`hoursStatusAt`, UXF2-B6-B). Empty by default, so a site without any is unchanged.
   */
  closures: z.array(z.object({ from: IsoDate, to: IsoDate, label: Localized.optional() })).default([]),
  socials: z
    .object({
      instagram: Url.nullable().default(null),
      facebook: Url.nullable().default(null),
      tiktok: Url.nullable().default(null),
      /** A professional/practice profile — the doctor fork already stores it;
       * this schema stripped it on parse until now (spec §3.5). */
      linkedin: Url.nullable().default(null),
      // The four platforms plan 33 added. The key list is `SOCIAL_PLATFORMS` (src/lib/socials.ts), which
      // schema.test.ts holds this object to. Never a chat-app key (WhatsApp, Viber): `buildSameAs` publishes
      // every value here as JSON-LD `sameAs`, and chat links are derived from `contact.mobile` instead.
      youtube: Url.nullable().default(null),
      x: Url.nullable().default(null),
      threads: Url.nullable().default(null),
      pinterest: Url.nullable().default(null),
    })
    .prefault({}),
});

/** Functional third-party hookups (plan 18). Cal.com is an optional extra. */
const Integrations = z
  .object({
    calcom: z
      .object({
        username: z.string().nullable().default(null),
        eventType: z.string().nullable().default(null),
      })
      .prefault({}),
    brevo: z
      .object({
        listId: z.union([z.string(), z.number()]).nullable().default(null),
        /** Brevo dashboard-configured Double Opt-In email template id (plan
         * 18 §3 task 4) — required by `/v3/contacts/doubleOptinConfirmation`
         * alongside `listId`; unset means the newsletter route answers 503
         * `newsletter_unavailable`, same as an unset `listId` does. */
        doiTemplateId: z.number().nullable().default(null),
        /** The slug of the page a visitor lands on after clicking Brevo's
         * confirmation link (plan 39 task 3), in the visitor's language;
         * `null`, or a page the site no longer serves, is the site's root, as
         * before the field existed. Chosen from a list of the site's pages in
         * the editor, never typed. */
        returnPage: z.string().nullable().default(null),
      })
      .prefault({}),
    /** Cloudflare Turnstile site key for the forms builder (plan 23 §2) — an
     * optional extra, null unless a form is actually published. */
    turnstile: z
      .object({
        siteKey: z.string().nullable().default(null),
      })
      .prefault({}),
    /** Whether `POST /api/forms/:formId` may actually send email (plan 23 — the
     * feature flag for the `send_email` binding). Fails closed: `false` until
     * the site's domain is onboarded to Cloudflare Email Service and a
     * Turnstile secret exists (h23-09), so a site that has neither still builds
     * and shows its form. Two readers, one flag: a page's `contact-form` section
     * renders inert while it is off, and the Worker answers 503
     * `delivery_disabled` before it parses or verifies anything. */
    formDelivery: z
      .object({
        enabled: z.boolean().default(false),
        /** Where the site's contact form sends its messages (RS-UX-FIX-06). Optional and absent in older
         * documents: empty means the contact e-mail is used. Only «Δημοσίευση» reads it, to write the Worker's
         * `send_email` destination in `wrangler.jsonc`; no section reader hands it to a page, so it never
         * reaches the public site. */
        recipient: Email.optional(),
      })
      .prefault({}),
    /** Cloudflare Web Analytics (plan 25 §3 task 1). `enabled` is a client
     * preference — it defaults true so nothing has to be flipped once a
     * token is provisioned — but the real safety switch is `beaconToken`
     * defaulting to `null`: the beacon loader (`src/lib/analytics-gate.ts`)
     * gates on both, so an un-provisioned site never tries to load a beacon
     * with no token regardless of `enabled`. */
    analytics: z
      .object({
        enabled: z.boolean().default(true),
        beaconToken: z.string().nullable().default(null),
      })
      .prefault({}),
  })
  .prefault({});

/**
 * Outbound platform-profile links (plan 14/17). Every key is optional; the
 * site renders a link only when its URL is set (doctoranytime, google,
 * googleMaps, xrysosOdigos, vrisko).
 */
const Presence = z
  .object({
    google: Url.nullable().default(null),
    googleMaps: Url.nullable().default(null),
    doctoranytime: Url.nullable().default(null),
    xrysosOdigos: Url.nullable().default(null),
    vrisko: Url.nullable().default(null),
  })
  .prefault({});
export type Presence = z.infer<typeof Presence>;

/**
 * A single Google review, scraped with attribution (plan 04 §2). `text` is
 * stored verbatim in whatever language the reviewer wrote it — there is no
 * translation step for reviews, unlike `Localized` fields authored by the
 * owner. `sourceUrl` is what makes a `featuredReviews` entry a real,
 * traceable Google review rather than an anonymous quote (the whole point
 * of "rights-respectful… with attribution" per the plan's design note).
 *
 * `source` is the short platform label a review card prints beside the date
 * ("Google", "DoctorAnytime") and links to `sourceUrl` — the doctor fork
 * already stores it, and this schema stripped it on parse until now (spec
 * §3.6). Optional, so a scrape that names no platform still validates;
 * `planRatingSync`'s dedupe key (author, date, text hash) ignores it.
 */
const FeaturedReview = z.object({
  author: z.string(),
  stars: z.number().min(1).max(5),
  text: z.string(),
  originalDate: z.string(),
  sourceUrl: z.string(),
  source: z.string().nullable().default(null),
});
export type FeaturedReview = z.infer<typeof FeaturedReview>;

/**
 * One platform's own figures (plan 36, «Ανάγνωση αριθμών»): how many reviews it shows and their average on a
 * 0–5 scale (DoctorAnytime's 0–10 is halved when it is read). Written by the local editor's rating read-out,
 * together with the combined `count`/`average` and `asOf`; the reviews strip's note can quote each count.
 */
const RatingSourceFigures = z.object({
  count: z.number().int().min(0),
  average: z.number().min(0).max(5),
});
export type RatingSourceFigures = z.infer<typeof RatingSourceFigures>;

/** The platforms the rating read-out knows; optional, so a rating typed by hand has none. */
const RatingSources = z.object({
  doctorAnytime: RatingSourceFigures.optional(),
  google: RatingSourceFigures.optional(),
});
export type RatingSources = z.infer<typeof RatingSources>;

/**
 * Aggregate rating (plan 04). `featuredReviews` was removed 2026-09-05
 * (commit `5ee9125`) because nothing read it — quotes rendered from the
 * `reviews` section's own `testimonials` prop instead. Resurrected here by
 * `p04-02` alongside the new `candidates` pool, this time with a reader in
 * the same change (the readers' `getRating()`, `src/lib/readers-site.ts`, consumed by
 * `reviews-strip.tsx`/`reviews/page.tsx`) so it can't go stale unread again.
 *
 * `candidates` holds newly-scraped individual reviews awaiting owner
 * curation; `planRatingSync` (`p04-03`) only ever appends/dedupes into it.
 * `featuredReviews` is owner-curated only — populated by moving an entry out
 * of `candidates` in the client's own `/admin` (`p04-05`), never written to
 * directly by the scrape merge (rights-respectful: no mass-republish of
 * every scraped review, only what the owner chose to feature).
 */
const Rating = z
  .object({
    average: z.number().min(0).max(5),
    count: z.number().int().min(0),
    featuredReviews: z.array(FeaturedReview).default([]),
    candidates: z.array(FeaturedReview).default([]),
    /**
     * ISO date the figure was **captured** — not when it was written, and not
     * when the site was built. It is rendered as a localized month and year
     * beside the average on the home strip and /reviews, so:
     *
     * - no writer may invent it: carry a real capture date or leave it empty;
     *   an unprintable value drops the date rather than the rating.
     * - anything refreshing `average`/`count` must refresh this in the same
     *   write, or the page shows a fresh number under a stale month.
     *
     * There is deliberately **no** automatic staleness suppression (a closed
     * do-not-build decision): a build-time cut-off is anti-correlated
     * with need in a static export nobody rebuilds — the staler the figure,
     * the less likely a build is to run and notice — and the browser-clock
     * escape hatch `copyright.tsx` uses cannot apply to markup a crawler
     * reads. To withdraw the figure, set `rating` to null.
     */
    asOf: z.string(),
    /**
     * Each platform's own count and average, when the local editor's «Ανάγνωση αριθμών» filled them (plan 36). `count`/`average` above stay the figures every reader prints; these only
     * feed the reviews strip's `{doctorAnytime}`/`{google}` note placeholders. Absent on a hand-typed rating.
     */
    sources: RatingSources.optional(),
  })
  .nullable()
  .default(null);

/**
 * A section's props: untyped (each section type reads its own), except the «Μέγεθος» pair every section shares
 * (plan 42, `section-size.ts`): a stored `size` / `sizePhone` must be a known value. Absent keys stay valid, so a
 * document that never set a size parses as before.
 */
const SectionProps = z.record(z.string(), z.unknown()).superRefine((props, ctx) => {
  const problem = sizePropProblem(props);
  if (problem) ctx.addIssue({ code: "custom", path: [problem.prop], message: problem.message });
});

/**
 * The one section type whose props are typed: a «Σύνθεση» (`parts`, plan 42 phase 2) holds a part tree, checked by
 * its own schema and tree rules (`src/lib/parts/`). Run on a section and a block, which both know their type.
 */
function checkPartsSection(section: { type: string; props: Record<string, unknown> }, ctx: z.RefinementCtx): void {
  if (section.type !== PARTS_SECTION_TYPE) return;
  for (const issue of partsPropsIssues(section.props)) {
    ctx.addIssue({ code: "custom", path: ["props", ...issue.path], message: issue.message });
  }
}

/** A top-level, shareable `{type, props}` pair — see `blocks` on `coreShape`. */
const Block = z.object({
  type: z.string(),
  props: SectionProps.prefault({}),
  /**
   * Plan 15 task 12 — a hidden block models a popup/modal:
   * it is never placed inline in any page's `sections[]` (the editor's "add
   * section" flow excludes it), only opened by a
   * `FreeformElement.modalBlockId` reference. Defaults `false` so every
   * existing block — a normal, page-visible section — is unaffected.
   */
  hidden: z.boolean().default(false),
}).superRefine(checkPartsSection);

/**
 * A section authored inline on the page — today's only shape.
 *
 * `props` is deliberately untyped here — each section type owns its own
 * shape, read ad hoc by the component that renders it (`src/components/
 * sections/index.tsx`). One convention worth knowing about because it's
 * enforced outside this file, not by a zod check: a `reviews` section
 * testimonial's `props.sample: boolean` blocks the build once
 * `identity.noindex` is `false` — see `src/lib/content.ts`'s
 * `assertNoSampleContentOnIndexableSite()`, called from `getTestimonials()`.
 */
const InlineSection = z.object({
  type: z.string(),
  props: SectionProps.prefault({}),
  /**
   * Plan 34: `true` keeps the section on the page in the editor but leaves it
   * out of the published site (`resolveSections`, `findSection`,
   * `visibleSectionIndices` in `content-resolve.ts`). Optional with no default,
   * so a document that never hid anything parses and saves byte for byte as
   * before; the editor deletes the key on unhide. Not `Block.hidden` (a popup
   * block): this hides one placement.
   */
  hidden: z.boolean().optional(),
  /**
   * DRK1112: `"off"` keeps this one section still (no scroll entrance, no hover lift) whatever `theme.motion.level`
   * says. Optional with no default and one value, so a document that never set it parses and saves byte for byte as
   * before; the editor deletes the key when the section follows the site again.
   */
  motion: z.literal("off").optional(),
  /**
   * RS-ANIM-02: the section's animation (`SectionAnimation`, src/lib/animation/schema.ts): its entrance and the `stillOn` /
   * `reducedMotion` the elements inside inherit. Optional with no default, so a document that never set it parses and saves
   * byte for byte as before; the editor deletes the key when the section follows the site again.
   */
  animation: SectionAnimation.optional(),
}).superRefine(checkPartsSection);

/**
 * A section that points at a top-level `blocks` entry instead of inlining its
 * own `{type, props}` (plan 14 §4a.1/task 9), so a shared header or footer CTA
 * can be authored once and placed on many pages.
 *
 * `mode: "synced"` always renders the block's current `props` — editing the
 * block updates every page that references it. `mode: "copy"` renders this
 * entry's own `props` (seeded from the block at authoring time, then free to
 * diverge) and only falls back to the block's `props` while `props` is still
 * `null`. `$ref` is validated against `blocks` by `ContentSchema`'s
 * document-level `superRefine` below, since a per-field check can't see the
 * sibling `blocks` map.
 */
const BlockRefSection = z.object({
  $ref: z.string(),
  mode: z.enum(["synced", "copy"]),
  props: SectionProps.nullable().default(null),
  /** Hide this placement without deleting it — the same optional flag as `InlineSection.hidden`. */
  hidden: z.boolean().optional(),
});

const SectionEntry = z.union([InlineSection, BlockRefSection]);

/**
 * Per-page `<title>`/meta-description/og:image override (plan 20 task 9).
 * `.strict()` on purpose: `canonical` and `noindex` are deliberately absent
 * and must stay that way — canonical stays system-derived via
 * `pageAlternates`, and indexing stays the existing site-wide
 * `identity.noindex` switch. A typo'd `canonical`/`noindex` key here would
 * otherwise be silently dropped rather than rejected, and the author would
 * never learn it did nothing.
 *
 * It must also never gain a key an older engine does not know: `.strict()`
 * makes that older engine REJECT the whole document, not merely ignore the
 * key (engine-doctor-parity spec §2.2). New per-page data goes on `Page`
 * itself (see `nav` below), never in here.
 */
const PageSeo = z
  .object({
    title: Localized,
    description: Localized,
    /** Relative media path; falls back to `identity.logo`, then to no
     * share image at all (see `resolveOgImage`). */
    ogImage: z.string().nullable().default(null),
  })
  .strict();

/**
 * A generated share card comes as one file per locale (`npm run og:generate`: `og-el.png`,
 * `og-en.png`), but `pages[].seo.ogImage` is one string and `PageSeo` takes no new keys. So the
 * field names the DEFAULT locale's card, and every other locale reads the twin whose
 * `-<default locale>` file-name suffix is swapped: `content/media/og-el.png` becomes
 * `content/media/og-en.png` for `en`. A path that does not end in `-<default locale>.<ext>` (a photo,
 * an image of the author's own) is one image for every locale, untouched. Pure string work: it never
 * looks at the disk, so the twin has to exist (the generator writes both).
 */
export function ogImageForLocale(
  path: string | null | undefined,
  locale: string,
  defaultLocale: string,
): string | null {
  if (!path) return null;
  if (locale === defaultLocale) return path;
  const suffix = `-${defaultLocale}`;
  const dot = path.lastIndexOf(".");
  if (dot <= suffix.length || path.slice(dot - suffix.length, dot) !== suffix) return path;
  return `${path.slice(0, dot - suffix.length)}-${locale}${path.slice(dot)}`;
}

/**
 * Whether a URL or path names a vector image (`.svg`, `.svgz`, query and fragment ignored).
 * Facebook, WhatsApp, LinkedIn and X do not render an SVG `og:image`: a link previewed with one
 * gets no picture at all.
 */
export function isVectorImage(url: string): boolean {
  return /\.svgz?$/i.test(url.split(/[?#]/, 1)[0]);
}

/**
 * The og:image fallback chain (plan 20 task 9): a page's own `seo.ogImage`,
 * then the site's `identity.logo`. Takes already-resolved (e.g.
 * `mediaUrl()`-mapped) strings — it knows nothing about media paths — so it's
 * a plain first-truthy-wins pick, kept as its own function only so the
 * fallback order is unit-testable without a Next.js render.
 *
 * NEVER an SVG: a candidate that names one is skipped, so a document whose
 * `identity.logo` is an SVG (every doctor example's is) falls through.
 * `null` = the site has no share image and publishes none (plan 39 A2: the
 * template's old stock photo must never stand in for a doctor's card).
 */
export function resolveOgImage(
  pageOgImage: string | null | undefined,
  identityLogo: string | null | undefined,
): string | null {
  for (const candidate of [pageOgImage, identityLogo]) {
    if (candidate && !isVectorImage(candidate)) return candidate;
  }
  return null;
}

/** The key a menu group is known by: what `pages[].nav.group` points at. Kebab-case, so it is safe in a URL-ish id. */
const NavGroupKey = z
  .string()
  .regex(/^[a-z][a-z0-9-]*$/, "a group key is lowercase letters, digits and dashes, starting with a letter");

/**
 * A header menu group (`site.header.groups[]`): a parent — a disclosure button on desktop, an accordion row in
 * the mobile sheet — with no page of its own unless `page` names one. Pages join it through `pages[].nav.group`.
 * Groups and ungrouped header pages share one `order` line.
 */
const NavGroupDef = z.object({
  key: NavGroupKey,
  label: Localized,
  order: z.number().int(),
  /**
   * Where the group's GENERATED children come from, listed after the pages that name the group in `nav.group`:
   * "services" = the practice's services (`/services/<slug>`, doctor sites). null = pages only.
   */
  source: z.enum(["services"]).nullable().default(null),
  /**
   * Optional: the `pages[].slug` the group's own label links to — e.g. «Υπηρεσίες» opening `/services`, while a
   * separate chevron button opens the dropdown. Absent = the label is only the dropdown button, as before (absent,
   * not null, so a document that never set it saves byte for byte). A page that is not served (disabled, unknown)
   * leaves the label a plain button: fail open, like a page's unknown `nav.group`.
   */
  page: z.string().min(1).optional(),
});
export type NavGroupDef = z.infer<typeof NavGroupDef>;

/**
 * A page's place in the site's navigation (engine-doctor-parity spec §1.5) —
 * the header links, the mobile sheet and the footer's legal row are built from
 * `pages[].nav`, sorted by `order`. `area: "header"` lists the page in the
 * header (desktop and mobile); `"legal"` in the footer's legal row. `home`
 * carries an entry for its `label` alone: the mobile sheet's Home link is
 * always first and takes its wording from it, while the desktop header lists
 * `home` only when `site.header.homeLink` is set. `null` (the default) keeps a
 * page out of the navigation.
 *
 * `group` nests a header page under a menu group (`site.header.groups`, see
 * `NavGroupDef`); null is a top-level item.
 */
const NavEntry = z.object({
  label: Localized,
  order: z.number().int(),
  area: z.enum(["header", "legal"]),
  /** Header only: the `site.header.groups[].key` this page nests under; null = a top-level item. */
  group: NavGroupKey.nullable().default(null),
  /** Also list the page in a small link row of the footer, above the legal row. Written only while true (plan 71). */
  inFooter: z.boolean().optional(),
});
export type NavEntry = z.infer<typeof NavEntry>;

const WINDOWS_NAME_MESSAGE = "must not be a Windows device name (aux, con, nul, prn, com0-9, lpt0-9, also with ¹ ² ³)";

const BLOG_TERM_MESSAGE =
  'must not be empty, start or end with a space, be a Windows device name or contain < > : " / \\ | ? * # % (a category or tag name is a file name and an address of the build)';

/** Whether `name` can be a blog category or tag: a file name Windows can hold, and an address part (no `#`, no `%`). */
function isBlogTermName(name: string): boolean {
  return name !== "" && name.trim() === name && !/[#%]/.test(name) && isWindowsSafeFileName(name);
}

/** A blog category or tag: the build writes a file named after it and links to it, so it must be a safe name. */
const BlogTermName = z.string().refine(isBlogTermName, BLOG_TERM_MESSAGE);

/** A post's address and file name (`content/blog/<slug>.json`): the one slug shape, never a Windows device name. */
const PostSlug = z
  .string()
  .regex(SLUG_PATTERN, "must use small Latin letters, digits and single hyphens, like first-test-post")
  .max(SLUG_MAX_LENGTH)
  .refine(isWindowsSafeName, WINDOWS_NAME_MESSAGE);

/** The key two names share when they differ only in letter case or accents: Greek capitals are written without accents. */
function termKey(name: string): string {
  return name.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("el");
}

/** Two categories that differ only in letter case or accents are one folder on Windows, so they are duplicates; a tag twice in a post would show twice. */
function uniqueTermNames(kind: "category" | "tag") {
  return (names: string[], ctx: z.RefinementCtx): void => {
    const seen = new Set<string>();
    for (const [index, name] of names.entries()) {
      const key = termKey(name);
      if (seen.has(key)) {
        ctx.addIssue({
          code: "custom",
          path: [index],
          message: `duplicate ${kind} "${name}" — names must differ in more than letter case or accents`,
        });
      }
      seen.add(key);
    }
  };
}

const Page = z.object({
  /** The page's address and build file name: the one slug shape (`SLUG_PATTERN`), never a Windows device name. */
  slug: z.string().regex(SLUG_PATTERN).max(SLUG_MAX_LENGTH).refine(isWindowsSafeName, WINDOWS_NAME_MESSAGE),
  enabled: z.boolean().default(true),
  seo: PageSeo.nullable().default(null),
  /** Where this page appears in the navigation, or `null` for nowhere. */
  nav: NavEntry.nullable().default(null),
  /**
   * Editor only: the entry the page had when «Εμφάνιση στο μενού» was switched off, so switching it on gives back its name, place and order, after a reload too (AUD-01-c-001). Absent while unused, so a document saves byte for byte; the site reads only `nav`, and an older engine strips the key and keeps the page out of the menu.
   */
  navLeft: NavEntry.optional(),
  sections: z.array(SectionEntry).default([]),
});

/**
 * Building blocks for the "freeform" section type (plan 14 §4a.2/task 10,
 * wired up for real by plan 15 task 9) — an element grid a client can nudge,
 * on top of the default responsive layout (plan 14's decision 2).
 * `type`/`props` on `InlineSection`/`Block` stay
 * untyped (`z.string()`/`z.record(...)`) — a "freeform" entry's `props.
 * elements` is validated against `FreeformElement` at render/edit time by
 * its consumers instead: `src/components/sections/freeform.tsx` (the real
 * production renderer, registered in `src/components/sections/index.tsx`),
 * `/admin`'s `animations-behaviors.tsx` (the editor), and `/admin/preview`'s
 * `PreviewApp.tsx` (the editor's own preview simulation) — not a
 * `ContentSchema` branch, since every other section type's `props` is
 * equally untyped at that level.
 */
export const Breakpoint = z.enum(["desktop", "tablet", "mobile"]);
export type Breakpoint = z.infer<typeof Breakpoint>;

export const LayoutOverride = z.object({
  x: z.number().nullable().default(null),
  y: z.number().nullable().default(null),
  w: z.number().nullable().default(null),
  h: z.number().nullable().default(null),
  order: z.number().int().nullable().default(null),
  hidden: z.boolean().default(false),
});
export type LayoutOverride = z.infer<typeof LayoutOverride>;

/**
 * A small, fixed set of hover/entrance/scroll presets (plan 15 task 12) — never an open animation-authoring tool, just toggles.
 * Lives on `ElementLayout` rather than under `desktop`/`tablet`/`mobile`:
 * unlike a free-offset, which breakpoint has the operator's own free-offset
 * nudge, an element's animation choice doesn't vary by breakpoint.
 */
export const ElementAnimations = z
  .object({
    hover: z.enum(["none", "lift", "glow"]).default("none"),
    entrance: z.enum(["none", "fade", "slide-up"]).default("none"),
    scroll: z.enum(["none", "fade-in"]).default("none"),
  })
  .prefault({});
export type ElementAnimations = z.infer<typeof ElementAnimations>;

/**
 * A `FreeformElement`'s place in `elements[]` is the **only** authoritative
 * DOM/reading/heading order — screen readers, tab order, and crawlers all see
 * that array order and nothing else. `layout.<breakpoint>.order` only ever
 * sets CSS visual order (the `order` property) at that breakpoint; it must
 * never reorder `elements` itself. Losing this distinction is a trap
 * to keep in mind wherever the editor's drag-reorder UI is changed.
 */
export const ElementLayout = z
  .object({
    desktop: LayoutOverride.nullable().default(null),
    tablet: LayoutOverride.nullable().default(null),
    mobile: LayoutOverride.nullable().default(null),
    animations: ElementAnimations,
    /**
     * RS-ANIM-02: the element's animation (`Animation`, src/lib/animation/schema.ts). Optional with no default, so a
     * document that never set it is unchanged; when present it replaces `animations` (the old presets stay valid and
     * render as before until the editor changes the element).
     */
    animation: Animation.optional(),
  })
  .prefault({});
export type ElementLayout = z.infer<typeof ElementLayout>;

export const FreeformElement = z.object({
  id: z.string(),
  type: z.enum([
    "text",
    "image",
    "button",
    "link",
    "divider",
    "spacer",
    "gallery",
    "video",
    "map",
  ]),
  props: z.record(z.string(), z.unknown()).prefault({}),
  layout: ElementLayout,
  /**
   * Meaningful only for `type: "button" | "link"` (plan 15 task 12): the id of a top-level `blocks` entry to open as a popup/modal on
   * click. Reuses the existing `blocks` map rather than inventing a second
   * content model for modal bodies — see `Block.hidden` below for the other
   * half of the mechanism. `null` (the default) means the element's own
   * normal click behavior (a link's `href`, a button with no action).
   */
  modalBlockId: z.string().nullable().default(null),
});
export type FreeformElement = z.infer<typeof FreeformElement>;

/**
 * A content-editable icon reference (plan 26 §5.6): `"<setName>:<icon-id>"`,
 * e.g. `"lucide:phone"`. `setName` namespaces which bundled icon set the
 * reference resolves against — today only `lucide` is bundled
 * (`lucide-react`, already a dependency; its license is recorded at
 * `templates/_shared-media/icons/LICENSE-NOTE.md`) — so a future second set
 * doesn't collide with or require renaming existing content.
 *
 * `icon-id` is the set's own kebab-case id (Lucide's own naming, e.g.
 * `"alert-circle"`), not a PascalCase component name — resolving it to an
 * actual import is the consuming renderer's job, not this schema's: convert
 * to PascalCase (`"alert-circle"` -> `"AlertCircle"`) and look that up as a
 * named export of `lucide-react`, which is exactly the transform
 * `schema.test.ts`'s smoke test exercises against the real package.
 *
 * Exported as a primitive only — like `Breakpoint`/`ElementLayout`/
 * `FreeformElement` above, nothing in `ContentSchema` wires an icon-typed
 * prop into any element or section yet (plan 15/26's element system is what
 * will), so there is no live call site to point at today.
 */
export const IconRef = z
  .string()
  .regex(/^[a-z0-9-]+:[a-z0-9-]+$/, 'must be "<setName>:<icon-id>", e.g. "lucide:phone"')
  .nullable();
export type IconRef = z.infer<typeof IconRef>;

/**
 * Self-expiring site-wide banner (owner-set `showUntil`, chrome hides it after).
 * Plan 34 added two optional keys whose defaults the reader applies
 * (`readers.getAnnouncement`), never the schema, so a saved document gains no
 * key it did not have: `tone` (`"info"` = the bar as always, `"warning"` = an
 * amber bar) and `showFrom` (a date; the bar stays hidden in the visitor's
 * browser until that day, `hasStarted` in `src/lib/announcement.ts`).
 */
const Announcement = z
  .object({
    enabled: z.boolean().default(false),
    message: Localized.nullable().default(null),
    link: z.string().nullable().default(null),
    showUntil: z.string().nullable().default(null),
    tone: z.enum(ANNOUNCEMENT_TONES).optional(),
    showFrom: z.string().nullable().optional(),
  })
  .nullable()
  .default(null);

/**
 * Blog posts (plan 14 §4a.3/task 11) are modeled as files sibling to
 * `content.json` — `content/blog/_index.json` (a `BlogIndex`) plus one file
 * per post (a `BlogPost`) — never as entries inside `pages[]`. Publishing one
 * post must never re-serialize the whole site's `content.json`. Deliberately
 * outside `ContentSchema`'s parse tree: `ContentSchema.parse()` has zero
 * knowledge of any post file, and validates independently of whether any
 * exist. `blog: BlogSettings` below is the only field on the core object
 * itself — a switch plus enough config to build `/blog` routes, not the
 * content. Schema + empty fixture only here; the loader/editor/UI that reads
 * these files is plan 24's.
 */
export const BlogIndexEntry = z.object({
  /**
   * The post's permanent URL segment (`/blog/<slug>`) — permanent because
   * plan 24 §2 Task 4's routes have no redirect mechanism: renaming a
   * published post's `slug` silently splits its historical Cloudflare Web
   * Analytics data across the old and new URLs with no path forward for
   * the old one (confirmed URL-stability invariant, plan 24 §2 Task 8 — the
   * routes ARE stable/unique across rebuilds of unchanged content; this is
   * about content authors changing the content). A future post-editing
   * screen (plan 15/26) should warn on an edit to a published post's slug,
   * not just allow it silently.
   */
  slug: PostSlug,
  title: Localized,
  excerpt: Localized,
  coverImage: z.string().nullable().default(null),
  tags: z.array(BlogTermName).superRefine(uniqueTermNames("tag")).default([]),
  categories: z.array(BlogTermName).default([]),
  status: z.enum(["draft", "published"]),
  publishedAt: z.string().nullable().default(null),
  updatedAt: z.string(),
});
export type BlogIndexEntry = z.infer<typeof BlogIndexEntry>;

export const BlogIndex = z.array(BlogIndexEntry).superRefine(uniqueSlugs("post"));
export type BlogIndex = z.infer<typeof BlogIndex>;

/**
 * `body: SectionEntry[]` (plan 24 Task 1/§2) — the exact same shape as
 * `Page.sections`, so a post body renders through the identical
 * `SectionRenderer`/registry every page already uses, `blocks`/`$ref`
 * included. Plan 14 §4a.3 originally sketched this as plain bilingual text
 * ("a richer block array is a later cut"); this is that cut.
 */
export const BlogPost = BlogIndexEntry.extend({
  body: z.array(SectionEntry),
  seo: PageSeo.nullable().default(null),
});
export type BlogPost = z.infer<typeof BlogPost>;

/** The blog's URL prefix (`blog-path.ts`, kept light for the editor bundle). */
export { BLOG_BASE_PATH } from "./blog-path";

const BlogSettings = z
  .object({
    enabled: z.boolean().default(false),
    categories: z.array(BlogTermName).superRefine(uniqueTermNames("category")).default([]),
  })
  .prefault({});
type BlogSettings = z.infer<typeof BlogSettings>;

/**
 * `content/media/_index.json` (plan 14 §4a.4/task 12), keyed by the same
 * relative path every `photo`/`coverImage`/`logo` field already stores (e.g.
 * "content/media/portrait.png"). Purely additive metadata, not a manifest
 * gate: a media file on disk with no entry here is not a parse error and not
 * a missing-file error — it just has no known alt text/dimensions yet. This
 * index is standalone, outside `ContentSchema`'s parse tree, exactly like
 * `BlogIndex` above.
 */
const MediaIndexEntry = z.object({
  alt: Localized.nullable().default(null),
  width: z.number().int().nonnegative().nullable().default(null),
  height: z.number().int().nonnegative().nullable().default(null),
  sizeBytes: z.number().int().nonnegative().nullable().default(null),
});
type MediaIndexEntry = z.infer<typeof MediaIndexEntry>;

export const MediaIndex = z.record(z.string(), MediaIndexEntry);
export type MediaIndex = z.infer<typeof MediaIndex>;

/**
 * The forms-builder contract (plan 23 §2/Task 1) — the typed shape the
 * Worker (`src/worker/forms.ts`) and the editor target.
 * Purely additive: `forms` defaults to `[]`, so a `content.json` with no
 * `forms` key at all is unaffected and renders no form/reaches no endpoint.
 * `ContentSchema` only validates the *definition* here, never a
 * *submission* — a submitted value (e.g. a dropdown pick) is validated by
 * the Worker against a resolved `FormDefinition` at request time (§3.2).
 */
export const FormFieldType = z.enum([
  "text",
  "email",
  "phone",
  "message",
  "dropdown",
  "checkbox",
  "date",
  "file",
]);
export type FormFieldType = z.infer<typeof FormFieldType>;

/** A dropdown option. `id` is the stable, machine-validated value; `label`
 * is what renders — validating a submission against `label` would break the
 * moment a translator edits the Greek/English copy, so validate against
 * `id` only. */
export const FormFieldOption = z.object({
  id: z.string(),
  label: Localized,
});
export type FormFieldOption = z.infer<typeof FormFieldOption>;

export const FormField = z.object({
  id: z.string(),
  type: FormFieldType,
  label: Localized,
  required: z.boolean().default(false),
  placeholder: Localized.nullable().default(null),
  /** Help drawn under the label, always visible (a placeholder vanishes while typing); the control's `aria-describedby` names it.
   * Optional (not defaulted to null): a field saved before this key existed stays byte for byte as it was. */
  hint: Localized.nullable().optional(),
  /** Meaningful only when `type === "dropdown"`. */
  options: z.array(FormFieldOption).default([]),
});
export type FormField = z.infer<typeof FormField>;

export const FormDefinition = z.object({
  id: FormId,
  name: Localized,
  fields: z.array(FormField).default([]),
  submitLabel: Localized.nullable().default(null),
  successMessage: Localized.nullable().default(null),
});
export type FormDefinition = z.infer<typeof FormDefinition>;

/** One CV timeline entry (education/experience/collaborations/memberships/publications). */
const CvEntry = z.object({
  title: Localized,
  /** Organization/institution, when applicable. */
  subtitle: Localized.nullable().default(null),
  /** Display string, e.g. "2023–σήμερα" / "2023–present" — Localized because the "present"/"σήμερα" wording differs per locale. */
  period: Localized.nullable().default(null),
  /** Plan 36 WP0: a link for the entry, e.g. a publication's DOI or PubMed page (a full http(s) URL).
   * Optional with no default (no key written on save); absent or null = no link. */
  url: Url.nullable().optional(),
});

/**
 * A service's URL segment (`/services/<slug>`), a static-export file name and
 * the React key. Lowercase latin letters and digits separated by single
 * hyphens (`SERVICE_SLUG_PATTERN`, shared with the editor and the scripts).
 * Deliberately strict: a Greek or spaced slug would produce an unreachable
 * file.
 */
const ServiceSlug = z
  .string()
  .regex(
    SERVICE_SLUG_PATTERN,
    'must be lowercase latin letters and digits separated by single hyphens, e.g. "prostate-exam"',
  )
  .refine(isWindowsSafeName, WINDOWS_NAME_MESSAGE);

/**
 * Per-service `<title>`/meta-description override. Every field optional (an
 * owner usually overrides one). `.strict()` for the same reason `PageSeo` is
 * (above): a typo'd key must fail, not vanish. No `ogImage`: a service page
 * inherits the site's og:image.
 */
const ServiceSeo = z
  .object({
    title: Localized.nullable().default(null),
    description: Localized.nullable().default(null),
  })
  .strict();

/** Plan 36 WP0: one titled part of a service page's long text (`text` follows `body`'s paragraph rule). */
const ServiceSection = z.object({ heading: Localized, text: Localized });

/** Plan 36 WP0: one question and its answer on a service page. */
const ServiceFaq = z.object({ q: Localized, a: Localized });

/** Doctor vertical payload (fleshed out in plan 17). */
const DoctorPractice = z.object({
  doctorName: Localized,
  specialty: Localized,
  credentials: z
    .array(
      z.object({
        title: Localized,
        year: z.number().int().nullable().default(null),
        institution: LocalizedFromText.default({ el: "", en: "" }),
      }),
    )
    .default([]),
  services: z
    .array(
      z.object({
        slug: ServiceSlug,
        name: Localized,
        /** Card text, the service page's lead paragraph and the meta-description fallback. */
        description: Localized,
        duration: z.number().int().nullable().default(null),
        /** Small pictogram, e.g. "content/media/services/cystoscopy.svg". */
        icon: z.string().nullable().default(null),
        /** Hero photo of the service page, "content/media/…". null -> the page shows a
         * tinted placeholder panel with `icon` (else the `services` section's `defaultIcon`). */
        image: z.string().nullable().default(null),
        /** Alt text for `image`. null -> decorative (alt=""). */
        imageAlt: Localized.nullable().default(null),
        /** «Ελεύθερη» (`"free"`): `image` is drawn whole, with no frame (IMAGE-FRAME-DESIGN §3.2). Optional with no default: absent = framed, and a saved document gains no key. */
        imageFrame: z.enum(IMAGE_FRAMES).optional(),
        /** The same choice for `icon` (the card's badge, or the photo card when the icon is a photo). */
        iconFrame: z.enum(IMAGE_FRAMES).optional(),
        /** The page's long text: plain text, paragraphs separated by a blank line (the
         * `prose` section's convention). null -> the page shows `description` alone. */
        body: Localized.nullable().default(null),
        seo: ServiceSeo.nullable().default(null),
        /** Plan 34: the heading this service is listed under when the `services` section groups
         * its cards («Παθήσεις», «Θεραπείες»). Optional with no default (no key written on save);
         * absent or null = not grouped. */
        group: Localized.nullable().optional(),
        /** Plan 36 WP0 — the procedure-page fields. All optional with no default, so a saved document gains
         * no key: the page's titled parts after `body`; its questions and answers; the services it points
         * to, by slug (curated "related", the editor warns about one that names no service); and the day
         * the text was last reviewed. */
        sections: z.array(ServiceSection).optional(),
        faq: z.array(ServiceFaq).optional(),
        related: z.array(ServiceSlug).optional(),
        reviewedAt: IsoDate.nullable().optional(),
      }),
    )
    .superRefine(uniqueSlugs("service"))
    .default([]),
  insurance: z.array(LocalizedFromText).default([]),
  languages: z.array(z.string()).default([]),
  registrationNo: LocalizedFromText.nullable().default(null),
  /** Plan 36 WP0: the medical association the registration number belongs to, e.g. «Ιατρικός Σύλλογος
   * Αθηνών». Optional with no default; absent or null = not stated. */
  association: Localized.nullable().optional(),
  /** Plan 36 WP0: the specialty as a schema.org `MedicalSpecialty` member (`src/lib/medical-specialty.ts`),
   * for the structured data; `specialty` stays the text a visitor reads. Optional with no default. */
  medicalSpecialty: z.enum(MEDICAL_SPECIALTIES).nullable().optional(),
  /** Short expertise/focus-area chips, distinct from the fuller `services` list. */
  expertise: z.array(Localized).default([]),
  /** Structured CV, rendered by the `cv` section — each group auto-hides when empty. */
  cv: z
    .object({
      education: z.array(CvEntry).default([]),
      experience: z.array(CvEntry).default([]),
      collaborations: z.array(CvEntry).default([]),
      memberships: z.array(CvEntry).default([]),
      publications: z.array(CvEntry).default([]),
    })
    .prefault({}),
});

/**
 * A server-side 301/302. Emitted to `out/_redirects`
 * (Cloudflare's Pages-inherited syntax) by `scripts/emit-redirects.mjs`,
 * which also guards against a `from` that collides with a live page's own
 * canonical path — a check that belongs in that build-time script, not here,
 * since "live path" means the locale-prefixed route Next actually built,
 * which this schema has no way to compute.
 */
const Redirect = z.object({
  from: z.string(),
  to: z.string(),
  permanent: z.boolean().default(true),
});

/**
 * Site chrome copy (engine-doctor-parity spec §2.3) — the strings the header,
 * footer and 404 page print that belong to no page and to no section: the
 * header's call-to-action, the footer's blurb and newsletter block, the
 * not-found message. Typed `{el, en}` fields next to what they describe, so a
 * client's chrome is content, not template text in the messages file. An
 * empty field omits its element.
 *
 * Every field is defaulted (`.prefault`), so a document with no `site` at all
 * keeps validating and parses to the neutral defaults below.
 * `footer.newsletter: null` means the footer has no newsletter column;
 * `enabled: false` hides it but keeps the copy. `notFound` feeds the root
 * `src/app/global-not-found.tsx` (served as `out/404.html`) as well as
 * `[locale]/not-found.tsx`.
 *
 * Version skew: an engine that predates `site` strips it on parse (a plain
 * `z.object` drops unknown keys), and that instance's own `/admin` publish
 * would then persist the stripped document — so write `site` into an instance
 * only once it runs an engine that knows the field.
 */
const Site = z
  .object({
    header: z
      .object({
        /** The header's call-to-action button (a doctor's «Ραντεβού» → their
         * DoctorAnytime page). `href` is any link — a site path or an absolute
         * URL; an external one opens in a new tab. `null` renders no button. */
        cta: z.object({ label: Localized, href: z.string() }).nullable().default(null),
        /** Whether `identity.brandLine` prints under the wordmark. The fork's
         * header has no tagline (its footer does). */
        showBrandLine: z.boolean().default(true),
        /** How the header and the menu sheet look below `lg` (plan 33): "start" = today, "centered" = hamburger left, mark centred. */
        mobileLayout: z.enum(MOBILE_LAYOUTS).default("start"),
        /** The phone menu (plan 42): "drawer" = the side panel, "bar" = a scrolling row under the header, "tabs" = a
         *  bottom tab bar. Optional with no default: absent is "drawer", and a document that never set it keeps no key. */
        mobileMenu: z.enum(MOBILE_MENUS).optional(),
        /** Whether the header draws the name beside the logo: "auto" = where the row has room (absent means the same, and
         *  a document that never set it keeps no key), "never" = screen-reader text only (`header-fit.ts`). */
        nameBesideLogo: z.enum(NAME_BESIDE_LOGO_SETTINGS).optional(),
        /** RS-UI-HDR-OVER: the menu bar sits see-through over a first screen that fills the width (header-over-hero-css.ts)
         *  until the visitor scrolls. Optional with no default: absent = the solid bar, and a document that never set it
         *  keeps no key. */
        overHero: z.boolean().optional(),
        /** Over a light-ink first screen under `overHero`: true = the logo keeps its colours on a small white circle, absent
         *  = it is painted white (header-over-hero-css.ts). Optional with no default, like `overHero`. */
        logoBacking: z.boolean().optional(),
        /** Menu groups (non-link parents) — see `NavGroupDef`. */
        groups: z.array(NavGroupDef).default([]),
        /** List «Αρχική» in the desktop menu too, in its own `order` (0 = first). The mobile sheet always lists it. */
        homeLink: z.boolean().default(false),
      })
      .prefault({}),
    footer: z
      .object({
        blurb: Localized.prefault({ el: "", en: "" }),
        newsletter: z
          .object({
            enabled: z.boolean().default(true),
            title: Localized.prefault({ el: "", en: "" }),
            body: Localized.prefault({ el: "", en: "" }),
            /** The line under the form's e-mail box, before the privacy link that always follows it (plan 39):
             *  absent or empty is the engine's default consent sentence (messages `consent.newsletterNotice`). Written only once it says
             *  something, so a document that never set it saves as before. */
            consentText: Localized.optional(),
            /** The message after a sign-up (e.g. «check your e-mail to confirm»); absent or empty is the
             *  engine's «Σας στείλαμε ένα email. Πατήστε τον σύνδεσμο…». Written only once it says something. */
            successMessage: Localized.optional(),
            /** UXF-39: where the footer's newsletter shows: "all" (absent reads "all") or "home-contact" (the home and contact pages only,
             *  so the privacy and service pages draw no sign-up form and no Turnstile check). Optional with no default, so a document that
             *  never set it parses and saves as before. */
            pages: z.enum(NEWSLETTER_PAGES).optional(),
          })
          .nullable()
          .default(null),
        /** The "{area}, {city}" line under the address. */
        showLocation: z.boolean().default(true),
        /**
         * Opt-in: the doctor's registry line («Αρ. Μητρώου … · association», from `practice.registrationNo` and
         * `practice.association`) over the footer's legal strip. Off by default, so a site only shows it once its
         * owner has checked the number and the association.
         */
        showRegistry: z.boolean().default(false),
        /**
         * Opt-in (plan 42): «Τελευταία ενημέρωση: {μήνας έτος}» in the footer's legal strip, from the build date —
         * the Greek medical code (ν.3418/2005 άρθρο 18) asks a doctor's site to show when it was last updated. Off
         * by default, so an existing site renders exactly as before.
         */
        showUpdated: z.boolean().default(false),
        /**
         * The footer's round link icons (DoctorAnytime, chat apps, social profiles) in their apps' own colours:
         * "off" (default, today's neutral circles), "hover" or "always" (`src/lib/brand-colors.ts`).
         */
        brandIcons: z.enum(BRAND_ICON_MODES).default("off"),
        /** RS-UI-V07: "columns" (absent, today's footer) or "wordmark" (the office's name large at the bottom). Optional with no default, so a document that never set it parses and saves as before. */
        layout: z.enum(FOOTER_LAYOUTS).optional(),
      })
      .prefault({}),
    notFound: z
      .object({
        title: Localized.prefault({ el: "", en: "" }),
        body: Localized.prefault({ el: "", en: "" }),
      })
      .prefault({}),
    /**
     * Plan 34: the mobile action bar — call / book / directions buttons fixed to the
     * bottom of small screens. Only the switch and the chosen buttons are stored; each
     * button's link comes from the contact, header and presence fields
     * (`src/lib/site-actions.ts`). Optional with no default: a document without it
     * reads `{enabled: false, items: ["call", "book", "directions"]}`
     * (`readers.getMobileBar`) and saves without the key.
     */
    mobileBar: z
      .object({
        enabled: z.boolean(),
        items: z.array(z.enum(MOBILE_BAR_ITEMS)),
        /** UXF-39: the booking button's own text. A new doctor site is written with «Ραντεβού» / “Book”; absent or blank, the
         *  bar shows its own «Ραντεβού» (`mobileBar.book`); never the header button's text (Owner 2026-12-01: one short line). */
        bookLabel: Localized.optional(),
      })
      .optional(),
    /** Plan 36 WP0: a one-line note under every service page (a medical disclaimer the doctor approves).
     * Optional with no default; absent or null = no note. */
    serviceNote: Localized.nullable().optional(),
    /** RS-UI-C01 «Εύκολη χρήση»: larger, clearer controls for visitors (FAQ, service pages, reviews carousel, contact
     * form, map card). Optional with no default: absent = off, and the editor writes the key only while it is on. */
    easyUse: z.boolean().optional(),
    /**
     * Plan 62 «Εμφάνιση συνδέσμων»: `false` hides every link to another site's profile of the practice — the social
     * profiles (`contact.socials`), the listings (`presence.google`, `doctoranytime`, `xrysosOdigos`, `vrisko`) and
     * the review links (each featured review's `sourceUrl`, the reviews strip's «all reviews on …» links). The phone,
     * WhatsApp, Viber, booking (DoctorAnytime included) and directions stay. Applied once, in the readers
     * (`getPresence`, `getContactFacts`, `getRating`). Optional with no default: absent is «shown», and a document
     * that never switched it off keeps no key.
     */
    showLinks: z.boolean().optional(),
  })
  .prefault({});
export type Site = z.infer<typeof Site>;

/**
 * One machine translation waiting to be checked (todo p27-04, `src/lib/translation-review.ts`): the Greek text and
 * the English the local editor's «Αυτόματη μετάφραση» wrote for it. A field still holding exactly this pair shows
 * «Ελέγχθηκε», and Publish is refused while any is left. Never rendered on the site.
 */
const TranslationReviewEntry = z.object({ el: z.string(), en: z.string() });

/** Fields shared by every vertical (the core spine). */
const coreShape = {
  /**
   * The machine translations not checked yet (todo p27-04). Optional with no default: a document without it parses
   * and saves exactly as before, and the editor drops the key when the list empties.
   */
  translationReview: z.array(TranslationReviewEntry).optional(),
  schemaVersion: z.literal(CURRENT_SCHEMA_VERSION),
  identity: Identity,
  theme: Theme,
  contact: Contact,
  integrations: Integrations,
  presence: Presence,
  rating: Rating,
  announcement: Announcement,
  /** Header/footer/404 copy — see `Site` above. */
  site: Site,
  /** Reusable `{type, props}` entries a `BlockRefSection` can point `$ref` at. */
  blocks: z.record(z.string(), Block).prefault({}),
  /**
   * A holding pen (plan 26 §3.3) for section content that has no page. Nothing writes it today (template
   * switching was never built); it stays so a document that carries it still opens. Never rendered on
   * any page — the editor lists it in «Χωρίς θέση» (tab «Σελίδες») so the operator can place or delete it,
   * rather than it vanishing. Backward compatible: every existing `content.json` gets `[]`
   * by default, identical build output.
   */
  unassigned: z.array(SectionEntry).prefault([]),
  pages: z.array(Page).max(LIMITS.maxPages).superRefine(uniqueSlugs("page")).default([]),
  blog: BlogSettings,
  redirects: z.array(Redirect).default([]),
  forms: z.array(FormDefinition).default([]),
};

/**
 * The kinds of site (`vertical`) this engine supports: the one list every check reads (the control plane's
 * "unsupported site" refusal, the new-site dialogs, the intake). Each is a branch of `ContentSchema` below;
 * docs/developer/DEVELOPER-GUIDE/, "Adding a vertical", lists the steps for another one.
 */
export const SUPPORTED_VERTICALS = ["doctor"] as const;
export type Vertical = (typeof SUPPORTED_VERTICALS)[number];

/** Whether `value` names a vertical this engine supports (`SUPPORTED_VERTICALS`). */
export function isSupportedVertical(value: unknown): value is Vertical {
  return (SUPPORTED_VERTICALS as readonly unknown[]).includes(value);
}

/**
 * The whole content document, discriminated on `vertical`: one branch per `SUPPORTED_VERTICALS` entry, today
 * `doctor` alone, so a document naming any other vertical does not parse. Adding a vertical is one more branch
 * here *plus* its own accessors and its own sections (docs/developer/DEVELOPER-GUIDE/, "Adding a vertical").
 */
export const ContentSchema = z
  .discriminatedUnion("vertical", [
    z.object({
      vertical: z.literal("doctor"),
      ...coreShape,
      practice: DoctorPractice,
    }),
  ])
  .superRefine((doc, ctx) => {
    // Per-field validation can't see across `pages[].sections[]` and the
    // sibling `blocks` map, so a `BlockRefSection.$ref` is only checked here,
    // against the whole parsed document.
    doc.pages.forEach((page, pageIndex) => {
      page.sections.forEach((section, sectionIndex) => {
        if ("$ref" in section && !(section.$ref in doc.blocks)) {
          ctx.addIssue({
            code: "custom",
            path: ["pages", pageIndex, "sections", sectionIndex, "$ref"],
            message: `section $ref "${section.$ref}" does not resolve to any entry in top-level \`blocks\``,
          });
        }
      });
    });
    // Menu groups: a group key is unique, and a page's `nav.group` must name one of them. Only a header
    // page can be grouped, and never the home page (it is the logo link and the sheet's first row).
    const groupKeys = doc.site.header.groups.map((group) => group.key);
    groupKeys.forEach((key, index) => {
      if (groupKeys.indexOf(key) !== index) {
        ctx.addIssue({
          code: "custom",
          path: ["site", "header", "groups", index, "key"],
          message: `duplicate group key "${key}" — group keys must be unique`,
        });
      }
    });
    doc.pages.forEach((page, pageIndex) => {
      const group = page.nav?.group;
      if (!page.nav || group === null || group === undefined) return;
      const path = ["pages", pageIndex, "nav", "group"];
      if (page.nav.area !== "header") {
        ctx.addIssue({ code: "custom", path, message: 'only header menu items can be grouped (nav.area must be "header")' });
      } else if (page.slug === "home") {
        ctx.addIssue({ code: "custom", path, message: "the home page cannot be grouped" });
      } else if (!groupKeys.includes(group)) {
        ctx.addIssue({
          code: "custom",
          path,
          message: `nav.group "${group}" does not resolve to any entry in \`site.header.groups\``,
        });
      }
    });
    // Same reasoning as the $ref check above: a TextStyle.colorToken is a
    // string reference into the sibling theme.tokens map (plan 26 §5.3),
    // only checkable once both are in view. It is optional — a style may set
    // weight alone — so an absent one has nothing to resolve.
    Object.entries(doc.theme.textStyles).forEach(([key, style]) => {
      if (typeof style.colorToken === "string" && !(style.colorToken in doc.theme.tokens)) {
        ctx.addIssue({
          code: "custom",
          path: ["theme", "textStyles", key, "colorToken"],
          message: `textStyles.${key}.colorToken "${style.colorToken}" does not resolve to any entry in \`theme.tokens\``,
        });
      }
    });
    // The part trees' cross-references (plan 42 phase 2): `use` targets, no component using itself, pop-ups.
    for (const issue of partsDocumentIssues(doc)) ctx.addIssue({ code: "custom", path: issue.path, message: issue.message });
  });

export type Content = z.infer<typeof ContentSchema>;
export type DoctorContent = Extract<Content, { vertical: "doctor" }>;

/** Parse + validate a raw content object, throwing on any violation. */
export function parseContent(raw: unknown): Content {
  // An older document is brought to the current version first (src/lib/migrations); today that changes nothing.
  // A text of only white space is read as empty, so it draws what an empty field draws (src/lib/blank-text.ts).
  return ContentSchema.parse(withBlankTextEmptied(migrateContent(raw)));
}

/**
 * The first field a `parseContent` error names, as a short dotted path (`presence.google`; a key a `.strict()`
 * object refuses is appended, `pages.0.seo.noindex`), or `null` for the document itself or an error that is
 * not zod's. How the Worker's draft reader (`src/worker/draft.ts`) and the local sites workspace name the
 * field of a document they cannot read.
 */
export function contentIssuePath(err: unknown): string | null {
  const issues = (err as { issues?: unknown } | null)?.issues;
  const issue = Array.isArray(issues) ? (issues[0] as { path?: unknown; keys?: unknown } | undefined) : undefined;
  if (!issue) return null;
  const path = [
    ...(Array.isArray(issue.path) ? issue.path : []),
    ...(Array.isArray(issue.keys) ? issue.keys.slice(0, 1) : []),
  ].map(String);
  return path.length > 0 ? path.join(".") : null;
}

/**
 * Narrow a parsed document to the doctor branch, or refuse with a diagnostic that
 * names the offending vertical and the module that needed it — for callers that
 * need `practice.*` (plan 17): `src/lib/readers.ts`'s `getPractice()` and
 * `src/lib/shop.ts`'s `getPracticeSeo()`. Takes an already-parsed `Content`, so
 * it never re-parses the document and can be called inside a function body.
 */
export function narrowToDoctor(content: Content, requiredBy: string): DoctorContent {
  if (content.vertical !== "doctor") {
    throw new Error(
      `content/content.json declares vertical "${content.vertical}", but ${requiredBy} ` +
        `reads practice.*, which only the "doctor" branch of the content model has. ` +
        `See docs/developer/CONTENT-SCHEMA/.`,
    );
  }
  return content;
}
