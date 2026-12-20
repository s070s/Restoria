"use client";

import { memo, useContext, useEffect, useRef, useState } from "react";
import { fullAddressDiffersFromParts } from "@/lib/address";
import { dateInputValue, futureDateWarning, localDateString } from "@/lib/editor-values";
import { listRowKeys } from "@/lib/field-spec-helpers";
import { listInsert } from "@/lib/list-rows";
import { mapPointText, mapPointToStore, parseMapPoint } from "@/lib/map-point";
import { ratingProblem, ratingRemovalMessage, storedReviewCount } from "@/lib/rating-check";
import { discardCandidate, featureCandidate, neighbourKey, reviewFocusTarget, unfeatureReview } from "@/lib/rating-curation";
import type { Content } from "@/lib/schema";
import { SOCIAL_PLATFORMS } from "@/lib/socials";
import { ui } from "@/lib/ui-text";
import type { DialogsApi } from "./dialogs";
import { EditorContext } from "./editor-context";
import { fieldSizeClass } from "./field-size";
import { FieldShell, NullableTextField, RemovedRowNotice, useRemovedRow } from "./field-kit";
import { ClosuresForm } from "./closures-form";
import {
  ContactInfoFormAddress,
  ContactInfoFormChannels,
  IdentityFormLegalFields,
  IdentityFormLegalToggle,
  IdentityFormNames,
  IdentityFormSearch,
  RatingFormFigures,
  RatingFormToggle,
  ReviewCurationCandidates,
  ReviewCurationFeatured,
} from "./content-forms-parts";
import { HoursForm } from "./hours-form";
import type { SubgroupLevelChoice } from "./ui-kit/subgroup-title";

type Identity = Content["identity"];
type Contact = Content["contact"];
type Rating = Content["rating"];

/** Whether any of the legal details («Εμφάνιση νομικών στοιχείων») holds something the owner wrote. */
export function hasLegalDetails(legal: Identity["legal"]): boolean {
  if (!legal) return false;
  const texts = [legal.legalName?.el, legal.legalName?.en, legal.vatNumber, legal.doy, legal.gemi, legal.registeredAddress];
  return texts.some((text) => (text ?? "").trim() !== "");
}

/** `IdentityForm`'s `confirmLegalRemoval`, asked through the editor frame's dialogs: «Άκυρο» keeps the details. */
export function legalRemovalConfirm(dialogs: Pick<DialogsApi, "confirm"> | undefined): (() => Promise<boolean>) | undefined {
  if (!dialogs) return undefined;
  return () =>
    dialogs.confirm({
      title: "Αφαίρεση νομικών στοιχείων",
      message: ui(
        "Τα νομικά στοιχεία που έχετε γράψει (επωνυμία, ΑΦΜ, ΔΟΥ, ΓΕΜΗ, έδρα) διαγράφονται όλα μαζί. Επιστρέφουν μόνο με «Αναίρεση», όσο ο επεξεργαστής μένει ανοιχτός, ή από το ιστορικό εκδόσεων.",
      ),
      confirmLabel: "Αφαίρεση",
      destructive: true,
    });
}

export const IdentityForm = memo(function IdentityForm({
  value,
  onChange,
  nameIsDerived = false,
  confirmLegalRemoval,
}: {
  value: Identity;
  onChange: (next: Identity) => void;
  /** The empty name is derived from the doctor's name (RS-UX-FIX-02), so the site has one: no warning. */
  nameIsDerived?: boolean;
  /** Asked before unticking «Εμφάνιση νομικών στοιχείων» throws away details that were filled in (`legalRemovalConfirm`). */
  confirmLegalRemoval?: () => Promise<boolean>;
}) {
  const legal = value.legal;
  const toggleLegal = (checked: boolean) => {
    if (checked) {
      onChange({ ...value, legal: { legalName: null, vatNumber: null, doy: null, gemi: null, registeredAddress: null } });
      return;
    }
    // Unticking drops every legal field at once: asked first when any holds something (EDITOR-PANELS-04).
    if (!hasLegalDetails(legal) || !confirmLegalRemoval) {
      onChange({ ...value, legal: null });
      return;
    }
    void confirmLegalRemoval().then((confirmed) => {
      if (confirmed) onChange({ ...value, legal: null });
    });
  };
  return (
    <div className="field-group">
      {/* Called, not rendered as elements: the form is hook-free and its test reads the element tree it returns. */}
      {IdentityFormNames({ value, onChange, nameIsDerived })}
      {IdentityFormSearch({ value, onChange })}
      {IdentityFormLegalToggle({ legal, onToggle: toggleLegal })}
      {IdentityFormLegalFields({ value, onChange })}
    </div>
  );
});

/**
 * One field per platform of the footer's list (src/lib/socials.ts), so a new platform needs no edit here. Emptied, a
 * field writes null: "" would fail the schema's URL parse. «Ρυθμίσεις ιστότοπου» shows them in «Διαδίκτυο» (UX-027);
 * a section's data form for the contact data keeps them in `ContactInfoForm`.
 */
export const SocialLinksForm = memo(function SocialLinksForm({ value, onChange }: { value: Contact; onChange: (next: Contact) => void }) {
  return (
    <div className="field-group">
      {SOCIAL_PLATFORMS.map(({ key }) => (
        <NullableTextField
          key={key}
          path={`contact.socials.${key}`}
          value={value.socials[key]}
          onChange={(next) => onChange({ ...value, socials: { ...value.socials, [key]: next } })}
        />
      ))}
    </div>
  );
});

/**
 * Under «Πλήρης διεύθυνση» when the stored line is not what the parts make (UXF-33, audit UX-006): the site keeps showing
 * the stored line, so the Owner is told it differs and can switch to the parts with one click (an empty line follows them).
 */
export function FullAddressNotice({ onUseParts }: { onUseParts: () => void }) {
  return (
    <p role="status" className="save-status save-status-warn" data-address-differs="">
      {ui("Διαφέρει από τα μέρη της διεύθυνσης.")}{" "}
      <button type="button" className="button-ghost" onClick={onUseParts}>
        {ui("Χρήση των μερών")}
      </button>
    </p>
  );
}

const MAP_POINT_PATH = "contact.coords";
const MAP_POINT_PROBLEM = { text: ui("Γράψτε δύο αριθμούς με κόμμα ανάμεσα, π.χ. 37.97598, 23.73464."), blocksSave: false } as const;

/**
 * «Σημείο στον χάρτη»: one box for "lat, lng" (AUD-06-v-001). It keeps what is typed; leaving the box writes an empty
 * box as no point and a readable one as the point. A text that is neither stays in the box with a line under it.
 */
function MapPointField({ value, onChange }: { value: Contact["coords"]; onChange: (next: Contact["coords"]) => void }) {
  const [draft, setDraft] = useState(mapPointText(value));
  const [unreadable, setUnreadable] = useState(false);
  // The stored point changed elsewhere (an undo, another form): the box follows it, unless it already says the same.
  const [seenValue, setSeenValue] = useState(value);
  if (value !== seenValue) {
    setSeenValue(value);
    const parsed = parseMapPoint(draft);
    if (parsed === "invalid" || mapPointText(parsed) !== mapPointText(value)) setDraft(mapPointText(value));
    setUnreadable(false);
  }
  const handleBlur = () => {
    const parsed = parseMapPoint(draft);
    if (parsed === "invalid") {
      setUnreadable(true);
      return;
    }
    setUnreadable(false);
    if (mapPointText(parsed) !== mapPointText(value)) onChange(parsed);
  };
  return (
    <FieldShell path={MAP_POINT_PATH} problem={unreadable ? MAP_POINT_PROBLEM : null}>
      {(ids) => (
        <input
          id={ids.id}
          aria-describedby={ids.describedBy}
          aria-invalid={ids.invalid || undefined}
          autoComplete="off"
          className={`field-input ${fieldSizeClass(MAP_POINT_PATH, "text")}`}
          value={draft}
          onChange={(event) => {
            setDraft(event.target.value);
            setUnreadable(false);
            const next = mapPointToStore(event.target.value, value);
            if (next !== undefined) onChange(next);
          }}
          onBlur={handleBlur}
        />
      )}
    </FieldShell>
  );
}

export const ContactInfoForm = memo(function ContactInfoForm({
  value,
  onChange,
  hoursHeading = "auto",
  showSocials = true,
}: {
  value: Contact;
  onChange: (next: Contact) => void;
  /** `false` in «Ρυθμίσεις ιστότοπου» → «Επικοινωνία & ωράριο», whose social links are in «Διαδίκτυο» (`SocialLinksForm`). */
  showSocials?: boolean;
  /**
   * The level of the form's one heading, «Ωράριο λειτουργίας»: `h3` in the Ιστότοπος tab (under the tab's h2),
   * `h4` where the form is a section's data form — there «Ρυθμίσεις ιστότοπου» is the h3 above it.
   */
  hoursHeading?: SubgroupLevelChoice;
}) {
  return (
    <div className="field-group">
      {/* Called, not rendered as elements: the form is hook-free and its test reads the element tree it returns. */}
      {ContactInfoFormChannels({ value, onChange })}
      {ContactInfoFormAddress({ value, onChange })}
      {fullAddressDiffersFromParts(value.address) ? (
        <FullAddressNotice onUseParts={() => onChange({ ...value, address: { ...value.address, full: "" } })} />
      ) : null}
      <MapPointField value={value.coords} onChange={(coords) => onChange({ ...value, coords })} />
      {showSocials ? <SocialLinksForm value={value} onChange={onChange} /> : null}
      <HoursForm value={value.hours} onChange={(hours) => onChange({ ...value, hours })} heading={hoursHeading} />
      <ClosuresForm value={value.closures} onChange={(closures) => onChange({ ...value, closures })} heading={hoursHeading} />
    </div>
  );
});

/** The gentle line under the rating's date when it lies in the future (audit 38 SITE-12), or `null`. */
export function dateProblem(asOf: string, now: Date = new Date()): { text: string; blocksSave: false } | null {
  // The owner's own day (EDITOR-PANELS-07): the UTC day lags behind it for the first hours after a Greek midnight.
  const today = localDateString(now);
  const text = futureDateWarning(dateInputValue(asOf), today);
  return text ? { text, blocksSave: false } : null;
}

/**
 * What ticking «Εμφάνιση βαθμολογίας» starts from (plan 34, DESIGN §4.6; p33-37 #1): nothing. It used to
 * invent a 5.0 from one review dated today, which one more click published. Zero and an empty date are what
 * the schema accepts for «not filled in yet»; `ratingProblem` names what is missing, and Publish waits for it.
 */
export function emptyRating(): NonNullable<Rating> {
  return { average: 0, count: 0, asOf: "", featuredReviews: [], candidates: [] };
}

/**
 * `RatingForm`'s `confirmRemoval`, asked through the editor frame's dialogs: «Άκυρο» keeps the rating.
 */
export function ratingRemovalConfirm(dialogs: Pick<DialogsApi, "confirm"> | undefined): ((reviews: number) => Promise<boolean>) | undefined {
  if (!dialogs) return undefined;
  return (reviews) =>
    dialogs.confirm({
      title: "Αφαίρεση βαθμολογίας",
      message: ratingRemovalMessage(reviews),
      confirmLabel: "Αφαίρεση",
      destructive: true,
    });
}

type ShownRating = NonNullable<Rating>;
/** What has the keyboard after a review command (`ReviewCuration`): the row `key` of `list`, its button `action`. */
interface ReviewFocus {
  list: "candidates" | "featured";
  key: string | null;
  action: "feature" | "discard" | "unfeature";
}

/**
 * Curating the scraped reviews (plan 04 §3 task 5, p04-05): `rating.candidates` is the pool the site never shows;
 * «Ανάδειξη» moves one into `featuredReviews` (what the reviews strip and /reviews show), «Απόρριψη» drops it,
 * and «Αφαίρεση» takes a featured one back into the pool. Nothing shows while both lists are empty, so a rating
 * typed by hand looks as before. The change is saved and published like every other edit.
 *
 * Rows are keyed by their review (`listRowKeys`), not by position: a pressed row goes away and the keyboard is put
 * on the next row's same button (else the list's heading, else «Αναίρεση»), so a second Enter never acts on another
 * review (EDITOR-PANELS-03). «Ανάδειξη» and «Αφαίρεση» are said through the live region; «Απόρριψη» offers
 * «Αναίρεση», as every other list does.
 */
function ReviewCuration({ value, onChange, heading }: { value: ShownRating; onChange: (next: Rating) => void; heading: SubgroupLevelChoice }) {
  const announce = useContext(EditorContext)?.announce;
  const candidatesList = useRef<HTMLUListElement>(null);
  const featuredList = useRef<HTMLUListElement>(null);
  const candidatesHeading = useRef<HTMLHeadingElement>(null);
  const featuredHeading = useRef<HTMLHeadingElement>(null);
  const undoButton = useRef<HTMLButtonElement>(null);
  const [focus, setFocus] = useState<ReviewFocus | null>(null);
  const { removed, remember, forget } = useRemovedRow(value.candidates);

  // The keyboard goes where `focus` says once the new rows are drawn: the next row's same button, else the list's
  // heading, else «Αναίρεση», else the other list's heading (the pressed row is gone, and so may be its list).
  useEffect(() => {
    if (!focus) return;
    const own = focus.list === "candidates" ? candidatesList : featuredList;
    const rows = Array.from(own.current?.children ?? []);
    const row = rows.find((child) => child instanceof HTMLElement && child.dataset.rowKey === focus.key);
    const button = row?.querySelector<HTMLElement>(`[data-review-action="${focus.action}"]`);
    const ownHeading = focus.list === "candidates" ? candidatesHeading : featuredHeading;
    const otherHeading = focus.list === "candidates" ? featuredHeading : candidatesHeading;
    reviewFocusTarget({
      button,
      ownHeading: ownHeading.current,
      undoButton: undoButton.current,
      otherHeading: otherHeading.current,
    })?.focus();
  }, [focus]);

  if (value.candidates.length === 0 && value.featuredReviews.length === 0 && !removed) return null;
  const candidateKeys = listRowKeys(value.candidates);
  const featuredKeys = listRowKeys(value.featuredReviews);

  function feature(index: number) {
    const next = featureCandidate(value, index);
    if (next === value) return;
    setFocus({ list: "candidates", key: neighbourKey(candidateKeys, index), action: "feature" });
    announce?.(ui("Αναδείχθηκε: {name}.", { name: value.candidates[index].author }));
    onChange(next);
  }

  function discard(index: number) {
    const next = discardCandidate(value, index);
    if (next === value) return;
    const review = value.candidates[index];
    remember({ row: review, index, label: ui("Κριτική: {name}", { name: review.author }), after: next.candidates });
    setFocus({ list: "candidates", key: neighbourKey(candidateKeys, index), action: "discard" });
    onChange(next);
  }

  function unfeature(index: number) {
    const next = unfeatureReview(value, index);
    if (next === value) return;
    setFocus({ list: "featured", key: neighbourKey(featuredKeys, index), action: "unfeature" });
    announce?.(ui("Αφαιρέθηκε: {name}.", { name: value.featuredReviews[index].author }));
    onChange(next);
  }

  /** «Αναίρεση» of a discard: the review is back in the pool where it was, and its «Απόρριψη» has the keyboard. */
  function restore() {
    if (!removed) return;
    onChange({ ...value, candidates: listInsert(value.candidates, removed.index, removed.row) });
    setFocus({ list: "candidates", key: listRowKeys([removed.row])[0], action: "discard" });
    forget();
  }

  return (
    <>
      {value.candidates.length > 0 ? (
        <ReviewCurationCandidates
          candidates={value.candidates}
          candidateKeys={candidateKeys}
          heading={heading}
          headingRef={candidatesHeading}
          listRef={candidatesList}
          onFeature={feature}
          onDiscard={discard}
        />
      ) : null}
      <RemovedRowNotice removed={removed} onRestore={restore} buttonRef={undoButton} />
      {value.featuredReviews.length > 0 ? (
        <ReviewCurationFeatured
          featuredReviews={value.featuredReviews}
          featuredKeys={featuredKeys}
          heading={heading}
          headingRef={featuredHeading}
          listRef={featuredList}
          onUnfeature={unfeature}
        />
      ) : null}
    </>
  );
}

/**
 * The site's rating. One for the whole site: the same form in the Ιστότοπος tab and in the settings of a
 * reviews section, so the switch says what it is — the site's rating, not that section's display.
 *
 * Unticking writes `null`, and the review texts stored with the rating go with it; no form can type them back.
 * So when there are any, `confirmRemoval` is asked first with their number (the frame's dialog,
 * `ratingRemovalConfirm`) and the rating is withdrawn only on a yes. The two figures are `NumberField`s whose
 * zero is «not filled in yet» (`emptyRating`): an empty input rather than a «0» that reads like a real figure.
 */
export const RatingForm = memo(function RatingForm({
  value,
  onChange,
  confirmRemoval,
  reviewsHeading = "auto",
}: {
  value: Rating;
  onChange: (next: Rating) => void;
  confirmRemoval?: (reviews: number) => Promise<boolean>;
  /** The level of the review lists' headings: `h3` in the Ιστότοπος tab, `h4` under a data form's own h3. */
  reviewsHeading?: SubgroupLevelChoice;
}) {
  const problem = ratingProblem(value);
  const toggleRating = (checked: boolean) => {
    if (checked) {
      onChange(emptyRating());
      return;
    }
    const reviews = storedReviewCount(value);
    if (reviews === 0 || !confirmRemoval) {
      onChange(null);
      return;
    }
    void confirmRemoval(reviews).then((confirmed) => {
      if (confirmed) onChange(null);
    });
  };
  return (
    <div className="field-group">
      {/* Called, not rendered as elements: the form is hook-free and its test reads the element tree it returns. */}
      {RatingFormToggle({ checked: value !== null, onToggle: toggleRating })}
      {value ? (
        <>
          {RatingFormFigures({ value, onChange, asOfProblem: dateProblem(value.asOf) })}
          {problem ? (
            <p role="status" className="save-status save-status-warn">
              {problem}
            </p>
          ) : null}
          <ReviewCuration value={value} onChange={onChange} heading={reviewsHeading} />
        </>
      ) : null}
    </div>
  );
});
