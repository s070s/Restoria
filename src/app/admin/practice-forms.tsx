"use client";

import { memo, useCallback, type ReactNode, useContext, useEffect, useId, useMemo, useRef, useState } from "react";
import { CV_GROUPS, type CvGroup } from "@/lib/cv-groups";
import { localizedOrNull } from "@/lib/editor-values";
import type { ChoiceOption } from "@/lib/field-spec";
import type { RowCommands } from "@/lib/list-rows";
import { MEDICAL_SPECIALTIES, MEDICAL_SPECIALTY_LABELS, type MedicalSpecialty } from "@/lib/medical-specialty";
import {
  hasLanguage,
  NAMED_LANGUAGE_CODES,
  languagesToCommit,
  shownOtherLanguages,
  withNamedLanguage,
  withTypedLanguages,
  type NamedLanguageCode,
} from "@/lib/practice-languages";
import type { DoctorContent } from "@/lib/schema";
import {
  nextServiceSeo,
  relatedOptions,
  savedServiceSlugs,
  SERVICE_FAQ_FIELD,
  SERVICE_SECTIONS_FIELD,
  serviceWarnings,
  withFollowedSlugs,
  withOptionalField,
  withServiceFrame,
  withServicePicture,
} from "@/lib/service-form";
import { SEO_TITLE_MAX } from "@/lib/seo-lengths";
import { isServiceSlug } from "@/lib/service-pages";
import { ITEM_INDEX_ATTRIBUTE, LABEL_PATH_ATTRIBUTE } from "@/lib/settings-focus";
import { ui } from "@/lib/ui-text";
import { RequiredLegend } from "./required-mark";
import {
  addButtonName,
  FieldShell,
  fieldMeta,
  ListRowActions,
  LocalizedField,
  LocalizedListField,
  MediaPathField,
  NullableNumberField,
  NullableTextField,
  RemovedRowNotice,
  StringListField,
  TextField,
  useObjectList,
  type ListRefs,
  type ObjectListView,
} from "./field-kit";
import { EditorContext } from "./editor-context";
import { ChoiceListField, ObjectListField } from "./field-kit-lists";
import { FieldsEditor } from "./spec-editor";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

type Practice = DoctorContent["practice"];
type Credential = Practice["credentials"][number];
type Service = Practice["services"][number];
type CvEntry = Practice["cv"]["education"][number];

const EMPTY_LOCALIZED = { el: "", en: "" };

/** Whether a stored pair has an English text of its own (not empty, not the Greek again). */
function hasOwnEnglish(value: { el: string; en: string } | null | undefined): boolean {
  if (!value) return false;
  const english = value.en.trim();
  return english !== "" && english !== value.el.trim();
}

type RegistryNumber = Practice["registrationNo"];

/**
 * Whether «Αριθμός μητρώου» shows its ΕΛ/EN tabs: once this form has seen the number with its own English text
 * (`latched`), or while it has one now. Not decided again on each keystroke, so emptying the EN tab to retype it
 * keeps the tabs instead of swapping them for one value mid-edit.
 */
export function registryKeepsTabs(latched: boolean, value: RegistryNumber): boolean {
  return latched || hasOwnEnglish(value);
}

/**
 * «Αριθμός μητρώου» (RS-UX-FIX-05, audit UX-037): one value, stored as `{ el, en: "" }`, so the English pages show it
 * too. A number with its own English text («Reg. No. 1234») keeps its ΕΛ/EN tabs (`registryKeepsTabs`): one value
 * would put the Greek on the English pages. Emptied = null.
 */
export function RegistryNumberInput({
  keepTabs,
  value,
  onChange,
}: {
  keepTabs: boolean;
  value: RegistryNumber;
  onChange: (next: RegistryNumber) => void;
}) {
  if (keepTabs) {
    return (
      <LocalizedField
        path="practice.registrationNo.el"
        value={value ?? EMPTY_LOCALIZED}
        onChange={(registrationNo) => onChange(localizedOrNull(registrationNo))}
      />
    );
  }
  return (
    <TextField
      path="practice.registrationNo"
      value={value?.el ?? ""}
      onChange={(registrationNo) => onChange(registrationNo.trim() === "" ? null : { el: registrationNo, en: "" })}
    />
  );
}

function RegistryNumberField({ value, onChange }: { value: RegistryNumber; onChange: (next: RegistryNumber) => void }) {
  const [latched, setLatched] = useState(false);
  const keepTabs = registryKeepsTabs(latched, value);
  // Remember it for this form's life (React's "adjust state while rendering"; it re-renders once, before painting).
  if (keepTabs && !latched) setLatched(true);
  return <RegistryNumberInput keepTabs={keepTabs} value={value} onChange={onChange} />;
}

/**
 * What marks row `index` of a list here as the item a canvas pick names (`ITEM_INDEX_ATTRIBUTE`, plan 34 DESIGN
 * §3.4): the clicked service card, title or CV entry. `DataSourceForm` finds the row by it and moves the
 * keyboard there, so the row takes focus (never a Tab stop) and is a named group for a screen reader.
 */
function itemRow(index: number, label: string) {
  return { [ITEM_INDEX_ATTRIBUTE]: index, role: "group", "aria-label": label, tabIndex: -1 } as const;
}

/**
 * The open state of a fold after a render: it opens on the change from valid to invalid and never closes by itself,
 * so a hand-close of a still-invalid fold is respected, while a new invalid value (an undo) opens it again.
 */
export function openAfterValidityChange(wasInvalid: boolean, invalid: boolean, open: boolean): boolean {
  return !wasInvalid && invalid ? true : open;
}

/** `[open, setOpen]` of a fold that starts as `startsOpen` and opens whenever `invalid` turns true (UXF2-B4-H). */
function useOpenOnTurningInvalid(invalid: boolean, startsOpen: boolean): [boolean, (open: boolean) => void] {
  const [open, setOpen] = useState(startsOpen);
  const [wasInvalid, setWasInvalid] = useState(invalid);
  // React's "adjust state while rendering": compare with the previous render's validity, not with the open state.
  if (invalid !== wasInvalid) {
    setWasInvalid(invalid);
    setOpen(openAfterValidityChange(wasInvalid, invalid, open));
  }
  return [open, setOpen];
}

/**
 * One list row (service, title, CV entry) as a collapsible card (UXF2-B4-H): the header with the move and remove
 * buttons stays, the fields sit under a `<details>` whose summary is the row's own name, so a long list is a list of
 * names. The row starts closed (AUD-09-a-006: a list of open rows made the card thousands of pixels tall) unless it is a
 * new blank one or holds a refused value (`startsOpen`), and opens when a canvas pick or the keyboard moves focus to
 * the row itself. Its open state is kept here, so typing the name never closes it.
 */
function CollapsibleRow({
  attributes,
  header,
  summary,
  startsOpen,
  invalid = false,
  children,
}: {
  attributes: ReturnType<typeof rowAttributes>;
  header: ReactNode;
  summary: string;
  startsOpen: boolean;
  /** The row holds a refused value: the row opens when this turns true (never closes by itself). */
  invalid?: boolean;
  children: ReactNode;
}) {
  const [open, setOpen] = useOpenOnTurningInvalid(invalid, startsOpen);
  return (
    <div
      className="element-row"
      {...attributes}
      onFocus={(event) => {
        if (event.target === event.currentTarget) setOpen(true);
      }}
    >
      {header}
      <details className="row-details" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
        {/* `list-row-title`: where `focusListRow` puts the keyboard after a removal or an undo, visible while the row is closed. */}
        <summary className="row-summary list-row-title">{summary}</summary>
        <div className="row-details-body">{children}</div>
      </details>
    </div>
  );
}

/** The row's own name for its summary, or its numbered label while the name is still empty. */
function rowSummary(name: string, fallback: string): string {
  return name.trim() || fallback;
}

/** `/admin` sits outside `NextIntlClientProvider`, so the Greek headings of
 * the five CV groups (the site's own live in `messages/*.json`) are literals
 * here. Iterated in `CV_GROUPS`' canonical display order. */
const CV_HEADINGS: Record<CvGroup, string> = {
  education: "Σπουδές",
  experience: "Επαγγελματική εμπειρία",
  collaborations: "Συνεργασίες με νοσοκομεία και κλινικές",
  memberships: "Μέλος συλλόγων",
  publications: "Ακαδημαϊκές δημοσιεύσεις",
};

/** The earliest year a credential is plausibly dated (a warning, never a refusal). */
const FIRST_CREDENTIAL_YEAR = 1900;

/** A blank row, exactly what «+ Προσθήκη υπηρεσίας» appends. `group` is optional and absent until one is typed. */
function newService(): Service {
  return {
    slug: "",
    name: { el: "", en: "" },
    description: { el: "", en: "" },
    duration: null,
    icon: null,
    image: null,
    imageAlt: null,
    body: null,
    seo: null,
  };
}

/**
 * A service with its group heading set, or — once both languages are emptied — without the key at all:
 * `group` is optional in the schema (plan 34), so a service that is in no group is stored exactly like one
 * that never had the field.
 */
function withServiceGroup(service: Service, group: { el: string; en: string }): Service {
  const value = localizedOrNull(group);
  if (value !== null) return { ...service, group: value };
  const next = { ...service };
  delete next.group;
  return next;
}

/** «Ειδικότητα στο Google»: one of the schema.org specialties, or none (the empty choice). */
function MedicalSpecialtyField({
  value,
  onChange,
}: {
  value: MedicalSpecialty | null | undefined;
  onChange: (next: MedicalSpecialty | null) => void;
}) {
  return (
    <FieldShell path="practice.medicalSpecialty">
      {(ids) => (
        <select
          id={ids.id}
          aria-describedby={ids.describedBy}
          className="field-input field-size-fit"
          value={value ?? ""}
          onChange={(event) => onChange((event.target.value || null) as MedicalSpecialty | null)}
        >
          <option value="">{ui("Δεν έχει οριστεί")}</option>
          {MEDICAL_SPECIALTIES.map((specialty) => (
            <option key={specialty} value={specialty}>
              {ui(MEDICAL_SPECIALTY_LABELS[specialty])}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/**
 * The doctor document's «Ιατρείο» form (plan 15, doctor editor): every
 * `DoctorPractice` field (`src/lib/schema.ts`) with Greek labels from
 * `editor-labels.el.ts` — the same schema-driven approach as
 * `content-forms.tsx`'s identity/contact forms. Every write is
 * `onChange({ ...value, <field>: next })`, so a field one list edits never
 * disturbs the others.
 */
/** The box name of each language the site prints by name (`practice-languages.ts`). */
const NAMED_LANGUAGE_LABELS: Readonly<Record<NamedLanguageCode, string>> = {
  el: "Ελληνικά",
  en: "Αγγλικά",
};

/**
 * «Γλώσσες»: a box for each language the site prints by name, instead of typing «el» or «en» (live test plan 41),
 * and under them «Άλλες γλώσσες», typed by name as the site prints them («Γερμανικά»).
 */
function LanguagesField({ value, onChange }: { value: string[]; onChange: (next: string[]) => void }) {
  const meta = fieldMeta("practice.languages");
  const labelId = useId();
  // The rows as typed, until the keyboard leaves them: a half-typed «en» (of «english») stays a row, and only
  // leaving it makes it the language that ticks «Αγγλικά» (EDITOR-PANELS-08).
  const [typedRows, setTypedRows] = useState<string[] | null>(null);
  // The latest values for the unmount below: Esc closing the sheet unmounts the field while a typed «en» still waits.
  const latest = useRef({ value, typedRows, onChange });
  useEffect(() => {
    latest.current = { value, typedRows, onChange };
  });
  useEffect(
    () => () => {
      const pending = latest.current;
      const committed = languagesToCommit(pending.value, pending.typedRows);
      if (committed) pending.onChange(committed);
    },
    [],
  );
  return (
    <div className="field" role="group" aria-labelledby={labelId} {...{ [LABEL_PATH_ATTRIBUTE]: "practice.languages" }}>
      <span id={labelId} className="field-label">
        {meta.label}
      </span>
      {meta.description ? <p className="field-desc">{meta.description}</p> : null}
      {NAMED_LANGUAGE_CODES.map((code) => (
        <label key={code} className="field-toggle">
          <input
            type="checkbox"
            checked={hasLanguage(value, code)}
            onChange={(event) => onChange(withNamedLanguage(value, code, event.target.checked))}
          />
          <span>{ui(NAMED_LANGUAGE_LABELS[code])}</span>
        </label>
      ))}
      <div
        onBlur={(event) => {
          if (typedRows === null || event.currentTarget.contains(event.relatedTarget)) return;
          const committed = languagesToCommit(value, typedRows);
          if (committed) onChange(committed);
          setTypedRows(null);
        }}
      >
        <StringListField
          path="practice.languages"
          label={ui("Άλλες γλώσσες")}
          description={ui("Γράψτε το όνομα της γλώσσας όπως θα φαίνεται, π.χ. «Γερμανικά».")}
          value={shownOtherLanguages(value, typedRows)}
          onChange={(rows) => {
            setTypedRows(rows);
            onChange(withTypedLanguages(value, rows));
          }}
        />
      </div>
    </div>
  );
}

/**
 * What the «Ειδικότητα και πού φαίνεται» group says: where the specialty shows, and that the texts «Νέος πελάτης…» wrote from the
 * same choice (the «Σλόγκαν» and the «Ειδικότητα στο Google») do not change with it later.
 */
const SPECIALTY_GROUP_HINT =
  "Η «Ειδικότητα» φαίνεται στην πρώτη σελίδα και στο όνομα για το Google. Το «Σλόγκαν» (στην «Ταυτότητα») και η «Ειδικότητα στο Google» δεν αλλάζουν μαζί της.";

export const PracticeForm = memo(function PracticeForm({
  value,
  onChange,
}: {
  value: Practice;
  onChange: (next: Practice) => void;
}) {
  return (
    <div className="field-group">
      <LocalizedField
        path="practice.doctorName.el"
        value={value.doctorName}
        onChange={(doctorName) => onChange({ ...value, doctorName })}
      />
      <fieldset className="spec-group" data-specialty-group="">
        <legend>{ui("Ειδικότητα και πού φαίνεται")}</legend>
        <p className="field-desc">{ui(SPECIALTY_GROUP_HINT)}</p>
        <LocalizedField
          path="practice.specialty.el"
          value={value.specialty}
          onChange={(specialty) => onChange({ ...value, specialty })}
        />
        <MedicalSpecialtyField
          value={value.medicalSpecialty}
          onChange={(medicalSpecialty) => onChange(withOptionalField(value, "medicalSpecialty", medicalSpecialty))}
        />
      </fieldset>
      <RegistryNumberField value={value.registrationNo} onChange={(registrationNo) => onChange({ ...value, registrationNo })} />
      <LocalizedField
        path="practice.association.el"
        value={value.association ?? EMPTY_LOCALIZED}
        onChange={(association) => onChange(withOptionalField(value, "association", localizedOrNull(association)))}
      />
      <LocalizedListField
        path="practice.insurance.el"
        value={value.insurance}
        onChange={(insurance) => onChange({ ...value, insurance })}
      />
      <LanguagesField value={value.languages} onChange={(languages) => onChange({ ...value, languages })} />
      <LocalizedListField
        path="practice.expertise.el"
        value={value.expertise}
        onChange={(expertise) => onChange({ ...value, expertise })}
      />

      <SubgroupTitle>{ui("Τίτλοι / Πιστοποιήσεις")}</SubgroupTitle>
      <CredentialsList
        value={value.credentials}
        onChange={(credentials) => onChange({ ...value, credentials })}
      />

      <SubgroupTitle>{ui("Υπηρεσίες")}</SubgroupTitle>
      <ServicesList value={value.services} onChange={(services) => onChange({ ...value, services })} previewPages />

      <SubgroupTitle>{ui("Βιογραφικό")}</SubgroupTitle>
      <CvForm value={value.cv} onChange={(cv) => onChange({ ...value, cv })} />
    </div>
  );
});

/**
 * How the practice's lists are drawn (audit 37 B-5, B-6, B-7). Each list is a thin component holding its hooks
 * (`useObjectList`: rows keyed by their object, commands made once, the keyboard put back after a move or removal,
 * «Αναίρεση» of the last removal) around a hook-free body, which a test calls as a plain function with
 * a hook-free list view of its own. Each row is memo'd on its own object, so typing in one service redraws that service only, not
 * all of them; a moved or removed row takes its focus, its language tab and its open «Προχωρημένα» with it.
 */

/** Whether two lists of choices say the same: a row's «Σχετικές υπηρεσίες» are rebuilt each time the list draws. */
function sameChoices(a: readonly ChoiceOption[], b: readonly ChoiceOption[]): boolean {
  return a.length === b.length && a.every((option, i) => option.value === b[i].value && option.label === b[i].label);
}

/** The keyboard row-focus target and the item a canvas pick names, both on one row element. */
function rowAttributes(rowKey: string, index: number, label: string) {
  return { ...itemRow(index, label), "data-row-key": rowKey };
}

/**
 * The five groups of `practice.cv`, each under its heading, in `CV_GROUPS`' display order. A row's item index
 * counts through the groups in that order — the order the `cv` section lists its entries in — so a pick on the
 * n-th entry of the preview finds its row whichever group it is in.
 */
export function CvForm({ value, onChange }: { value: Practice["cv"]; onChange: (next: Practice["cv"]) => void }) {
  return (
    <>
      {CV_GROUPS.map((group, position) => (
        <div key={group} className="field-group">
          <SubgroupTitle nested>{ui(CV_HEADINGS[group])}</SubgroupTitle>
          <CvGroupList
            group={group}
            value={value[group]}
            firstItem={CV_GROUPS.slice(0, position).reduce((count, earlier) => count + value[earlier].length, 0)}
            onChange={(next) => onChange({ ...value, [group]: next })}
          />
        </div>
      ))}
    </>
  );
}

const credentialLabel = (index: number) => ui("Τίτλος {number}", { number: index + 1 });

/** Add / edit / reorder / remove `practice.credentials[]`. */
export function CredentialsList({
  value,
  onChange,
}: {
  value: Practice["credentials"];
  onChange: (next: Practice["credentials"]) => void;
}) {
  const { rootRef, addRef, ...list } = useObjectList(value, onChange, credentialLabel);
  return <CredentialsListBody value={value} onChange={onChange} list={list} rootRef={rootRef} addRef={addRef} />;
}

/** `CredentialsList` without its hooks. */
function CredentialsListBody({
  value,
  onChange,
  list,
  rootRef,
  addRef,
}: {
  value: Practice["credentials"];
  onChange: (next: Practice["credentials"]) => void;
  list: ObjectListView<Credential>;
} & ListRefs) {
  function add() {
    const row: Credential = { title: { el: "", en: "" }, year: null, institution: { el: "", en: "" } };
    onChange([...value, row]);
    list.added(row);
  }

  return (
    <div ref={rootRef} className="field-group">
      {value.length === 0 ? <p className="field-desc">{ui("Κανένας τίτλος ακόμη.")}</p> : null}
      {value.map((credential, index) => (
        <CredentialRow
          key={list.keys[index]}
          rowKey={list.keys[index]}
          credential={credential}
          index={index}
          count={value.length}
          commands={list.commands}
        />
      ))}
      <RemovedRowNotice removed={list.removed} onRestore={list.restore} />
      <div className="section-add">
        <button ref={addRef} type="button" className="button-ghost" onClick={add}>
          {ui("+ Προσθήκη τίτλου")}
        </button>
      </div>
    </div>
  );
}

const CredentialRow = memo(function CredentialRow({
  rowKey,
  credential,
  index,
  count,
  commands,
}: {
  rowKey: string;
  credential: Credential;
  index: number;
  count: number;
  commands: RowCommands<Credential>;
}) {
  const label = credentialLabel(index);
  const patch = (changes: Partial<Credential>) => commands.update(index, { ...credential, ...changes });
  return (
    <CollapsibleRow
      attributes={rowAttributes(rowKey, index, label)}
      header={
        <div className="element-row-header">
          <span className="field-label">#{index + 1}</span>
          <ListRowActions
            index={index}
            count={count}
            label={label}
            onMove={(to) => commands.move(index, to)}
            onRemove={() => commands.remove(index)}
          />
        </div>
      }
      summary={rowSummary(credential.title.el, label)}
      startsOpen={credential.title.el.trim() === ""}
    >
      <LocalizedField path="practice.credentials.title.el" value={credential.title} onChange={(title) => patch({ title })} />
      <NullableNumberField
        path="practice.credentials.year"
        min={FIRST_CREDENTIAL_YEAR}
        max={new Date().getFullYear() + 1}
        value={credential.year}
        onChange={(year) => patch({ year })}
      />
      <LocalizedField path="practice.credentials.institution.el" value={credential.institution} onChange={(institution) => patch({ institution })} />
    </CollapsibleRow>
  );
});

/**
 * The fields of one service's OWN page: its photo, the photo's description, the text, plan 36's titled sections,
 * questions, related services and review date, and the optional SEO pair (collapsed under «Προχωρημένα»). Every
 * one writes `null` when emptied — the schema default, which is what a service that never had them stores —
 * never an empty string or a pair of empty ones; the plan-36 ones, optional with no default, drop their key. The row's card
 * fields (name, short description, duration, icon) sit above it in `ServiceRow`. Hook-free, so a test can call it
 * as a plain function.
 */
export function ServiceExtras({
  value,
  index,
  relatedChoices,
  onChange,
}: {
  value: Service;
  index: number;
  /** The «Σχετικές υπηρεσίες» choices (`relatedOptions` over the whole list); without them only the stored ones. */
  relatedChoices?: readonly ChoiceOption[];
  onChange: (next: Service) => void;
}) {
  // The parts are called as plain functions (not elements), so a test that walks this tree still sees every field.
  return (
    <>
      {ServiceExtrasContent({ value, index, onChange })}
      {ServiceExtrasRelated({ value, relatedChoices, onChange })}
      {ServiceExtrasSeo({ value, onChange })}
    </>
  );
}

/** The service page's photo, its description, the text, the titled sections and the questions. */
function ServiceExtrasContent({ value, index, onChange }: { value: Service; index: number; onChange: (next: Service) => void }) {
  return (
    <>
      <SubgroupTitle nested>{ui("Σελίδα της υπηρεσίας")}</SubgroupTitle>
      <MediaPathField
        path="practice.services.image"
        rowLabel={ui("Υπηρεσία {number}", { number: index + 1 })}
        value={value.image}
        onChange={(image) => onChange(withServicePicture(value, "image", image))}
        frame={{ noun: "photo", value: value.imageFrame, onChange: (next) => onChange(withServiceFrame(value, "imageFrame", next)) }}
      />
      <LocalizedField
        path="practice.services.imageAlt.el"
        value={value.imageAlt ?? EMPTY_LOCALIZED}
        onChange={(imageAlt) => onChange({ ...value, imageAlt: localizedOrNull(imageAlt) })}
      />
      <LocalizedField
        path="practice.services.body.el"
        value={value.body ?? EMPTY_LOCALIZED}
        multiline
        rich
        onChange={(body) => onChange({ ...value, body: localizedOrNull(body) })}
      />
      <ObjectListField
        path="practice.services.sections"
        field={SERVICE_SECTIONS_FIELD}
        value={value.sections ?? []}
        onChange={(sections) => onChange(withOptionalField(value, "sections", sections as NonNullable<Service["sections"]>))}
        renderFields={FieldsEditor}
      />
      <ObjectListField
        path="practice.services.faq"
        field={SERVICE_FAQ_FIELD}
        value={value.faq ?? []}
        onChange={(faq) => onChange(withOptionalField(value, "faq", faq as NonNullable<Service["faq"]>))}
        renderFields={FieldsEditor}
      />
    </>
  );
}

/** The related services and the review date. */
function ServiceExtrasRelated({
  value,
  relatedChoices,
  onChange,
}: {
  value: Service;
  relatedChoices?: readonly ChoiceOption[];
  onChange: (next: Service) => void;
}) {
  return (
    <>
      <ChoiceListField
        path="practice.services.related"
        value={value.related ?? []}
        options={relatedChoices ?? relatedOptions([value], 0)}
        onChange={(related) => onChange(withOptionalField(value, "related", related))}
      />
      <NullableTextField
        path="practice.services.reviewedAt"
        type="date"
        value={value.reviewedAt ?? null}
        onChange={(reviewedAt) => onChange(withOptionalField(value, "reviewedAt", reviewedAt))}
      />
    </>
  );
}

/** The optional SEO pair, collapsed under «Προχωρημένα (Google)». */
function ServiceExtrasSeo({ value, onChange }: { value: Service; onChange: (next: Service) => void }) {
  return (
    <>
      <details className="admin-details">
        <summary>{ui("Προχωρημένα (Google)")}</summary>
        <p className="field-desc">{ui("Τίτλος και περιγραφή για τις μηχανές αναζήτησης.")}</p>
        <div className="field-group" style={{ marginTop: "0.6rem" }}>
          <LocalizedField
            path="practice.services.seo.title.el"
            advisoryMax={SEO_TITLE_MAX}
            titled
            value={value.seo?.title ?? EMPTY_LOCALIZED}
            onChange={(title) =>
              onChange({ ...value, seo: nextServiceSeo(value.seo, { title: localizedOrNull(title) }) })
            }
          />
          <LocalizedField
            path="practice.services.seo.description.el"
            value={value.seo?.description ?? EMPTY_LOCALIZED}
            multiline
            onChange={(description) =>
              onChange({ ...value, seo: nextServiceSeo(value.seo, { description: localizedOrNull(description) }) })
            }
          />
        </div>
      </details>
    </>
  );
}

/**
 * What is wrong or risky in the services list, under it (`serviceWarnings`, src/lib/service-form.ts): the
 * three things the schema refuses (a missing identifier leaves the service out of the save; an invalid or repeated
 * one fails it) and some advice. The «saved» identifiers are the document's as the editor loaded it
 * (`EditorContext.warnedServiceSlugs`; a list outside the editor keeps the ones of its first render), so a renamed
 * or deleted service can name the address it loses, however often the form is mounted again.
 * A warning, never a block: a half-filled new row is a normal mid-edit state.
 */
function ServiceWarnings({ rows, savedSlugs }: { rows: Practice["services"]; savedSlugs: ReadonlySet<string> }) {
  const warnings = serviceWarnings(rows, savedSlugs);
  if (warnings.length === 0) return null;
  return (
    <div className="save-status save-status-warn" role="status" data-service-warnings="">
      <ul className="plain-list">
        {warnings.map((warning) => (
          <li key={warning}>{warning}</li>
        ))}
      </ul>
    </div>
  );
}

/** No identifier was saved before (a list drawn outside the editor, a test). */
const NO_SLUGS: ReadonlySet<string> = new Set();

const serviceLabel = (index: number) => ui("Υπηρεσία {number}", { number: index + 1 });

/** What «Αφαίρεση» of a service asks first: the service takes its own page with it. */
export function serviceRemovalMessage(service: Pick<Service, "name" | "slug">): string {
  const name = service.name.el.trim() || service.slug || ui("χωρίς όνομα");
  return ui(
    "Η υπηρεσία «{name}» αφαιρείται μαζί με τη σελίδα της (κείμενο, ενότητες, ερωτήσεις, κείμενα για το Google). Αμέσως μετά μπορείτε να την επαναφέρετε με «Αναίρεση» κάτω από τη λίστα.",
    { name },
  );
}

/**
 * Add / edit / reorder / remove `practice.services[]`: the card fields of each row (identifier, name, short
 * description, duration, the group it is listed under, icon), then the fields of its own page
 * (`ServiceExtras`), then the warnings under the list. Every service gets a page at `/services/<slug>`, so the
 * identifier is its address, and the schema refuses a missing, invalid or repeated one. Removing a service asks
 * first, through the editor's dialog (none outside the editor frame).
 */
export function ServicesList({
  value,
  onChange,
  previewPages = false,
}: {
  value: Practice["services"];
  onChange: (next: Practice["services"]) => void;
  /** «Ρυθμίσεις ιστότοπου → Ιατρείο» (D2): the service being edited shows its own page in the preview. */
  previewPages?: boolean;
}) {
  const editor = useContext(EditorContext);
  const dialogs = editor?.dialogs;
  const showService = editor?.showService;
  const confirmRemove = useMemo(
    () =>
      dialogs
        ? (_index: number, service: Service) =>
            dialogs.confirm({
              title: "Αφαίρεση υπηρεσίας",
              message: serviceRemovalMessage(service),
              confirmLabel: "Αφαίρεση",
              destructive: true,
            })
        : undefined,
    [dialogs],
  );
  // The identifiers the document held when the editor opened: their addresses may be live, so a name never moves
  // them. From the editor, not from this list's first render: the list mounts again with every open of the sheet.
  const [firstRenderSlugs] = useState(() => savedServiceSlugs(value));
  const followedSlugs = editor?.followedServiceSlugs ?? firstRenderSlugs;
  const warnedSlugs = editor?.warnedServiceSlugs ?? firstRenderSlugs;
  // A new service's identifier follows its Greek name (D4) until it is typed by hand or was saved before.
  const followNames = (next: Practice["services"]) => onChange([...withFollowedSlugs(value, next, followedSlugs)]);
  const { rootRef, addRef, ...list } = useObjectList(value, followNames, serviceLabel, confirmRemove);
  // D2: the service whose fields have the keyboard shows its own page in the preview — again when its identifier
  // changes (written from its name as it is typed), so the preview follows the row being edited.
  useEffect(() => {
    const root = rootRef?.current;
    if (!previewPages || !showService || !root) return;
    const show = () => {
      const slug = focusedServiceSlug(root, value);
      if (slug) showService(slug);
    };
    if (root.contains(document.activeElement)) show();
    root.addEventListener("focusin", show);
    return () => root.removeEventListener("focusin", show);
  }, [previewPages, showService, rootRef, value]);
  return <ServicesListBody value={value} onChange={onChange} list={list} savedSlugs={warnedSlugs} rootRef={rootRef} addRef={addRef} />;
}

/**
 * The identifier of the service row (a child of the list's `root`) that holds the keyboard, when it is a valid one
 * (a page exists for it); else null. The row itself, not a list inside it (its sections, its questions).
 */
function focusedServiceSlug(root: HTMLElement, rows: Practice["services"]): string | null {
  const focused = document.activeElement;
  const row = Array.from(root.children).find((child) => child.contains(focused));
  // The «+ Προσθήκη υπηρεσίας» line and the warnings are children too, but no service row.
  const index = row?.getAttribute(ITEM_INDEX_ATTRIBUTE);
  if (index === null || index === undefined) return null;
  const slug = rows[Number(index)]?.slug ?? "";
  return isServiceSlug(slug) ? slug : null;
}

/** `ServicesList` without its hooks. */
export function ServicesListBody({
  value,
  onChange,
  list,
  savedSlugs = NO_SLUGS,
  rootRef,
  addRef,
}: {
  value: Practice["services"];
  onChange: (next: Practice["services"]) => void;
  list: ObjectListView<Service>;
  /** The identifiers the list held when the editor opened (`ServicesList`). */
  savedSlugs?: ReadonlySet<string>;
} & ListRefs) {
  function add() {
    const row = newService();
    onChange([...value, row]);
    list.added(row);
  }

  return (
    <div ref={rootRef} className="field-group">
      {value.length === 0 ? <p className="field-desc">{ui("Καμία υπηρεσία ακόμη.")}</p> : <RequiredLegend />}
      {value.map((service, index) => (
        <ServiceRow
          key={list.keys[index]}
          rowKey={list.keys[index]}
          service={service}
          index={index}
          count={value.length}
          relatedChoices={relatedOptions(value, index)}
          commands={list.commands}
        />
      ))}
      <RemovedRowNotice removed={list.removed} onRestore={list.restore} />
      <div className="section-add">
        <button ref={addRef} type="button" className="button-ghost" onClick={add}>
          {ui("+ Προσθήκη υπηρεσίας")}
        </button>
      </div>
      <ServiceWarnings rows={value} savedSlugs={savedSlugs} />
    </div>
  );
}

interface ServiceRowProps {
  rowKey: string;
  service: Service;
  index: number;
  count: number;
  relatedChoices: readonly ChoiceOption[];
  commands: RowCommands<Service>;
}

/** A typed address the schema would refuse (an empty one is a new row, still following its name). */
function hasInvalidSlug(slug: string): boolean {
  return slug !== "" && !isServiceSlug(slug);
}

/**
 * The service's page address, the technical field, under a closed «Για προχωρημένους». It opens by itself while the
 * address is one the schema refuses, and its open state is its own: drawn from the address alone, it would close
 * under the Owner's typing the moment the address turned valid.
 */
function ServiceAddressFold({ slug, children }: { slug: string; children: ReactNode }) {
  const invalid = hasInvalidSlug(slug);
  const [open, setOpen] = useOpenOnTurningInvalid(invalid, invalid);
  return (
    <details className="admin-details" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>{ui("Για προχωρημένους")}</summary>
      <div className="field-group" style={{ marginTop: "0.6rem" }}>
        {children}
      </div>
    </details>
  );
}

/** One service: redrawn only when its own object, its place or its «Σχετικές υπηρεσίες» choices change. */
export const ServiceRow = memo(function ServiceRow({ rowKey, service, index, count, relatedChoices, commands }: ServiceRowProps) {
  const label = serviceLabel(index);
  const patch = (changes: Partial<Service>) => commands.update(index, { ...service, ...changes });
  return (
    <CollapsibleRow
      attributes={rowAttributes(rowKey, index, label)}
      header={
        <div className="element-row-header">
          <span className="field-label">#{index + 1}</span>
          <ListRowActions
            index={index}
            count={count}
            label={label}
            onMove={(to) => commands.move(index, to)}
            onRemove={() => commands.remove(index)}
          />
        </div>
      }
      summary={rowSummary(service.name.el, label)}
      // A refused address opens its own fold, so its row opens too: the problem is never inside a closed row.
      startsOpen={service.name.el.trim() === "" || hasInvalidSlug(service.slug)}
      invalid={hasInvalidSlug(service.slug)}
    >
      <LocalizedField path="practice.services.name.el" value={service.name} onChange={(name) => patch({ name })} />
      <LocalizedField
        path="practice.services.description.el"
        value={service.description}
        multiline
        onChange={(description) => patch({ description })}
      />
      <NullableNumberField path="practice.services.duration" min={1} value={service.duration} onChange={(duration) => patch({ duration })} />
      <LocalizedField
        path="practice.services.group.el"
        value={service.group ?? EMPTY_LOCALIZED}
        onChange={(group) => commands.update(index, withServiceGroup(service, group))}
      />
      <MediaPathField
        path="practice.services.icon"
        rowLabel={label}
        value={service.icon}
        onChange={(icon) => commands.update(index, withServicePicture(service, "icon", icon))}
        frame={{ noun: "icon", value: service.iconFrame, onChange: (next) => commands.update(index, withServiceFrame(service, "iconFrame", next)) }}
      />
      <ServiceAddressFold slug={service.slug}>
        <TextField path="practice.services.slug" value={service.slug} onChange={(slug) => patch({ slug })} />
      </ServiceAddressFold>
      {/* The whole row is replaced, not merged: an emptied plan-36 field must lose its key. */}
      <ServiceExtras value={service} index={index} relatedChoices={relatedChoices} onChange={(next) => commands.update(index, next)} />
    </CollapsibleRow>
  );
}, sameServiceRow);

function sameServiceRow(before: ServiceRowProps, after: ServiceRowProps): boolean {
  return (
    before.service === after.service &&
    before.rowKey === after.rowKey &&
    before.index === after.index &&
    before.count === after.count &&
    before.commands === after.commands &&
    sameChoices(before.relatedChoices, after.relatedChoices)
  );
}

const cvEntryLabel = (group: CvGroup, index: number) => ui("{group}: εγγραφή {number}", { group: ui(CV_HEADINGS[group]), number: index + 1 });

/**
 * Add / edit / reorder / remove one of `practice.cv`'s five groups (all the
 * same `CvEntry` shape; only their labels differ, which is why `group` picks
 * the `practice.cv.<group>.*` label paths). `subtitle` and `period` are
 * optional in the schema, so emptying both locales writes back `null`; the
 * plan-36 `url` (a DOI or PubMed link) is stored trimmed and, emptied, loses its key.
 * `firstItem` is the item index of the group's first row (see `CvForm`).
 */
function CvGroupList({
  group,
  value,
  onChange,
  firstItem = 0,
}: {
  group: CvGroup;
  value: CvEntry[];
  onChange: (next: CvEntry[]) => void;
  firstItem?: number;
}) {
  const rowLabel = useCallback((index: number) => cvEntryLabel(group, index), [group]);
  const { rootRef, addRef, ...list } = useObjectList(value, onChange, rowLabel);
  return <CvGroupListBody group={group} value={value} onChange={onChange} firstItem={firstItem} list={list} rootRef={rootRef} addRef={addRef} />;
}

/** `CvGroupList` without its hooks. */
export function CvGroupListBody({
  group,
  value,
  onChange,
  firstItem = 0,
  list,
  rootRef,
  addRef,
}: {
  group: CvGroup;
  value: CvEntry[];
  onChange: (next: CvEntry[]) => void;
  firstItem?: number;
  list: ObjectListView<CvEntry>;
} & ListRefs) {
  function add() {
    const row: CvEntry = { title: { el: "", en: "" }, subtitle: null, period: null };
    onChange([...value, row]);
    list.added(row);
  }

  return (
    <div ref={rootRef} className="field-group">
      {value.length === 0 ? <p className="field-desc">{ui("Καμία εγγραφή ακόμη.")}</p> : null}
      {value.map((entry, index) => (
        <CvEntryRow
          key={list.keys[index]}
          rowKey={list.keys[index]}
          group={group}
          entry={entry}
          index={index}
          item={firstItem + index}
          count={value.length}
          commands={list.commands}
        />
      ))}
      <RemovedRowNotice removed={list.removed} onRestore={list.restore} />
      <div className="section-add">
        <button ref={addRef} type="button" className="button-ghost" aria-label={addButtonName(ui(CV_HEADINGS[group]))} onClick={add}>
          {ui("+ Προσθήκη")}
        </button>
      </div>
    </div>
  );
}

const CvEntryRow = memo(function CvEntryRow({
  rowKey,
  group,
  entry,
  index,
  item,
  count,
  commands,
}: {
  rowKey: string;
  group: CvGroup;
  entry: CvEntry;
  index: number;
  /** The row's place among all the CV's entries (`CvForm`). */
  item: number;
  count: number;
  commands: RowCommands<CvEntry>;
}) {
  const label = cvEntryLabel(group, index);
  const patch = (changes: Partial<CvEntry>) => commands.update(index, { ...entry, ...changes });
  return (
    <CollapsibleRow
      attributes={rowAttributes(rowKey, item, label)}
      header={
        <div className="element-row-header">
          <span className="field-label">#{index + 1}</span>
          <ListRowActions
            index={index}
            count={count}
            label={label}
            onMove={(to) => commands.move(index, to)}
            onRemove={() => commands.remove(index)}
          />
        </div>
      }
      summary={rowSummary(entry.title.el, label)}
      startsOpen={entry.title.el.trim() === ""}
    >
      <LocalizedField path={`practice.cv.${group}.title.el`} value={entry.title} onChange={(title) => patch({ title })} />
      <LocalizedField
        path={`practice.cv.${group}.subtitle.el`}
        value={entry.subtitle ?? EMPTY_LOCALIZED}
        onChange={(subtitle) => patch({ subtitle: localizedOrNull(subtitle) })}
      />
      <LocalizedField
        path={`practice.cv.${group}.period.el`}
        value={entry.period ?? EMPTY_LOCALIZED}
        onChange={(period) => patch({ period: localizedOrNull(period) })}
      />
      <NullableTextField
        path={`practice.cv.${group}.url`}
        type="url"
        value={entry.url ?? null}
        onChange={(url) => commands.update(index, withOptionalField(entry, "url", url?.trim() || null))}
      />
    </CollapsibleRow>
  );
});
