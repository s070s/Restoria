"use client";

import type { ComponentProps, ReactNode, RefObject } from "react";
import { addressPartValue, withAddressPart, withRegion } from "@/lib/address";
import { dateInputValue, localizedOrNull } from "@/lib/editor-values";
import { mobileStatus } from "@/lib/mobile-status";
import type { Content } from "@/lib/schema";
import { LABEL_PATH_ATTRIBUTE } from "@/lib/settings-focus";
import { ui } from "@/lib/ui-text";
import { LocalizedField, MediaPathField, NullableTextField, NumberField, TextField, ToggleField } from "./field-kit";
import { SubgroupTitle, type SubgroupLevelChoice } from "./ui-kit/subgroup-title";

type Identity = Content["identity"];
type Contact = Content["contact"];
type Rating = Content["rating"];

const EMPTY_LOCALIZED = { el: "", en: "" };

const EMPTY_NAME_WARNING = "Το όνομα του ιατρείου είναι κενό στα ελληνικά, οπότε η κεφαλίδα και ο τίτλος της σελίδας θα μείνουν χωρίς όνομα.";

/** The legal switch's id: the identity card is drawn once per page, and the form must stay hook-free (its test calls it directly). */
const LEGAL_TOGGLE_ID = "identity-legal-toggle";

/** `IdentityForm`'s «Ονόματα»: the names, the empty-name warning, the brand line, the wordmark and the logo. */
export function IdentityFormNames({
  value,
  onChange,
  nameIsDerived,
}: {
  value: Identity;
  onChange: (next: Identity) => void;
  nameIsDerived: boolean;
}) {
  return (
    <>
      <SubgroupTitle>{ui("Ονόματα")}</SubgroupTitle>
      <LocalizedField path="identity.name.el" value={value.name} onChange={(name) => onChange({ ...value, name })} />
      {value.name.el.trim() === "" && !nameIsDerived ? (
        <p role="status" className="save-status save-status-warn">
          {ui(EMPTY_NAME_WARNING)}
        </p>
      ) : null}
      <LocalizedField
        path="identity.brandLine.el"
        value={value.brandLine ?? EMPTY_LOCALIZED}
        // Optional, not nullable, in the schema: cleared is a missing key, and a `null` would fail parseContent.
        onChange={(brandLine) => onChange({ ...value, brandLine: localizedOrNull(brandLine) ?? undefined })}
      />
      <LocalizedField
        path="identity.wordmark.el"
        value={value.wordmark ?? EMPTY_LOCALIZED}
        onChange={(wordmark) => onChange({ ...value, wordmark: localizedOrNull(wordmark) })}
      />
      <MediaPathField path="identity.logo" value={value.logo} onChange={(logo) => onChange({ ...value, logo })} />
    </>
  );
}

/** `IdentityForm`'s «Τομέας και αναζήτηση»: the domain, the search name and the two site switches. */
export function IdentityFormSearch({ value, onChange }: { value: Identity; onChange: (next: Identity) => void }) {
  return (
    <>
      <SubgroupTitle>{ui("Τομέας και αναζήτηση")}</SubgroupTitle>
      <NullableTextField
        path="identity.domain"
        value={value.domain}
        onChange={(domain) => onChange({ ...value, domain })}
      />
      <LocalizedField
        path="identity.seoSiteName.el"
        value={value.seoSiteName ?? EMPTY_LOCALIZED}
        onChange={(seoSiteName) => onChange({ ...value, seoSiteName: localizedOrNull(seoSiteName) })}
      />
      <>
        <ToggleField
          path="identity.noindex"
          value={value.noindex}
          onChange={(noindex) => onChange({ ...value, noindex })}
        />
        <ToggleField
          path="identity.englishEnabled"
          value={value.englishEnabled}
          onChange={(englishEnabled) => onChange({ ...value, englishEnabled })}
        />
      </>
    </>
  );
}

/** `IdentityForm`'s «Νομικά στοιχεία» heading and the «Εμφάνιση νομικών στοιχείων» switch; the parent decides what a click does. */
export function IdentityFormLegalToggle({ legal, onToggle }: { legal: Identity["legal"]; onToggle: (checked: boolean) => void }) {
  return (
    <>
      <SubgroupTitle>{ui("Νομικά στοιχεία")}</SubgroupTitle>
      <label className="field-toggle" {...{ [LABEL_PATH_ATTRIBUTE]: "identity.legal" }}>
        <input
          id={LEGAL_TOGGLE_ID}
          type="checkbox"
          aria-labelledby={`${LEGAL_TOGGLE_ID}-name`}
          aria-describedby={`${LEGAL_TOGGLE_ID}-desc`}
          checked={legal !== null}
          onChange={(e) => onToggle(e.target.checked)}
        />
        <span>
          <span id={`${LEGAL_TOGGLE_ID}-name`} className="field-label">
            {ui("Εμφάνιση νομικών στοιχείων")}
          </span>
          <span id={`${LEGAL_TOGGLE_ID}-desc`} className="field-desc">
            {` ${ui("— επωνυμία, ΑΦΜ, ΔΟΥ, ΓΕΜΗ και έδρα, στο κάτω μέρος κάθε σελίδας. Αφήστε το ανενεργό αν δεν χρειάζονται.")}`}
          </span>
        </span>
      </label>
    </>
  );
}

/** `IdentityForm`'s legal details: the five fields, drawn only while the switch is on. */
export function IdentityFormLegalFields({ value, onChange }: { value: Identity; onChange: (next: Identity) => void }) {
  const legal = value.legal;
  if (!legal) return null;
  return (
    <>
      <LocalizedField
        path="identity.legal.legalName.el"
        value={legal.legalName ?? EMPTY_LOCALIZED}
        onChange={(legalName) => onChange({ ...value, legal: { ...legal, legalName: localizedOrNull(legalName) } })}
      />
      <NullableTextField
        path="identity.legal.vatNumber"
        inputMode="numeric"
        value={legal.vatNumber}
        onChange={(vatNumber) => onChange({ ...value, legal: { ...legal, vatNumber } })}
      />
      <NullableTextField
        path="identity.legal.doy"
        value={legal.doy}
        onChange={(doy) => onChange({ ...value, legal: { ...legal, doy } })}
      />
      <NullableTextField
        path="identity.legal.gemi"
        inputMode="numeric"
        value={legal.gemi}
        onChange={(gemi) => onChange({ ...value, legal: { ...legal, gemi } })}
      />
      <NullableTextField
        path="identity.legal.registeredAddress"
        value={legal.registeredAddress}
        onChange={(registeredAddress) => onChange({ ...value, legal: { ...legal, registeredAddress } })}
      />
    </>
  );
}


/**
 * What the number in `contact.mobile` will do, in one line under the field: green = the buttons show,
 * amber = it is the reserved demo placeholder, red = Save would fail (`mobileStatus`,
 * `src/lib/mobile-status.ts`). Nothing for an empty field.
 */
function MobileStatusLine({ raw, apps }: { raw: string | null; apps: Contact["mobileApps"] }) {
  const status = mobileStatus(raw, apps);
  if (!status) return null;
  const tone = status.tone === "ok" ? "save-status-ok" : status.tone === "warn" ? "save-status-warn" : "save-status-error";
  return (
    <p role="status" className={`save-status ${tone}`}>
      {status.text}
    </p>
  );
}

/** `ContactInfoForm`'s first fields: the phone, the mobile with its two app switches, and the email. */
export function ContactInfoFormChannels({ value, onChange }: { value: Contact; onChange: (next: Contact) => void }) {
  return (
    <>
      <TextField
        path="contact.phone"
        type="tel"
        value={value.phone}
        onChange={(phone) => onChange({ ...value, phone })}
      />
      {/* The number behind the WhatsApp / Viber buttons (never printed as text): empty writes null, and the two
          switches only exist while there is a number to switch them for. */}
      <div className="field">
        <NullableTextField
          path="contact.mobile"
          type="tel"
          value={value.mobile}
          onChange={(mobile) => onChange({ ...value, mobile })}
        />
        <MobileStatusLine raw={value.mobile} apps={value.mobileApps} />
      </div>
      {value.mobile !== null ? (
        <>
          <ToggleField
            path="contact.mobileApps.whatsapp"
            value={value.mobileApps.whatsapp}
            onChange={(whatsapp) => onChange({ ...value, mobileApps: { ...value.mobileApps, whatsapp } })}
          />
          <ToggleField
            path="contact.mobileApps.viber"
            value={value.mobileApps.viber}
            onChange={(viber) => onChange({ ...value, mobileApps: { ...value.mobileApps, viber } })}
          />
        </>
      ) : null}
      <NullableTextField
        path="contact.email"
        value={value.email}
        onChange={(email) => onChange({ ...value, email })}
      />
    </>
  );
}

/** `ContactInfoForm`'s address fields: the street, zip, area, city, region and the full line. */
export function ContactInfoFormAddress({ value, onChange }: { value: Contact; onChange: (next: Contact) => void }) {
  return (
    <>
      <LocalizedField
        path="contact.address.street"
        value={addressPartValue(value.address, "street")}
        onChange={(next) => onChange({ ...value, address: withAddressPart(value.address, "street", next) })}
      />
      <TextField
        path="contact.address.zip"
        value={value.address.zip}
        onChange={(zip) => onChange({ ...value, address: { ...value.address, zip } })}
      />
      <LocalizedField
        path="contact.address.area"
        value={addressPartValue(value.address, "area")}
        onChange={(next) => onChange({ ...value, address: withAddressPart(value.address, "area", next) })}
      />
      <LocalizedField
        path="contact.address.city"
        value={addressPartValue(value.address, "city")}
        onChange={(next) => onChange({ ...value, address: withAddressPart(value.address, "city", next) })}
      />
      <TextField
        path="contact.address.region"
        value={value.address.region ?? ""}
        onChange={(region) => onChange({ ...value, address: withRegion(value.address, region) })}
      />
      <TextField
        path="contact.address.full"
        value={value.address.full}
        onChange={(full) => onChange({ ...value, address: { ...value.address, full } })}
      />
    </>
  );
}

/** `RatingForm`'s «Εμφάνιση βαθμολογίας» switch; the parent decides what a click does. */
export function RatingFormToggle({ checked, onToggle }: { checked: boolean; onToggle: (checked: boolean) => void }) {
  return (
    <label className="field-toggle">
      <input type="checkbox" checked={checked} onChange={(e) => onToggle(e.target.checked)} />
      <span>
        <span className="field-label">{ui("Εμφάνιση βαθμολογίας")}</span>
        <span className="field-desc">
          {" "}
          {ui(
            "— η βαθμολογία είναι μία για όλο τον ιστότοπο και εμφανίζεται σε κάθε ενότητα κριτικών. Αν την αφαιρέσετε, αφαιρούνται μαζί της και οι κριτικές που είναι αποθηκευμένες με αυτήν.",
          )}
        </span>
      </span>
    </label>
  );
}

/** `RatingForm`'s three figures: the average, the number of reviews and the date they are as of. */
export function RatingFormFigures({
  value,
  onChange,
  asOfProblem,
}: {
  value: NonNullable<Rating>;
  onChange: (next: Rating) => void;
  asOfProblem: ComponentProps<typeof TextField>["problem"];
}) {
  return (
    <>
      <NumberField
        path="rating.average"
        min={0}
        max={5}
        step={0.1}
        emptyValue={0}
        value={value.average}
        onChange={(average) => onChange({ ...value, average })}
      />
      <NumberField
        path="rating.count"
        min={0}
        step={1}
        emptyValue={0}
        value={value.count}
        onChange={(count) => onChange({ ...value, count })}
      />
      <TextField
        path="rating.asOf"
        type="date"
        value={dateInputValue(value.asOf)}
        problem={asOfProblem}
        onChange={(asOf) => onChange({ ...value, asOf })}
      />
    </>
  );
}

type ShownRating = NonNullable<Rating>;
type Review = ShownRating["candidates"][number];

/**
 * One review in the curation lists: who, how many stars, when and where from, then the text itself. `serverPath` is the
 * row's place in the document (`rating.featuredReviews.0`): the publish checks' «Μετάβαση» lands on the row, which takes
 * the focus (`siteFieldTarget`, plan 62).
 */
function ReviewRow({ review, rowKey, serverPath, actions }: { review: Review; rowKey: string; serverPath: string; actions: ReactNode }) {
  const meta = ui("{stars} αστέρια · {date}", { stars: review.stars, date: review.originalDate });
  const source = review.source ? ` · ${review.source}` : "";
  return (
    <li className="history-row" data-row-key={rowKey} data-server-path={serverPath} tabIndex={-1}>
      <span className="history-meta">
        <span className="history-date">{review.author}</span>
        <span className="field-desc">
          {meta}
          {source}
        </span>
        <span className="history-message">{review.text}</span>
      </span>
      <span className="section-row-actions">{actions}</span>
    </li>
  );
}

/** `ReviewCuration`'s «Νέες κριτικές»: the heading, the hint and the pool with «Ανάδειξη» and «Απόρριψη» on each row. */
export function ReviewCurationCandidates({
  candidates,
  candidateKeys,
  heading,
  headingRef,
  listRef,
  onFeature,
  onDiscard,
}: {
  candidates: Review[];
  candidateKeys: string[];
  heading: SubgroupLevelChoice;
  headingRef: RefObject<HTMLHeadingElement | null>;
  listRef: RefObject<HTMLUListElement | null>;
  onFeature: (index: number) => void;
  onDiscard: (index: number) => void;
}) {
  return (
    <>
      <SubgroupTitle level={heading} ref={headingRef} tabIndex={-1}>
        {ui("Νέες κριτικές")}
      </SubgroupTitle>
      <p className="field-desc">
        {ui(
          "Βρέθηκαν στις πλατφόρμες κριτικών και δεν φαίνονται ακόμη στον ιστότοπο. «Ανάδειξη» τις εμφανίζει μετά τη δημοσίευση· «Απόρριψη» τις διαγράφει.",
        )}
      </p>
      <ul ref={listRef} className="history-list">
        {candidates.map((review, index) => (
          <ReviewRow
            key={candidateKeys[index]}
            rowKey={candidateKeys[index]}
            review={review}
            serverPath={`rating.candidates.${index}`}
            actions={
              <>
                <button
                  type="button"
                  className="button-ghost"
                  data-review-action="feature"
                  onClick={() => onFeature(index)}
                  aria-label={ui("Ανάδειξη: {name}", { name: review.author })}
                >
                  {ui("Ανάδειξη")}
                </button>
                <button
                  type="button"
                  className="button-ghost"
                  data-review-action="discard"
                  onClick={() => onDiscard(index)}
                  aria-label={ui("Απόρριψη: {name}", { name: review.author })}
                >
                  {ui("Απόρριψη")}
                </button>
              </>
            }
          />
        ))}
      </ul>
    </>
  );
}

/** `ReviewCuration`'s «Αναδεδειγμένες κριτικές»: the heading, the hint and the shown reviews with «Αφαίρεση» on each row. */
export function ReviewCurationFeatured({
  featuredReviews,
  featuredKeys,
  heading,
  headingRef,
  listRef,
  onUnfeature,
}: {
  featuredReviews: Review[];
  featuredKeys: string[];
  heading: SubgroupLevelChoice;
  headingRef: RefObject<HTMLHeadingElement | null>;
  listRef: RefObject<HTMLUListElement | null>;
  onUnfeature: (index: number) => void;
}) {
  return (
    <>
      <SubgroupTitle level={heading} ref={headingRef} tabIndex={-1}>
        {ui("Αναδεδειγμένες κριτικές")}
      </SubgroupTitle>
      <p className="field-desc">{ui("Αυτές φαίνονται στον ιστότοπο. «Αφαίρεση» τις επιστρέφει στις νέες κριτικές.")}</p>
      <ul ref={listRef} className="history-list">
        {featuredReviews.map((review, index) => (
          <ReviewRow
            key={featuredKeys[index]}
            rowKey={featuredKeys[index]}
            review={review}
            serverPath={`rating.featuredReviews.${index}`}
            actions={
              <button
                type="button"
                className="button-ghost"
                data-review-action="unfeature"
                onClick={() => onUnfeature(index)}
                aria-label={ui("Αφαίρεση: {name}", { name: review.author })}
              >
                {ui("Αφαίρεση")}
              </button>
            }
          />
        ))}
      </ul>
    </>
  );
}