"use client";

import { memo, useCallback, useId, useMemo, type ComponentProps, type ReactNode } from "react";
import {
  redirectsSlice,
  redirectWarnings,
  REDIRECTS_FIELD,
  REDIRECTS_PATH,
  SITE_FIELD_SPECS,
  writeRedirects,
  type RedirectsSlice,
  type SiteSpecId,
} from "@/lib/field-specs/site";
import { effectiveSiteName, withDerivedIdentity } from "@/lib/derived-identity";
import { pageLabel } from "@/lib/page-labels";
import type { Content, DoctorContent } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { ContactInfoForm, IdentityForm, legalRemovalConfirm, RatingForm, ratingRemovalConfirm, SocialLinksForm } from "./content-forms";
import { dataSourceHandlers, SiteSpecFields } from "./data-source-form";
import { PageChoicesContext, useEditor, type PageChoice, type SiteGroup } from "./editor-context";
import { ObjectListField } from "./field-kit-lists";
import { hostUrls } from "./host";
import { PracticeForm } from "./practice-forms";
import { TitleSuffixContext } from "./title-suffix-context";
import { MachineTranslation } from "./machine-translation";
import { RatingScan } from "./rating-scan";
import { FieldsEditor } from "./spec-editor";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * The forms of the site settings (plan 34, DESIGN §4.1; drawn by `panels/site-settings-sheet.tsx`, one card per
 * group): everything that belongs to the site and to no single page. First the forms with logic of their own —
 * Ταυτότητα · Επικοινωνία & ωράριο · Βαθμολογία · Ιατρείο — then the groups drawn from the
 * site field specs (`SITE_FIELD_SPECS`, `src/lib/field-specs/site.ts`) with the same widgets as a section's
 * settings: Κεφαλίδα & υποσέλιδο · Ανακοίνωση · Μπάρα κινητού · Διαδίκτυο. Last, «Για προχωρημένους»: the redirects,
 * the 404 page and the switch that shows «Δεδομένα JSON» under «Βοήθεια» (the frame keeps it per browser). Page SEO
 * and menu labels are per page: they live in the page's own settings.
 *
 * The forms are memo'd and take stable handlers (the updater form of `setContent`), so typing in one re-renders
 * only that one — the redirects list too (`RedirectsList`), whose check walks every rule over every live address.
 */

/** What each group holds, said under its name in one full sentence (a second one where a rule needs saying). */
export const SITE_GROUP_HINTS: Readonly<Record<SiteGroup, string>> = {
  identity: "Εδώ ορίζετε το όνομα, το σλόγκαν, το λογότυπο και τα νομικά στοιχεία του ιατρείου.",
  contact: "Εδώ ορίζετε το τηλέφωνο, το email, τη διεύθυνση και το ωράριο λειτουργίας.",
  rating: "Εδώ ορίζετε τη βαθμολογία και τον αριθμό κριτικών που εμφανίζονται στον ιστότοπο, σε κάθε ενότητα κριτικών.",
  practice: "Εδώ ορίζετε τα στοιχεία του ιατρού: το ονοματεπώνυμό του, την ειδικότητα, τους τίτλους, τις υπηρεσίες και το βιογραφικό.",
  chrome: "Εδώ ορίζετε το κουμπί και το μενού της κεφαλίδας και τα κείμενα του υποσέλιδου. Ισχύουν σε κάθε σελίδα.",
  announcement: "Η ανακοίνωση είναι μια μπάρα με ένα σύντομο μήνυμα στην κορυφή κάθε σελίδας, για όσο διάστημα ορίσετε.",
  mobileBar: "Η μπάρα ενεργειών δείχνει κουμπιά γρήγορων ενεργειών στο κάτω μέρος της οθόνης των κινητών.",
  presence: "Εδώ ορίζετε τους συνδέσμους προς τα προφίλ του ιατρείου σε άλλες πλατφόρμες και στα κοινωνικά δίκτυα. Ένας σύνδεσμος που μένει κενός δεν εμφανίζεται.",
  advanced: "Οι ρυθμίσεις αυτές χρειάζονται σπάνια. Αλλάξτε τες μόνο αν γνωρίζετε τι κάνουν.",
};

/**
 * The redirects list with what is wrong in it (`redirectWarnings`) under it. Memo'd on the parts of the document
 * it reads (`redirectsSlice`: the rows, the pages, the services), like every other form of the tab: a keystroke
 * in another group neither redraws the list nor runs the check again.
 */
export const RedirectsList = memo(function RedirectsList({
  redirects,
  pages,
  vertical,
  services,
  onChange,
}: RedirectsSlice & { onChange: (rows: unknown[]) => void }) {
  const problems = redirects.length > 0 ? redirectWarnings({ vertical, pages, practice: { services }, redirects }) : [];
  return (
    <>
      <ObjectListField path={REDIRECTS_PATH} field={REDIRECTS_FIELD} value={redirects} onChange={onChange} renderFields={FieldsEditor} />
      {problems.length > 0 ? (
        <div className="save-status save-status-warn" role="status" data-redirect-warnings="">
          <ul className="plain-list">
            {problems.map((problem) => (
              <li key={problem}>{problem}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </>
  );
});

/** What `useSiteGroupForms` hands its callers: each group's forms, unlocked, for a `<details>` or a card. */
interface SiteGroupForms {
  /** The forms of group `id` (not «Για προχωρημένους», whose parts are below), without a lock around them. */
  forms: (id: Exclude<SiteGroup, "advanced">) => ReactNode;
  /** «Για προχωρημένους»: the redirects and the 404 page (locked on a read-only site)… */
  advancedForms: ReactNode;
  /** …and the «Δεδομένα JSON» switch, which edits nothing and so is never locked. */
  jsonSwitch: ReactNode;
  /** «Αυτόματη μετάφραση» on a writable site, else null. */
  translation: ReactNode;
}

/** The rating form, with the reading of the numbers under it on a writable site. */
function UseSiteGroupFormsRating({
  content,
  onRating,
  confirmRating,
  readOnly,
  ratingScanUrl,
}: {
  content: Content;
  onRating: ComponentProps<typeof RatingForm>["onChange"];
  confirmRating: ComponentProps<typeof RatingForm>["confirmRemoval"];
  readOnly: boolean;
  ratingScanUrl: ComponentProps<typeof RatingScan>["url"];
}) {
  return (
    <>
      <RatingForm value={content.rating} onChange={onRating} confirmRemoval={confirmRating} />
      {!readOnly ? <RatingScan content={content} url={ratingScanUrl} /> : null}
    </>
  );
}

/** The doctor's details and, under them, the service pages' note. */
function UseSiteGroupFormsPractice({
  content,
  onPractice,
  serviceNote,
}: {
  content: Content;
  onPractice: ComponentProps<typeof PracticeForm>["onChange"];
  serviceNote: ReactNode;
}) {
  return (
    <>
      <TitleSuffixContext value={withDerivedIdentity(content).identity.name}>
        <PracticeForm value={content.practice} onChange={onPractice} />
      </TitleSuffixContext>
      <SubgroupTitle>{ui("Σελίδες υπηρεσιών")}</SubgroupTitle>
      {serviceNote}
    </>
  );
}

/** The header and footer group: the easy-use fields, the header (which can link to pages), the footer. */
function UseSiteGroupFormsChrome({
  pageChoices,
  easyUse,
  header,
  footer,
}: {
  pageChoices: PageChoice[];
  easyUse: ReactNode;
  header: ReactNode;
  footer: ReactNode;
}) {
  return (
    <div className="field-group">
      {easyUse}
      <SubgroupTitle>{ui("Κεφαλίδα")}</SubgroupTitle>
      <PageChoicesContext value={pageChoices}>{header}</PageChoicesContext>
      <SubgroupTitle>{ui("Υποσέλιδο")}</SubgroupTitle>
      {footer}
    </div>
  );
}

/** The presence group: the links, the profiles and the social links of the contact data. */
function UseSiteGroupFormsPresence({
  content,
  onContact,
  links,
  presence,
}: {
  content: Content;
  onContact: ComponentProps<typeof SocialLinksForm>["onChange"];
  links: ReactNode;
  presence: ReactNode;
}) {
  return (
    <>
      {links}
      {presence}
      <SocialLinksForm value={content.contact} onChange={onContact} />
    </>
  );
}

/** «Για προχωρημένους»: the redirects and the 404 page. */
function UseSiteGroupFormsAdvanced({
  content,
  onRedirects,
  notFound,
}: {
  content: Content;
  onRedirects: (rows: unknown[]) => void;
  notFound: ReactNode;
}) {
  return (
    <>
      <RedirectsList {...redirectsSlice(content)} onChange={onRedirects} />
      <SubgroupTitle>{ui("Σελίδα 404")}</SubgroupTitle>
      {notFound}
    </>
  );
}

/** The «Δεδομένα JSON» switch, which edits nothing. */
function UseSiteGroupFormsJsonSwitch({
  advancedId,
  advanced,
  onAdvancedChange,
}: {
  advancedId: string;
  advanced: boolean;
  onAdvancedChange: (on: boolean) => void;
}) {
  return (
    <>
      <SubgroupTitle>{ui("Τεχνικά δεδομένα")}</SubgroupTitle>
      <label className="field-toggle" htmlFor={advancedId}>
        <input id={advancedId} type="checkbox" checked={advanced} onChange={(event) => onAdvancedChange(event.target.checked)} />
        <span>
          <span className="field-label">{ui("Δεδομένα JSON")}</span>
          <span className="field-desc">
            {" "}
            {ui(
              "— προσθέτει στο μενού «Βοήθεια» το περιεχόμενο του ιστότοπου σε μορφή JSON, μόνο για ανάγνωση. Η επιλογή σας κρατιέται σε αυτόν τον περιηγητή.",
            )}
          </span>
        </span>
      </label>
    </>
  );
}

/**
 * The forms of the site's own data, built once for both places that show them (plan 62 Phase 5): the old
 * Ιστότοπος tab's `<details>` groups and the cards of «Ρυθμίσεις ιστότοπου» (`panels/site-settings-sheet.tsx`).
 * The forms are memo'd and take stable handlers, so typing in one re-renders only that one.
 */
export function useSiteGroupForms(content: Content, advanced: boolean, onAdvancedChange: (on: boolean) => void): SiteGroupForms {
  const { setContent, readOnly, dialogs, host } = useEditor();
  // «Ανάγνωση αριθμών» and «Αυτόματη μετάφραση» (p27-04): the control plane reads the pages and runs the translator.
  const { ratingScan: ratingScanUrl, translate: translateUrl } = hostUrls(host);
  const advancedId = useId();
  const onIdentity = useCallback((identity: Content["identity"]) => setContent((c) => ({ ...c, identity })), [setContent]);
  // The contact and rating forms are also a section's data forms: bound here by the very handlers they get there.
  const { contact: onContact, rating: onRating } = useMemo(() => dataSourceHandlers(setContent), [setContent]);
  // Asked before a rating that carries review texts is withdrawn (they go with it, and no form types them back).
  const confirmRating = useMemo(() => ratingRemovalConfirm(dialogs), [dialogs]);
  // Likewise the business details («Εμφάνιση νομικών στοιχείων»), which unticking drops all at once.
  const confirmLegal = useMemo(() => legalRemovalConfirm(dialogs), [dialogs]);
  // `practice` exists on the doctor document only; the form is rendered for a doctor document alone.
  const onPractice = useCallback(
    (practice: DoctorContent["practice"]) => setContent((c) => (c.vertical === "doctor" ? { ...c, practice } : c)),
    [setContent],
  );
  // The pages a menu group can link to (`PageSlugField`): the same objects until the pages change.
  const pageChoices = useMemo<PageChoice[]>(() => content.pages.map((page) => ({ slug: page.slug, label: pageLabel(page) })), [content.pages]);
  const onRedirects = useCallback((rows: unknown[]) => setContent((c) => writeRedirects(c, rows)), [setContent]);

  /** The form of one site field spec, on the slice of the document it edits. */
  const spec = (id: SiteSpecId) => (
    <SiteSpecFields spec={SITE_FIELD_SPECS[id]} slice={SITE_FIELD_SPECS[id].select(content)} vertical={content.vertical} content={content} onWrite={setContent} />
  );

  const forms = (id: Exclude<SiteGroup, "advanced">): ReactNode => {
    switch (id) {
      case "identity":
        return <IdentityForm value={content.identity} onChange={onIdentity} nameIsDerived={effectiveSiteName(content) !== ""} confirmLegalRemoval={confirmLegal} />;
      case "contact":
        return (
          <ContactInfoForm value={content.contact} onChange={onContact} showSocials={false} />
        );
      case "rating":
        return <UseSiteGroupFormsRating content={content} onRating={onRating} confirmRating={confirmRating} readOnly={readOnly} ratingScanUrl={ratingScanUrl} />;
      case "practice":
        return <UseSiteGroupFormsPractice content={content} onPractice={onPractice} serviceNote={spec("serviceNote")} />;
      case "chrome":
        return <UseSiteGroupFormsChrome pageChoices={pageChoices} easyUse={spec("easyUse")} header={spec("header")} footer={spec("footer")} />;
      case "announcement":
        return spec("announcement");
      case "mobileBar":
        return spec("mobileBar");
      case "presence":
        return <UseSiteGroupFormsPresence content={content} onContact={onContact} links={spec("links")} presence={spec("presence")} />;
    }
  };

  const advancedForms = <UseSiteGroupFormsAdvanced content={content} onRedirects={onRedirects} notFound={spec("notFound")} />;
  const jsonSwitch = <UseSiteGroupFormsJsonSwitch advancedId={advancedId} advanced={advanced} onAdvancedChange={onAdvancedChange} />;
  // A Greek-only site is asked for no English, so nothing offers to write it (UXF2 V3-5 review R2).
  const translation = readOnly || !content.identity.englishEnabled ? null : <MachineTranslation content={content} url={translateUrl} />;
  return { forms, advancedForms, jsonSwitch, translation };
}
