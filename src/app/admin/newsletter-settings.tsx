"use client";

import { listIdNumber, MIN_BREVO_ID, newsletterSetupGaps, newsletterSetupSentence, returnPageChoices } from "@/lib/newsletter-setup";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { useEditor } from "./editor-context";
import { FieldShell, NullableNumberField } from "./field-kit";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

type Brevo = Content["integrations"]["brevo"];

/** The group's hint, under its title. */
const NEWSLETTER_GROUP_HINT =
  "Οι ρυθμίσεις του Brevo, της υπηρεσίας που κρατά τη λίστα των συνδρομητών και στέλνει το email επιβεβαίωσης. Η φόρμα εγγραφής μπαίνει ως ενότητα «Newsletter» σε μια σελίδα ή στο υποσέλιδο.";

/**
 * The set-up warning (`newsletterSetupSentence`): shown in this group and in a newsletter section's form, only
 * while the site shows a newsletter form and something it needs is missing.
 */
export function NewsletterSetupNotice({ content }: { content: Content }) {
  const sentence = newsletterSetupSentence(newsletterSetupGaps(content));
  if (!sentence) return null;
  return (
    <p className="save-status save-status-warn" role="status" data-newsletter-setup="">
      {sentence}
    </p>
  );
}

/** «Σελίδα επιστροφής»: a dropdown of the site's pages (never typed); the first option stores `null`. */
function ReturnPageField({ content, value, onChange }: { content: Content; value: string | null; onChange: (next: string | null) => void }) {
  // A handful of pages: cheap enough to work out on every draw.
  const choices = returnPageChoices(content, value);
  return (
    <FieldShell path="integrations.brevo.returnPage">
      {(ids) => (
        <select
          id={ids.id}
          aria-describedby={ids.describedBy}
          className="field-input field-size-fit"
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value === "" ? null : event.target.value)}
        >
          {choices.map((choice) => (
            <option key={choice.value} value={choice.value}>
              {choice.label}
            </option>
          ))}
        </select>
      )}
    </FieldShell>
  );
}

/**
 * The «Newsletter» group of the Φόρμες tab (plan 39 task 3): the Brevo list and confirmation template as number
 * inputs, the return page as a dropdown, and the set-up warning. The Brevo key is not here: it is a secret of the
 * site's Worker, set from the dashboard («Κλειδί Brevo…»), never stored in the document.
 */
export function NewsletterSettings({ content }: { content: Content }) {
  const { setContent } = useEditor();
  const brevo = content.integrations.brevo;
  const write = (patch: Partial<Brevo>) =>
    setContent((current) => ({
      ...current,
      integrations: { ...current.integrations, brevo: { ...current.integrations.brevo, ...patch } },
    }));
  return (
    <div className="field-group" data-newsletter-settings="">
      <SubgroupTitle>Newsletter</SubgroupTitle>
      <p className="field-desc">{ui(NEWSLETTER_GROUP_HINT)}</p>
      <NewsletterSetupNotice content={content} />
      {/* Brevo's ids are whole numbers from 1: a −3 is said under the field and stays «missing» above (plan 41). */}
      <NullableNumberField
        path="integrations.brevo.listId"
        min={MIN_BREVO_ID}
        value={listIdNumber(brevo.listId)}
        onChange={(listId) => write({ listId })}
      />
      <NullableNumberField
        path="integrations.brevo.doiTemplateId"
        min={MIN_BREVO_ID}
        value={brevo.doiTemplateId}
        onChange={(doiTemplateId) => write({ doiTemplateId })}
      />
      <ReturnPageField content={content} value={brevo.returnPage} onChange={(returnPage) => write({ returnPage })} />
    </div>
  );
}
