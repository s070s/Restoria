/**
 * The pure rules behind the editor's services list (`ServicesList`, src/app/admin/practice-forms.tsx): the
 * Greek warnings shown under it and how a service's SEO pair is written back. They live here, not beside the
 * form, so `npm test` can pin them (the form is a client module and this repo has no component renderer).
 * Content-free: they read the rows they are given, never the document.
 */
import type { ChoiceOption, FieldSpec } from "@/lib/field-spec";
import type { ChosenFrame } from "@/lib/image-frame";
import { MEDIA_REF_PREFIX } from "@/lib/media-refs";
import type { Content, DoctorContent } from "@/lib/schema";
import { isServiceSlug, SERVICE_SLUG_PATTERN, servicePath } from "@/lib/service-pages";
import { carryKey } from "@/lib/section-keys";
import { greeklishSlug } from "@/lib/slug";
import { ui } from "@/lib/ui-text";

type Service = DoctorContent["practice"]["services"][number];

/** The part of a `practice.services[]` row the warnings read. */
export type ServiceWarningRow = Pick<Service, "slug" | "name" | "image" | "imageAlt" | "related">;

/** The bilingual blank a new list row starts with. */
const BLANK = { el: "", en: "" };

/**
 * The two lists of a service's own page (plan 36 WP0), drawn by the editor's list widget. No `label` here: the
 * paths are schema leaves (`practice.services.sections.heading.el`, …), labelled in `editor-labels.el.ts`.
 */
export const SERVICE_SECTIONS_FIELD: Extract<FieldSpec, { kind: "list" }> = {
  name: "sections",
  kind: "list",
  itemLabel: "ενότητα",
  fields: [
    { name: "heading", kind: "text", localized: true },
    { name: "text", kind: "text", localized: true, multiline: true, rich: true },
  ],
  newItem: { heading: BLANK, text: BLANK },
};

export const SERVICE_FAQ_FIELD: Extract<FieldSpec, { kind: "list" }> = {
  name: "faq",
  kind: "list",
  itemLabel: "ερώτηση",
  fields: [
    { name: "q", kind: "text", localized: true },
    { name: "a", kind: "text", localized: true, multiline: true, rich: true },
  ],
  newItem: { q: BLANK, a: BLANK },
};

/**
 * `object` with an optional key set, or — when `value` is empty (`null`, `""` or an empty list) — without the
 * key at all. For the plan-36 fields, optional with no default (a service's page fields, the practice's
 * association and specialty, a CV entry's link): one that never had the field and one that had it emptied are
 * stored the same way, so an untouched document saves byte for byte as before.
 */
export function withOptionalField<T extends object, K extends keyof T>(object: T, key: K, value: T[K] | null): T {
  const empty = value === null || value === undefined || value === "" || (Array.isArray(value) && value.length === 0);
  if (!empty) return { ...object, [key]: value };
  if (!(key in object)) return object;
  const next = { ...object };
  delete next[key];
  return next;
}

/**
 * The checkboxes of «Σχετικές υπηρεσίες» for row `index`: every other service that has an identifier, named by its
 * Greek name (else the identifier), in list order; then any identifier the row stores that no other service has
 * any more (or the row's own), so it can still be seen and unticked (the warnings name it too).
 */
export function relatedOptions(rows: readonly ServiceWarningRow[], index: number): ChoiceOption[] {
  const own = rows[index];
  const options: ChoiceOption[] = [];
  // One checkbox per identifier, never the row's own: a repeated one (the warnings name it) is offered once.
  const known = new Set<string>();
  rows.forEach((row, i) => {
    if (i === index || row.slug.trim() === "" || row.slug === own?.slug || known.has(row.slug)) return;
    known.add(row.slug);
    options.push({ value: row.slug, label: row.name.el.trim() || row.slug });
  });
  for (const slug of own?.related ?? []) {
    if (known.has(slug)) continue;
    known.add(slug);
    const label = slug === own.slug ? ui("«{slug}» (η ίδια η υπηρεσία)", { slug }) : ui("«{slug}» (δεν υπάρχει πια)", { slug });
    options.push({ value: slug, label });
  }
  return options;
}

/**
 * A service's identifier made from its Greek name (D4), with the transliteration the new-page and new-site dialogs
 * use (`greeklishSlug`): «Έλεγχος υπέρτασης» → `elegxos-ypertasis`. Empty when the name has no letter to keep.
 */
export function serviceSlugFromName(name: string): string {
  return greeklishSlug(name);
}

/** `base`, or `base-2`, `base-3`… — the first one no other row has, so a name never makes a repeated identifier. */
function freeSlug(base: string, taken: ReadonlySet<string>): string {
  if (base === "" || !taken.has(base)) return base;
  let number = 2;
  while (taken.has(`${base}-${number}`)) number += 1;
  return `${base}-${number}`;
}

/**
 * The identifier row `index` gets when its Greek name becomes `nextName` (D4). It follows the name while it is
 * still automatic — empty, or the one the old name gave (a free one, `freeSlug`) — and the service was not in the
 * list when the editor opened (`savedSlugs`: it may be published, and its address must not move). A typed one
 * stays as typed; the field is always editable.
 */
export function followedServiceSlug(
  rows: readonly Pick<Service, "slug" | "name">[],
  index: number,
  nextName: string,
  savedSlugs: ReadonlySet<string>,
): string {
  const row = rows[index];
  if (!row) return "";
  const taken = new Set(rows.filter((_, i) => i !== index).map((other) => other.slug));
  const automatic = row.slug === "" || row.slug === freeSlug(serviceSlugFromName(row.name.el), taken);
  if (!automatic || savedSlugs.has(row.slug)) return row.slug;
  return freeSlug(serviceSlugFromName(nextName), taken);
}

/**
 * The services list after an edit (`after`), with the identifier of the one row whose Greek name the edit changed
 * following that name (`followedServiceSlug`). An edit that also changed the identifier, moved, added or removed a
 * row is returned as it is.
 */
export function withFollowedSlugs<T extends Pick<Service, "slug" | "name">>(
  before: readonly T[],
  after: readonly T[],
  savedSlugs: ReadonlySet<string>,
): readonly T[] {
  if (before.length !== after.length) return after;
  const index = after.findIndex((row, i) => row.name.el !== before[i].name.el);
  if (index < 0 || after[index].slug !== before[index].slug) return after;
  const slug = followedServiceSlug(before, index, after[index].name.el, savedSlugs);
  if (slug === after[index].slug) return after;
  // The edited row keeps its list key (`carryKey`), so its fields keep their DOM and the keyboard while typing.
  return after.map((row, i) => (i === index ? carryKey(row, { ...row, slug }) : row));
}

/** The identifiers a services list holds, without the empty ones: the `savedSlugs` of the two rules above. */
export function savedServiceSlugs(rows: readonly Pick<Service, "slug">[]): ReadonlySet<string> {
  return new Set(rows.map((row) => row.slug).filter((slug) => slug !== ""));
}

/**
 * The `savedSlugs` of the editor: the identifiers of the document as it was loaded (the shell's `initial`), taken
 * once for the whole editor. A list may not take them from its own first render: the settings sheet and a data form
 * mount again on every open or selection, with the draft as it is by then (EDITOR-PANELS-02).
 */
export function loadedServiceSlugs(content: Content): ReadonlySet<string> {
  return content.vertical === "doctor" ? savedServiceSlugs(content.practice.services) : new Set();
}

/**
 * Adds the services' identifiers of `content` to `known` (EDITOR-PANELS-02): a version loaded or restored may
 * hold addresses that are live now. The union only grows, so an address the operator
 * typed in this session never becomes «saved» by it, and none is forgotten.
 */
export function addLoadedServiceSlugs(known: Set<string>, content: Content): void {
  for (const slug of loadedServiceSlugs(content)) known.add(slug);
}

/**
 * The editor's two sets of services' identifiers, and the one way a document adds to them (EDITOR-PANELS-02). A
 * document the component library saves adds nothing: its routes never touch the services, and the working document
 * it was saved from holds services typed this session, whose identifiers must keep following their names.
 */
interface ServiceSlugSets {
  /** Drives the slug-following rule (`withFollowedSlugs`): grows with every version taken in and every finished publish, so a possibly-live address never moves. */
  followedServiceSlugs: Set<string>;
  /** Drives the lost-address warning (`serviceWarnings`): the loaded document's, and what a finished publish put online. */
  warnedServiceSlugs: Set<string>;
  /** A version looked at or restored: its addresses may be live, so they join the follow set; «Αναίρεση» can drop the version again, so the warning set is left alone. */
  rememberVersion: (doc: Content) => void;
  /**
   * A publish finished (REGRESSION2-03): the saved document's addresses are live now, so they join both sets — a name
   * no longer moves them, and a rename or removal warns that the live address is lost. Only a finished publish does
   * this: a save does not (autosave would freeze a new service's address within seconds), and the library adds nothing.
   * What is frozen is the copy `publishStarted` recorded, since services autosaved while the request ran were not
   * sent. A publish from elsewhere (another tab's) freezes `current` (the saved document now) and drops a start copy
   * left by a publish of this editor that was cancelled or refused, so that older copy is never frozen later.
   */
  rememberPublished: (current: Content, source: PublishSource) => void;
  /** A publish starts: `saved` is the document on disk that it will send (right after the save that came first). */
  publishStarted: (saved: Content) => void;
}

/** Who finished a publish: this editor's own publish flow, or elsewhere (the dashboard in another tab), learned later. */
export type PublishSource = "own" | "elsewhere";

/** The two sets of the editor, both starting with the loaded document's identifiers. */
export function createServiceSlugSets(initial: Content): ServiceSlugSets {
  const followedServiceSlugs = new Set(loadedServiceSlugs(initial));
  const warnedServiceSlugs = new Set(loadedServiceSlugs(initial));
  let startCopy: Content | null = null;
  return {
    followedServiceSlugs,
    warnedServiceSlugs,
    rememberVersion: (doc) => addLoadedServiceSlugs(followedServiceSlugs, doc),
    publishStarted: (saved) => {
      startCopy = saved;
    },
    rememberPublished: (current, source) => {
      const sent = source === "own" ? (startCopy ?? current) : current;
      startCopy = null;
      addLoadedServiceSlugs(followedServiceSlugs, sent);
      addLoadedServiceSlugs(warnedServiceSlugs, sent);
    },
  };
}

/**
 * `seo` is `{ title, description } | null` and each of the two is a bilingual pair or `null`. Writing one of
 * them keeps the other, and the object is `null` again while both are: a service that sets no SEO text is
 * stored exactly as one that never had any (the schema default), not as an object of two nulls.
 */
export function nextServiceSeo(seo: Service["seo"], patch: Partial<NonNullable<Service["seo"]>>): Service["seo"] {
  const merged = { title: seo?.title ?? null, description: seo?.description ?? null, ...patch };
  return merged.title === null && merged.description === null ? null : merged;
}

/**
 * The Greek warnings for the services list, in row order, then one per lost address. Plain language: the
 * developer word is in the field's label («Αναγνωριστικό υπηρεσίας»), the sentences say «αναγνωριστικό».
 *
 * The first three (a missing, an invalid or a repeated identifier) mirror what the schema refuses
 * (`ServiceSlug` and `uniqueSlugs` in src/lib/schema.ts, `SERVICE_SLUG_PATTERN` shared with it): Save would
 * answer 400 `invalid_content`, so the form says so before the click. The rest are advice: an empty Greek
 * name, a photo outside the media library, a photo with no description, a related service that is the row
 * itself or no longer in the list (plan 36: never a Save failure, so a rename cannot block saving), and an
 * address that was live when the editor was opened and is no longer in the list (URL stability: a service's
 * page IS its identifier).
 *
 * `savedSlugs` is the set of identifiers the list held when the editor was opened. The comparison is by
 * set, so reordering never warns; renaming and deleting both lose the address and both warn.
 */
export function serviceWarnings(rows: readonly ServiceWarningRow[], savedSlugs: ReadonlySet<string>): string[] {
  const out: string[] = [];
  const firstRowOf = new Map<string, number>();
  rows.forEach((row, i) => {
    const name = row.name.el.trim();
    const who = name ? ui("Υπηρεσία {number} («{name}»)", { number: i + 1, name }) : ui("Υπηρεσία {number}", { number: i + 1 });
    if (row.slug.trim() === "") {
      out.push(
        ui("{who}: λείπει το αναγνωριστικό — γράψτε ένα όνομα στα Ελληνικά ή συμπληρώστε το· μέχρι τότε η υπηρεσία μένει έξω από την αποθήκευση, ενώ οι υπόλοιπες αλλαγές αποθηκεύονται κανονικά.", { who }),
      );
    } else {
      if (!SERVICE_SLUG_PATTERN.test(row.slug)) {
        out.push(
          ui("{who}: το αναγνωριστικό «{slug}» δεν είναι έγκυρο — μόνο λατινικά πεζά γράμματα και ψηφία, με μία παύλα ανάμεσά τους (π.χ. prostate-exam)· η αποθήκευση δεν θα πετύχει μέχρι να διορθωθεί.", { who, slug: row.slug }),
        );
      } else if (!isServiceSlug(row.slug)) {
        out.push(ui("{who}: το αναγνωριστικό «{slug}» δεν επιτρέπεται στα Windows· η αποθήκευση δεν θα πετύχει μέχρι να αλλάξει.", { who, slug: row.slug }));
      }
      const first = firstRowOf.get(row.slug);
      if (first === undefined) firstRowOf.set(row.slug, i);
      else {
        out.push(
          ui("{who}: το αναγνωριστικό «{slug}» το έχει ήδη η υπηρεσία {first} — πρέπει να είναι μοναδικό· η αποθήκευση δεν θα πετύχει μέχρι να αλλάξει.", { who, slug: row.slug, first: first + 1 }),
        );
      }
    }
    if (name === "" && row.slug.trim() !== "") {
      out.push(ui("{who}: λείπει το όνομα στα Ελληνικά — ο ιστότοπος δείχνει στη θέση του το αναγνωριστικό «{slug}».", { who, slug: row.slug }));
    }
    const image = row.image?.trim() ?? "";
    if (image !== "") {
      if (!image.startsWith(MEDIA_REF_PREFIX) || image.length === MEDIA_REF_PREFIX.length) {
        out.push(
          ui("{who}: η φωτογραφία πρέπει να είναι αρχείο των «Πολυμέσων» (διαδρομή που αρχίζει με {prefix}) — αλλιώς δεν θα εμφανιστεί.", { who, prefix: MEDIA_REF_PREFIX }),
        );
      }
      if ((row.imageAlt?.el ?? "").trim() === "") {
        out.push(
          ui("{who}: η φωτογραφία δεν έχει περιγραφή — θα θεωρηθεί διακοσμητική· συμπληρώστε το πεδίο «Περιγραφή φωτογραφίας» αν δείχνει κάτι σημαντικό.", { who }),
        );
      }
    }
    for (const slug of row.related ?? []) {
      if (slug === row.slug) {
        out.push(ui("{who}: προτείνει τον εαυτό της στις «Σχετικές υπηρεσίες» — δεν θα εμφανιστεί· αφαιρέστε το σημάδι της.", { who }));
      } else if (!rows.some((other) => other.slug === slug)) {
        out.push(
          ui("{who}: η σχετική υπηρεσία «{slug}» δεν υπάρχει πια στη λίστα (αλλάξατε το αναγνωριστικό της ή τη διαγράψατε) — δεν θα εμφανιστεί· αφαιρέστε το σημάδι της ή επιλέξτε άλλη.", { who, slug }),
        );
      }
    }
  });
  for (const slug of savedSlugs) {
    if (!rows.some((row) => row.slug === slug)) {
      out.push(
        ui("Προσοχή: η διεύθυνση {address} υπήρχε όταν ανοίξατε τη σελίδα διαχείρισης και δεν υπάρχει πια στη λίστα (αλλάξατε το αναγνωριστικό ή διαγράψατε την υπηρεσία). Αν η σελίδα είναι ήδη δημοσιευμένη, ο παλιός σύνδεσμος θα σταματήσει να δουλεύει. Αν δεν το θέλατε, πατήστε «Αναίρεση».", { address: servicePath(slug) }),
      );
    }
  }
  return out;
}

/**
 * A service after its `image` or `icon` picker wrote `next`. A cleared picture loses its frame key in the same write
 * (`imageFrame` / `iconFrame`, IMAGE-FRAME-DESIGN §5), so a stale choice never waits for the next photo.
 */
export function withServicePicture(service: Service, key: "image" | "icon", next: string | null): Service {
  if (next) return { ...service, [key]: next };
  const cleared = { ...service, [key]: null };
  delete cleared[key === "image" ? "imageFrame" : "iconFrame"];
  return cleared;
}

/** A service after the frame choice of its `image` or `icon`: «Ελεύθερη» writes "free", «Χωρίς φόντο» "plain", «Με πλαίσιο» deletes the key. */
export function withServiceFrame(service: Service, key: "imageFrame" | "iconFrame", next: ChosenFrame | null): Service {
  if (next !== null) return { ...service, [key]: next };
  const cleared = { ...service };
  delete cleared[key];
  return cleared;
}
