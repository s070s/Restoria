/**
 * Every owner-facing sentence about saving and publishing from the local editor (plan 34, since plan 62 the only
 * editor host; `src/app/admin/host.ts`): every `error` code the local control plane can answer has a Greek
 * sentence here (`errorSentence`), so no code reaches the owner raw (p33-37 #5). Kept out of `src/app/admin` so
 * it is unit-testable under this repo's `src/lib/*.test.ts` convention.
 */

import { loadFailureMessage, LOCAL_DASHBOARD_URL, UNSUPPORTED_SITE_SENTENCE } from "@/app/admin/host";
import { fieldLabelForPath } from "./field-labels";
import { SITE_TIME_ZONE } from "./site-time";
import { fillPlaceholders, ui } from "./ui-text";

/**
 * Every `error` code the local host's routes answer with (plan 34 DESIGN
 * §3.2 `SiteErrorCode`, plus the route guard's `forbidden`,
 * `forbidden_origin`, `unsupported_media_type`, `payload_too_large` and
 * `invalid_json`, §3.3). The control plane is stripped from client builds and
 * nothing outside it may import it, so the list is kept here by hand; the same
 * test compares it with the control plane's sources whenever they are in the
 * checkout. The publishing routes (plan 35) add `PUBLISH_ERROR_CODES` of `publish/types.ts` (ten), then the two of «Αυτόματη μετάφραση» (p27-04),
 * then the two refusals of the quickstart file (RS-QUICKSTART-FILE, `lib/quickstart-server.ts`), whose answers carry their own sentence.
 */
export const LOCAL_ERROR_CODES = [
  "forbidden",
  "forbidden_origin",
  "unsupported_media_type",
  "payload_too_large",
  "invalid_json",
  "invalid_request",
  "invalid_slug",
  "exists",
  "not_found",
  "read_only",
  "stale",
  "invalid_content",
  "dropped_keys",
  "invalid_media",
  "outside_root",
  "unsafe_link",
  "unsupported_site",
  "incompatible_version",
  "invalid_sha",
  "io_error",
  "not_configured",
  "provider_auth",
  "provider_error",
  "remote_changed",
  "checks_failed",
  "busy",
  "offline",
  "not_provisioned",
  "engine_dirty",
  "plan_changed",
  "translation_not_configured",
  "translation_unreachable",
  "refused",
  "site_exists",
] as const;
type LocalErrorCode = (typeof LOCAL_ERROR_CODES)[number];

/**
 * How many MB of images one local upload carries at most. They travel as base64 data URLs (4 characters for every
 * 3 bytes) inside a body capped at `MAX_PUBLISH_BYTES` (60 MiB, `src/worker/request-guards.ts`, which the media
 * route reads), so the owner's limit is three quarters of the cap, never the cap itself. The test derives it from
 * the constant.
 */
const IMAGES_PER_REQUEST_MB = 45;

/** The one read-only sentence of the local host, DESIGN §4.1's banner verbatim: the banner and entry notice
 *  (`save-policy.ts`), a refused write, and the control plane's own `read_only` message (`lib/sites.ts`). */
export const READ_ONLY_SENTENCE =
  "Αυτός ο ιστότοπος ανοίγει μόνο για ανάγνωση — οι αλλαγές δεν αποθηκεύονται. Για να τον επεξεργαστείτε, φτιάξτε αντίγραφο.";

/** DESIGN §4.7, verbatim: another tab or window saved this local site first (`409 stale`); `lib/sites.ts` sends it too. */
export const STALE_SENTENCE =
  "Ο ιστότοπος άλλαξε σε άλλη καρτέλα ή παράθυρο. Φορτώστε ξανά τη σελίδα· οι τελευταίες αλλαγές αυτής της καρτέλας δεν αποθηκεύτηκαν.";

const INVALID_VALUE = "Κάποιο πεδίο έχει τιμή που δεν γίνεται δεκτή.";
const INCOMPATIBLE_VERSION =
  "Αυτή η έκδοση δεν είναι συμβατή με την τρέχουσα δομή περιεχομένου του ιστότοπου και δεν μπορεί να επαναφερθεί αυτόματα.";
const INVALID_SHA = "Η έκδοση που ζητήθηκε δεν έχει έγκυρο αναγνωριστικό.";

/** Minutes after which the lock of a publishing operation that died with the editor is taken over: the one source
 *  of `STALE_LOCK_MS` (publish/lock.ts) and of the «busy» sentence. */
export const STALE_PUBLISH_LOCK_MINUTES = 15;

/** The numbers and the address the sentence tables write as `{mb}`, `{minutes}` and `{url}`: one value each, so a
 *  sentence is one whole text (one English) and the number still has a single source. */
const SENTENCE_VALUES = { mb: IMAGES_PER_REQUEST_MB, minutes: STALE_PUBLISH_LOCK_MINUTES, url: LOCAL_DASHBOARD_URL };

/** A local code's sentence in the interface language; the two load-failure sentences are the load screen's own. */
function localSentence(code: LocalErrorCode): string {
  if (code === "forbidden") return loadFailureMessage({ kind: "denied" });
  if (code === "not_found") return loadFailureMessage({ kind: "not-found" });
  return ui(LOCAL_TEXTS[code], SENTENCE_VALUES);
}

/** `texts` with the placeholders filled, in Greek — the sentences the control plane sends as its `message`. */
function filledGreek<Code extends string>(texts: Record<Code, string>): Record<Code, string> {
  const filled = {} as Record<Code, string>;
  for (const code of Object.keys(texts) as Code[]) filled[code] = fillPlaceholders(texts[code], SENTENCE_VALUES);
  return filled;
}

/**
 * What each local code means. The control plane sends these very sentences as its `message` (`lib/sites.ts`,
 * `lib/site-seeds.ts` import them), so one wording reaches the owner whichever side words it; the editor falls
 * back to them when a response carries no sentence of its own (`localMessage`). `forbidden` and `not_found`
 * are the load-failure screen's sentences (`loadFailureMessage`), `stale` and `exists` are DESIGN §4.7's and
 * `unsafe_link` §3.2's, verbatim.
 */
const LOCAL_TEXTS: Record<Exclude<LocalErrorCode, "forbidden" | "not_found">, string> = {
  forbidden_origin:
    "Ο τοπικός επεξεργαστής απέρριψε το αίτημα, επειδή δεν ήρθε από τη σελίδα του επεξεργαστή. Ανοίξτε τον από τη διεύθυνση {url} και δοκιμάστε ξανά.",
  unsupported_media_type:
    "Ο τοπικός επεξεργαστής δεν δέχτηκε τη μορφή του αιτήματος. Φορτώστε ξανά τη σελίδα (F5) και δοκιμάστε ξανά.",
  payload_too_large:
    "Το αίτημα ξεπερνά το όριο μεγέθους του τοπικού επεξεργαστή (8 MB για το περιεχόμενο, περίπου {mb} MB εικόνων ανά μεταφόρτωση). Ανεβάστε λιγότερες ή μικρότερες εικόνες τη φορά.",
  invalid_json: "Ο τοπικός επεξεργαστής δεν μπόρεσε να διαβάσει το αίτημα. Φορτώστε ξανά τη σελίδα (F5) και δοκιμάστε ξανά.",
  // «Αυτόματη μετάφραση» (p27-04, `lib/machine-translation.ts`): the manual path is the fallback, so both say it.
  translation_not_configured:
    "Η αυτόματη μετάφραση δεν έχει ρυθμιστεί σε αυτόν τον υπολογιστή. Γράψτε τα αγγλικά στα πεδία με την τελεία στο EN.",
  translation_unreachable:
    "Ο μεταφραστής δεν απάντησε. Βεβαιωθείτε ότι τρέχει το LibreTranslate και δοκιμάστε ξανά, ή γράψτε τα αγγλικά με το χέρι.",
  invalid_request: "Ο τοπικός επεξεργαστής δεν δέχτηκε το αίτημα, επειδή λείπουν ή δεν είναι σωστά κάποια στοιχεία του.",
  invalid_slug:
    "Το όνομα φακέλου δεν γίνεται δεκτό. Χρησιμοποιήστε μικρά λατινικά γράμματα, αριθμούς και παύλες, με γράμμα στην αρχή.",
  exists: "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου. Γράψτε άλλο όνομα φακέλου.",
  read_only: READ_ONLY_SENTENCE,
  stale: STALE_SENTENCE,
  invalid_content: INVALID_VALUE,
  // A save raises it (the editor sent a field it does not know) and so does a duplicate (the source site was
  // written by a newer engine, or by hand): the sentence fits both, and `describeLocalSaveFailure` adds the save.
  dropped_keys:
    "Το περιεχόμενο έχει πεδία που αυτή η έκδοση του επεξεργαστή δεν γνωρίζει και θα χάνονταν, γι' αυτό δεν γράφτηκε τίποτα.",
  // Said once per refused request (the editor sends one file at a time): it never claims that no file at all went up.
  invalid_media:
    "Η μεταφόρτωση δεν έγινε: δεκτές είναι εικόνες JPG, PNG, WebP ή GIF, έως 25 MB η καθεμία, το πολύ 50 και περίπου {mb} MB όλες μαζί τη φορά, και το περιεχόμενο κάθε αρχείου πρέπει να είναι πράγματι εικόνα αυτής της μορφής.",
  outside_root: "Η διαδρομή βρίσκεται έξω από τον φάκελο του ιστότοπου· η ενέργεια σταμάτησε.",
  unsafe_link: "Ο φάκελος προέλευσης περιέχει συντομεύσεις προς άλλους φακέλους· η αντιγραφή σταμάτησε. Αντιγράψτε τα αρχεία σε έναν κανονικό φάκελο και δοκιμάστε ξανά.",
  // A site of a vertical this engine does not support: listed with this reason, never opened.
  unsupported_site: UNSUPPORTED_SITE_SENTENCE,
  incompatible_version: INCOMPATIBLE_VERSION,
  invalid_sha: INVALID_SHA,
  io_error:
    "Ο τοπικός επεξεργαστής δεν μπόρεσε να διαβάσει ή να γράψει τα αρχεία του ιστότοπου στον δίσκο. Βεβαιωθείτε ότι ο φάκελος δεν είναι ανοιχτός σε άλλο πρόγραμμα και δοκιμάστε ξανά.",
  // Plan 35: publishing to the site's own Cloudflare account (`publish/types.ts`).
  not_configured:
    "Η δημοσίευση δεν έχει ρυθμιστεί ακόμη σε αυτόν τον υπολογιστή. Ανοίξτε τις «Ρυθμίσεις δημοσίευσης…» και αποθηκεύστε το κλειδί Cloudflare, τον οργανισμό GitHub και τον λογαριασμό GitHub.",
  provider_auth:
    "Το Cloudflare ή το GitHub δεν δέχτηκε τα στοιχεία πρόσβασης του επεξεργαστή. Ελέγξτε το κλειδί Cloudflare στις «Ρυθμίσεις δημοσίευσης…». Για το GitHub, ζητήστε από τον τεχνικό σας να συνδέσει ξανά αυτόν τον υπολογιστή στο GitHub με τον λογαριασμό των «Ρυθμίσεων δημοσίευσης…».",
  provider_error:
    "Το Cloudflare ή το GitHub απάντησε με σφάλμα ή δεν απάντησε. Τα βήματα που ολοκληρώθηκαν κρατιούνται· δοκιμάστε ξανά σε λίγο και η ενέργεια θα συνεχίσει από εκεί που σταμάτησε. Ελέγξτε και τη σύνδεσή σας στο internet.",
  remote_changed:
    "Ο δημοσιευμένος ιστότοπος έχει αλλαγές από τη δική του διαχείριση που δεν υπάρχουν σε αυτόν τον υπολογιστή. Πατήστε «Λήψη αλλαγών» πριν δημοσιεύσετε, για να μη χαθούν.",
  checks_failed:
    "Ο έλεγχος πριν από τη δημοσίευση βρήκε προβλήματα που πρέπει να διορθωθούν πρώτα. Η δημοσίευση δεν έγινε και ο δημοσιευμένος ιστότοπος έμεινε αμετάβλητος.",
  busy:
    "Εκτελείται ήδη άλλη ενέργεια δημοσίευσης για αυτόν τον ιστότοπο. Περιμένετε να ολοκληρωθεί και δοκιμάστε ξανά. Αν ο επεξεργαστής έκλεισε στη μέση της ενέργειας, δοκιμάστε ξανά σε {minutes} λεπτά.",
  offline: "Ο ιστότοπος είναι «Κρυφός από το κοινό», οπότε δεν δημοσιεύεται. Επιλέξτε πρώτα «Επανεμφάνιση στο κοινό…».",
  not_provisioned: "Ο ιστότοπος δεν έχει δημοσιευτεί ακόμη. Ξεκινήστε με την «Πρώτη δημοσίευση…».",
  engine_dirty:
    "Η αναβάθμιση σταμάτησε πριν αλλάξει οτιδήποτε: ο φάκελος της Restoria σε αυτόν τον υπολογιστή δεν είναι ίδιος με το GitHub. Ζητήστε από τον τεχνικό σας να τον τακτοποιήσει και δοκιμάστε ξανά.",
  plan_changed:
    "Η κατάσταση άλλαξε από τη στιγμή που εμφανίστηκαν τα βήματα. Δείτε ξανά τα ενημερωμένα βήματα και επιβεβαιώστε τα.",
  // The quickstart file (RS-QUICKSTART-FILE): its answers name the problem themselves; these are the fallbacks.
  refused: "Το αρχείο δεν έγινε δεκτό. Διορθώστε τα προβλήματα που αναφέρονται και δοκιμάστε ξανά.",
  site_exists: "Υπάρχει ήδη ιστότοπος με αυτό το όνομα φακέλου. Γράψτε άλλο όνομα φακέλου.",
};

/** The same sentences in Greek with the numbers filled in — what the control plane sends and its tests compare. */
export const LOCAL_SENTENCES: Readonly<Record<LocalErrorCode, string>> = {
  ...filledGreek(LOCAL_TEXTS),
  forbidden: loadFailureMessage({ kind: "denied" }),
  not_found: loadFailureMessage({ kind: "not-found" }),
};

function isLocalErrorCode(code: string): code is LocalErrorCode {
  return (LOCAL_ERROR_CODES as readonly string[]).includes(code);
}

/** The Greek sentence for an `error` code of the local host, or `null` for a code it never sends. */
export function errorSentence(code: string): string | null {
  return isLocalErrorCode(code) ? localSentence(code) : null;
}

/**
 * What a failed request (a media upload, a history fetch…) tells the owner when no action-specific wording
 * applies: the route's own Greek sentence when it sent one (`localMessage`), else the code's sentence; without a
 * known code, 401/403 and 404 by their status; otherwise the status or unknown code in parentheses (a newer
 * server's code, never one of ours).
 */
export function describeRequestFailure(status: number, body: DraftSaveFailureBody | null): string {
  const sentence = sentenceFor(status, body);
  if (sentence) return sentence;
  return ui("Το αίτημα απέτυχε ({reason}). Δοκιμάστε ξανά σε λίγο.", { reason: body?.error || status });
}

/** Local codes whose `message` is data for the editor, not a sentence for the owner: a field path
 *  (`describeInvalidContent` reads it), the unknown keys, or a snapshot's refused field. */
const LOCAL_DATA_MESSAGES: ReadonlySet<string> = new Set(["invalid_content", "dropped_keys", "incompatible_version"]);

/**
 * The local route's own sentence, when the body carries one: every refusal of the control plane
 * (`lib/sites.ts`, DESIGN §3.3 `{error, message}`) says in Greek what exactly went wrong — which rule a
 * folder name broke, which file already exists, that a linked folder or a trash entry is missing — where the
 * code's sentence can only be generic. `null` for the codes whose message is data, for a code this host never
 * sends, and for a message that is not a Greek sentence (never a raw English or JSON text).
 */
function localMessage(body: DraftSaveFailureBody | null): string | null {
  const code = body?.error;
  const message = typeof body?.message === "string" ? body.message.trim() : "";
  if (!code || !message || !isLocalErrorCode(code) || LOCAL_DATA_MESSAGES.has(code)) return null;
  return /[Ͱ-Ͽ]/.test(message) && !/[{}[\]"]/.test(message) ? message : null;
}

/** The route's own sentence, else `errorSentence` for the body's code, else the one its status stands for. */
function sentenceFor(status: number, body: DraftSaveFailureBody | null): string | null {
  const own = localMessage(body);
  if (own) return own;
  const byCode = body?.error ? errorSentence(body.error) : null;
  if (byCode) return byCode;
  if (status === 401 || status === 403) return localSentence("forbidden");
  if (status === 404) return localSentence("not_found");
  return null;
}

/**
 * The notice line while the style has colour-contrast problems (`validateThemeContrast`). Contrast is a warning, as in
 * the publish list (`CHECK_SEVERITY`): it never holds publishing, so the line says the publish goes ahead, in the
 * list's own words. `null` when nothing is hard to read. The caller adds «Άνοιγμα ρυθμίσεων» after it (UXF3-A).
 */
export function describeContrastWarning(contrastFailureCount: number): string | null {
  if (contrastFailureCount <= 0) return null;
  if (contrastFailureCount === 1) return ui("1 ζευγάρι χρωμάτων στο «Στυλ» δεν διαβάζεται εύκολα. Διορθώστε το· η δημοσίευση συνεχίζει.");
  return ui("{count} ζευγάρια χρωμάτων στο «Στυλ» δεν διαβάζονται εύκολα. Διορθώστε τα· η δημοσίευση συνεχίζει.", { count: contrastFailureCount });
}

/**
 * The live region's sentence for media the document names but nothing holds — «Λείπει 1 αρχείο πολυμέσων.» /
 * «Λείπουν {n} αρχεία πολυμέσων.» — or `null` when none is missing. It depends on the count alone, so the region
 * speaks only when the count changes, never while a path is typed (p33-38 #2); the paths are listed outside it.
 */
export function mediaCountSentence(count: number): string | null {
  if (count <= 0) return null;
  return count === 1 ? ui("Λείπει 1 αρχείο πολυμέσων.") : ui("Λείπουν {count} αρχεία πολυμέσων.", { count });
}

/**
 * `HH:mm` (24-hour) in Athens time (the zone of every operator date, UXF-17) for an ISO timestamp, or
 * `null` when it is missing or not a date. `hourCycle: "h23"` is deliberate:
 * `el-GR`'s default is the 12-hour «μ.μ.» clock, which reads as a different
 * format from the rest of the editor and from the guide.
 */
export function formatTimeOfDay(iso: string | null | undefined): string | null {
  if (!iso) return null;
  const ms = Date.parse(iso);
  if (Number.isNaN(ms)) return null;
  return new Date(ms).toLocaleTimeString("el-GR", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: SITE_TIME_ZONE });
}

/** The body of a failed request to a local route (DESIGN §3.3 `{error, message}`). */
export interface DraftSaveFailureBody {
  error?: string;
  message?: string;
}

/**
 * The path of the first issue in a `400 invalid_content` body's `message`.
 * a refusal may carry zod's own `error.message`
 * there — its issues as pretty-printed JSON, `[{"code", "path": ["practice",
 * "services", 0, "slug"], "message"}]` — and this reads just the path, so the
 * owner is told which field, not shown the JSON. `null` for anything that is
 * not that shape.
 */
export function firstIssuePath(message: string | undefined): (string | number)[] | null {
  if (!message) return null;
  // A local save may name the field as a short dotted path (`pages.0.slug`) instead of zod's dump.
  if (DOTTED_PATH.test(message)) return message.split(".").map((segment) => (/^\d+$/.test(segment) ? Number(segment) : segment));
  try {
    const issues: unknown = JSON.parse(message);
    if (!Array.isArray(issues)) return null;
    for (const issue of issues) {
      const path = (issue as { path?: unknown } | null)?.path;
      if (Array.isArray(path) && path.every((segment) => typeof segment === "string" || typeof segment === "number")) {
        return path;
      }
    }
  } catch {
    // Not JSON: the message is described without naming a field.
  }
  return null;
}

/** A field path as a short dotted string: `presence.google`, `pages.0.seo.noindex`. */
const DOTTED_PATH = /^[A-Za-z_$][\w$]*(\.[\w$]+)*$/;

/** The Greek label of the field a refusal names, or `null` when it names none this editor labels. */
function refusedFieldLabel(message: string | undefined): string | null {
  const path = firstIssuePath(message);
  return path ? fieldLabelForPath(path) : null;
}

/** «το πεδίο «…» έχει τιμή που δεν γίνεται δεκτή», or the generic clause. */
function invalidValueClause(field: string | null): string {
  return field
    ? ui("το πεδίο «{field}» έχει τιμή που δεν γίνεται δεκτή", { field })
    : ui("κάποιο πεδίο έχει τιμή που δεν γίνεται δεκτή");
}

/**
 * What an owner is told when the local route refuses the document as not valid (`400 invalid_content`): the field
 * named by its Greek label — what `editor-labels.el.ts` calls it — when the issue's path has one, and no advice to
 * try again: the same document would be refused every time, so the way out is to correct the field. `partLabel`
 * names a part of a «Σύνθεση» the caller found on the refused path (`refusedPartLabel`), which the field labels
 * cannot name.
 */
export function describeInvalidContent(message: string | undefined, partLabel: string | null = null): string {
  const field = partLabel ?? refusedFieldLabel(message);
  const advice = field
    ? ui("Διορθώστε το πριν αποθηκεύσετε")
    : ui("Ελέγξτε ό,τι αλλάξατε τελευταία και διορθώστε το πριν αποθηκεύσετε");
  return ui("{lead}: {clause}. {advice}· οι αλλαγές σας δεν χάθηκαν.", { lead: ui("Η αποθήκευση δεν έγινε"), clause: invalidValueClause(field), advice });
}

/** What an owner is told when a save got no answer at all: the local server is not running (DESIGN §4.6, verbatim). */
export function describeNetworkFailure(): string {
  // UXF-18: no command; the notice under the bar adds the countdown to the next try and «Δοκιμή τώρα».
  return `${ui("Ο επεξεργαστής δεν απαντά — οι αλλαγές δεν αποθηκεύτηκαν ακόμη.")} ${ui("Αν έκλεισε, ανοίξτε ξανά το εικονίδιο «Restoria»· μην κλείσετε αυτή τη σελίδα.")}`;
}

/**
 * User-facing (Greek) message for a failed `PUT <draft>` (`/restoria/sites/<slug>/api/draft`, DESIGN §3.3). Every
 * branch is a full sentence, so the caller shows it as is; every code the local host sends has one
 * (`errorSentence`), and only a code it never sends is shown raw, in parentheses. `stale` and `read_only` already
 * say what happened and what to do, so they stand alone. `body` is `null` when the response was not JSON.
 */
export function describeDraftSaveFailure(status: number, body: DraftSaveFailureBody | null, partLabel: string | null = null): string {
  const code = body?.error;
  if (code === "stale" || code === "read_only") return localSentence(code);
  if (code === "invalid_content") return describeInvalidContent(body?.message, partLabel);
  const kept = ui("Οι αλλαγές σας κρατιούνται σε αυτή την καρτέλα· μην την κλείσετε.");
  const sentence = sentenceFor(status, body);
  if (sentence) return `${ui("Η αποθήκευση δεν έγινε.")} ${sentence} ${kept}`;
  return `${ui("Η αποθήκευση δεν έγινε ({reason}).", { reason: code || status })} ${kept}`;
}

/**
 * The shape of the live site's `/build-info.json` (`scripts/emit-build-info.mjs`): the commit it was built from and
 * when. The control plane reads it after a publish (`publish/live-build-info.ts`).
 */
export interface BuildInfo {
  commitSha: string;
  builtAt: string;
}
