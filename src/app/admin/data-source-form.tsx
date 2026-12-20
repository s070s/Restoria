"use client";

import { memo, useContext, useMemo, type ReactNode } from "react";
import { ADMIN_COLORS as P } from "@/lib/admin-palette";
import { DATA_HEADING_ATTRIBUTE, DATA_SOURCE_FIELD } from "@/lib/data-source";
import type { DataSource, SectionSpec } from "@/lib/field-spec";
import { SITE_FIELD_SPECS, siteFields, type SiteFieldSpec } from "@/lib/field-specs/site";
import type { Content, DoctorContent } from "@/lib/schema";
import { firstServices } from "@/lib/parts/presets/services";
import { ITEM_INDEX_ATTRIBUTE } from "@/lib/settings-focus";
import { ui } from "@/lib/ui-text";
import { ContactInfoForm, RatingForm, ratingRemovalConfirm } from "./content-forms";
import { EditorContext, SITE_GROUP_OF_SOURCE, useEditor, type SiteGroup } from "./editor-context";
import { LocalizedListField, StringListField } from "./field-kit";
import { FieldListStyles } from "./field-kit-lists";
import { CredentialsList, CvForm, ServicesList } from "./practice-forms";
import { FieldsEditor } from "./spec-editor";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * The data a section draws but the site owns (plan 34, DESIGN §3.4): a `services`, `cv`, `credentials`,
 * `insurance`, `expertise`, `reviews-strip`, `presence-links` or `contact-details` section keeps little in its
 * own props — its cards, entries and links are the practice's, the rating's, the presence links' or the
 * contact details'. `DataSourceForm` draws the form that owns that data right in the section's settings: the
 * very sub-form the Ιστότοπος tab shows (`dataBody`), bound the same way — memo'd on the slice of the
 * document it edits, with handlers that live as long as the form and write into the latest document — so a
 * click on the section in the preview lands on editable fields and not on a note, and typing in the section's
 * own fields above does not redraw it. «Άνοιγμα ρυθμίσεων» leads to the whole group.
 */

type Practice = DoctorContent["practice"];

/** A change of the document as a function of the latest one — the editor's updater-form `setContent` fits as is. */
type WriteContent = (write: (content: Content) => Content) => void;

/**
 * One group of site settings drawn from its field spec (`SITE_FIELD_SPECS`): the spec's fields for this
 * document, each writing the whole edited bag back through the spec. Memo'd on the slice of the document it
 * edits, so typing elsewhere does not redraw it.
 */
export const SiteSpecFields = memo(function SiteSpecFields({
  spec,
  slice,
  vertical,
  content,
  onWrite,
}: {
  spec: SiteFieldSpec;
  /** `spec.select(content)`. */
  slice: unknown;
  vertical: Content["vertical"];
  /** The whole document, for a warning that depends on a value outside the slice (the header button and the DoctorAnytime link). */
  content?: Content;
  onWrite: WriteContent;
}) {
  const warnings = spec.warnings ? spec.warnings(slice, new Date().toISOString().slice(0, 10), content) : [];
  const fields = siteFields(spec, slice, vertical);
  return (
    <div className="field-group">
      {FieldsEditor({
        fields,
        value: spec.read(slice),
        onChange: (next) => onWrite((content) => spec.write(content, next)),
        pathPrefix: spec.pathPrefix,
      })}
      {warnings.map((warning) => (
        <p key={warning} role="status" className="save-status save-status-warn" data-site-warning="">
          {warning}
        </p>
      ))}
    </div>
  );
});

/**
 * The row a pick lands on shows it: a row is focused by script after a click in the preview, which
 * `:focus-visible` does not match, so without this nothing on screen would say which card was meant. The same
 * for the form's heading, where a pick lands that names no row of the data (a review card: the rating has none).
 * Hoisted once into `<head>` by React.
 */
const STYLES = `[data-source] [${ITEM_INDEX_ATTRIBUTE}]:focus { outline: 3px solid ${P.focus}; outline-offset: 2px; }
[data-source] > [${DATA_HEADING_ATTRIBUTE}]:focus { outline: 3px solid ${P.focus}; outline-offset: 2px; }
@media (max-width: 767px) { [data-source] [${ITEM_INDEX_ATTRIBUTE}]:focus { outline-offset: -3px; } }`;

/**
 * The part of the document `source`'s form edits: the same object until that data changes, which is what the
 * form is memo'd on. `undefined` when this document has no such data (the practice's lists on a document of
 * another vertical); `null` is a real value (a site without a rating).
 */
export function dataSlice(content: Content, source: DataSource): unknown {
  switch (source) {
    case "contact":
      return content.contact;
    case "rating":
      return content.rating;
    case "presence":
      return content.presence;
    default:
      return content.vertical === "doctor" ? content.practice[source] : undefined;
  }
}

/** What each form hands back when its data is edited. */
interface DataHandlers {
  contact: (next: Content["contact"]) => void;
  rating: (next: Content["rating"]) => void;
  /** The presence links go through their spec, which writes a function of the document itself. */
  write: WriteContent;
  services: (next: Practice["services"]) => void;
  credentials: (next: Practice["credentials"]) => void;
  cv: (next: Practice["cv"]) => void;
  insurance: (next: Practice["insurance"]) => void;
  expertise: (next: Practice["expertise"]) => void;
}

/**
 * The handlers of the data forms over one `onWrite`: each writes its own part into the document as it is when
 * the edit lands (never into the one a render happened to see), and all of them stay the same functions for as
 * long as `onWrite` does — so a memo'd form keeps its memo. The Ιστότοπος tab binds its forms the same way.
 */
export function dataSourceHandlers(onWrite: WriteContent): DataHandlers {
  const practice = (patch: Partial<Practice>) =>
    onWrite((content) => (content.vertical === "doctor" ? { ...content, practice: { ...content.practice, ...patch } } : content));
  return {
    contact: (contact) => onWrite((content) => ({ ...content, contact })),
    rating: (rating) => onWrite((content) => ({ ...content, rating })),
    write: onWrite,
    services: (services) => practice({ services }),
    credentials: (credentials) => practice({ credentials }),
    cv: (cv) => practice({ cv }),
    insurance: (insurance) => practice({ insurance }),
    expertise: (expertise) => practice({ expertise }),
  };
}

export interface DataBodyProps {
  source: DataSource;
  /** `dataSlice(content, source)`, not `undefined`. */
  slice: unknown;
  vertical: Content["vertical"];
  handlers: DataHandlers;
  /** `RatingForm`'s `confirmRemoval`. */
  confirmRatingRemoval?: (reviews: number) => Promise<boolean>;
}

/** The form of `source` on its slice of the document. Hook-free, so a test reads the element it returns. */
export function dataBody({ source, slice, vertical, handlers, confirmRatingRemoval }: DataBodyProps): ReactNode {
  switch (source) {
    case "contact":
      // Under the data form's own h3, so its one heading is an h4 here (as the practice's sub-forms' are).
      return <ContactInfoForm value={slice as Content["contact"]} onChange={handlers.contact} hoursHeading="h4" />;
    case "rating":
      return <RatingForm value={slice as Content["rating"]} onChange={handlers.rating} reviewsHeading="h4" confirmRemoval={confirmRatingRemoval} />;
    case "presence":
      return <SiteSpecFields spec={SITE_FIELD_SPECS.presence} slice={slice} vertical={vertical} onWrite={handlers.write} />;
    case "services":
      return <ServicesList value={slice as Practice["services"]} onChange={handlers.services} />;
    case "credentials":
      return <CredentialsList value={slice as Practice["credentials"]} onChange={handlers.credentials} />;
    case "cv":
      return <CvForm value={slice as Practice["cv"]} onChange={handlers.cv} />;
    case "insurance":
      return <LocalizedListField path="practice.insurance.el" value={slice as Practice["insurance"]} onChange={handlers.insurance} />;
    case "expertise":
      return <LocalizedListField path="practice.expertise.el" value={slice as Practice["expertise"]} onChange={handlers.expertise} />;
  }
}

/**
 * The same, behind one memo boundary for every source (in the Ιστότοπος tab the whole `PracticeForm` is the
 * boundary), so a keystroke elsewhere in the document never redraws them. Its props change only when the slice
 * does; inside, the practice's lists memo each row on its own object (`useObjectList`), so typing in one service
 * redraws that service only.
 */
const DataBody = memo(function DataBody(props: DataBodyProps) {
  return dataBody(props);
});

/**
 * The services a `services` section draws: the first `limit` of the site's list, or all of them when the section has
 * no usable limit (empty means «all of them», as the section's field says). The cut itself is the renderer's
 * (`firstServices`), so the panel and the page cannot drift.
 */
export function shownServices(services: Practice["services"], sectionProps: Readonly<Record<string, unknown>>): Practice["services"] {
  const limit = sectionProps.limit;
  if (typeof limit !== "number" || !(limit >= 1)) return services;
  return firstServices(services, Math.floor(limit));
}

/** The field of «Ρυθμίσεις ιστότοπου» a service's name opens at: the first field of its row (`siteFieldTarget`). */
export function serviceNameFieldPath(index: number): string {
  return `practice.services.${index}.name.el`;
}

/** A service's name was pressed: the site settings open at that service's row, its name field taking the keyboard. */
export function openServiceInSettings(openSiteGroup: (group: SiteGroup, field?: string) => void, index: number): void {
  openSiteGroup(SITE_GROUP_OF_SOURCE.services, serviceNameFieldPath(index));
}

/** What a services section says of the shared list: how many it shows and which, not the whole list's form (UXF-32). */
function servicesSummarySentence(shown: number, total: number): string {
  if (total === 0) return ui("Καμία υπηρεσία ακόμη.");
  if (shown < total) return ui("Εμφανίζονται οι πρώτες {shown} από τις {total} υπηρεσίες.", { shown, total });
  return total === 1 ? ui("Εμφανίζεται 1 υπηρεσία.") : ui("Εμφανίζονται όλες οι {total} υπηρεσίες.", { total });
}

/**
 * The compact stand-in for the services list in a section's settings: one line saying how many services the section
 * shows, then their names. Each name is a button that opens that service's row in the site settings, and carries its
 * item index, so a pick on the n-th card in the preview lands on it (`dataItemTarget`) and one more press edits it; the
 * list itself (identifiers, pictures, frames) is edited once, there. Hook-free, so a test can call it as a function.
 * Without `onOpenService` (no editor around it) the names are plain, still focusable rows.
 */
export function ServicesSummary({
  services,
  sectionProps,
  onOpenService,
}: {
  services: Practice["services"];
  sectionProps: Readonly<Record<string, unknown>>;
  onOpenService?: (index: number) => void;
}) {
  const shown = shownServices(services, sectionProps);
  return (
    <div className="field-group">
      <p className="field-desc">{servicesSummarySentence(shown.length, services.length)}</p>
      <ol className="field-desc">
        {/* The list is read-only and in order, so the index is the key (a new service has no slug yet). */}
        {shown.map((service, index) => {
          const name = service.name.el || ui("Υπηρεσία {number}", { number: index + 1 });
          return (
            <li key={index} tabIndex={onOpenService ? undefined : -1} {...(onOpenService ? {} : { [ITEM_INDEX_ATTRIBUTE]: index })}>
              {onOpenService ? (
                <button
                  type="button"
                  className="button-ghost"
                  title={ui("Επεξεργασία στις Ρυθμίσεις ιστότοπου")}
                  onClick={() => onOpenService(index)}
                  {...{ [ITEM_INDEX_ATTRIBUTE]: index }}
                >
                  {name}
                </button>
              ) : (
                name
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

interface DataSourceFormProps {
  /** `spec.data.source` of the section whose settings this is part of. */
  source: DataSource;
  content: Content;
  /** The section's own props (a services section's «Πόσες εμφανίζονται»); none for a form outside a section. */
  sectionProps?: Readonly<Record<string, unknown>>;
  /** Stable (the editor's `setContent`): the forms' handlers are made from it once. */
  onContentChange: WriteContent;
}

/**
 * The form in a section's settings. A pick in the preview on the n-th card brings the keyboard to that row of
 * it: the settings panel finds the row in here (`sectionFocusTarget`, `src/lib/data-source.ts`) and focuses it,
 * as it does for any other field — the form itself moves no focus. A pick that names no row of this data lands
 * on the heading, which is why the heading can take the focus.
 */
export function DataSourceForm({ source, content, sectionProps = {}, onContentChange }: DataSourceFormProps) {
  const editor = useContext(EditorContext);
  const handlers = useMemo(() => dataSourceHandlers(onContentChange), [onContentChange]);
  const dialogs = editor?.dialogs;
  const confirmRatingRemoval = useMemo(() => ratingRemovalConfirm(dialogs), [dialogs]);

  const slice = dataSlice(content, source);
  const has = slice !== undefined;
  return (
    <div className="field-group" data-field-path={DATA_SOURCE_FIELD} data-source={source}>
      <style href="restoria-data-source-form" precedence="medium">
        {STYLES}
      </style>
      {/* Sets the shared data apart from the section's own fields above it, and gives the sub-forms' own
          headings (h4) a parent under the h2 above: «Ρυθμίσεις ενότητας» in the Σελίδες tab, the tab's own
          (visually hidden) «Κοινές ενότητες» in the «Κοινές ενότητες» tab. */}
      <SubgroupTitle tabIndex={-1} {...{ [DATA_HEADING_ATTRIBUTE]: "" }}>
        {ui("Κοινά δεδομένα ιστότοπου")}
      </SubgroupTitle>
      {has && source === "services" ? (
        // A section shows its own selection and how many; the whole shared list is edited in the settings.
        <ServicesSummary
          services={slice as Practice["services"]}
          sectionProps={sectionProps}
          onOpenService={editor?.openSiteGroup ? (index) => openServiceInSettings(editor.openSiteGroup, index) : undefined}
        />
      ) : has ? (
        // The form's own lock: «Άνοιγμα ρυθμίσεων» below edits nothing and stays usable on a read-only site.
        <fieldset className="editor-lock" disabled={editor?.readOnly ?? false}>
          <DataBody source={source} slice={slice} vertical={content.vertical} handlers={handlers} confirmRatingRemoval={confirmRatingRemoval} />
        </fieldset>
      ) : (
        <p className="field-desc">{ui("Αυτά τα στοιχεία υπάρχουν μόνο σε ιστότοπο ιατρείου.")}</p>
      )}
      {has && editor?.openSiteGroup ? (
        <div className="section-add">
          <button
            type="button"
            className="button-ghost"
            title={ui("Άνοιγμα στις Ρυθμίσεις ιστότοπου")}
            onClick={() => editor.openSiteGroup(SITE_GROUP_OF_SOURCE[source])}
          >
            {source === "services" ? ui("Επεξεργασία υπηρεσιών…") : ui("Άνοιγμα ρυθμίσεων")}
          </button>
        </div>
      ) : null}
    </div>
  );
}

/**
 * The data form of a section whose content is the site's own data (`spec.data`: services, CV, credentials,
 * insurers, expertise, the rating, the platform links, the contact details); nothing for any other section.
 * Drawn under the section's own fields wherever they are edited — a page section's settings in the Σελίδες tab
 * and a shared block in the «Κοινές ενότητες» tab — so a data note that names «Ρυθμίσεις ιστότοπου» always has that form
 * below it. Bound to the editor's own `setContent`.
 */
export function SectionDataForm({
  spec,
  content,
  sectionProps,
}: {
  spec: SectionSpec | undefined;
  content: Content;
  /** The section's own props: what a section shows of its shared data (a services section's limit). */
  sectionProps?: Readonly<Record<string, unknown>>;
}) {
  const { setContent } = useEditor();
  const source = spec?.data?.source;
  if (!source) return null;
  return (
    <>
      <FieldListStyles />
      <DataSourceForm source={source} content={content} sectionProps={sectionProps} onContentChange={setContent} />
    </>
  );
}
