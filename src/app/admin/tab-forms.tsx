"use client";

import { Info, TriangleAlert } from "lucide-react";
import { useCallback, useLayoutEffect, useMemo, useRef } from "react";
import { formDeliveryStatus, formDeliveryStatusSentence } from "@/lib/form-delivery-status";
import { formDeliveryUpdater, withFormRecipient } from "@/lib/form-recipient";
import { formRemovalMessage, formUsages } from "@/lib/form-usage";
import {
  deliveryLacksTurnstile,
  FORMS_NO_TURNSTILE_EDITOR_SENTENCE,
  FORMS_NO_TURNSTILE_SENTENCE,
  SPAM_CHECK_BUTTON_LABEL,
} from "@/lib/forms-turnstile";
import { isNewsletterShown } from "@/lib/newsletter-setup";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { useEditor } from "./editor-context";
import { TextField, ToggleField } from "./field-kit";
import { FormsBuilderPanel } from "./forms-builder";
import { NewsletterSettings } from "./newsletter-settings";
import { SubgroupTitle } from "./ui-kit/subgroup-title";

/**
 * The line saying whether the form sends, drawn as a status (UXF2-B4-C): neutral with an Info icon when it is set up
 * (the editor cannot tell the address is confirmed, so not green), amber with a warning icon when it is not. Not a live
 * region: it follows the switch and the typing above it, which already say what changed. Left out when its only news is
 * the missing spam check, which the warning below already says (B4-10: one message, not two).
 */
function DeliveryStatus({ status }: { status: ReturnType<typeof formDeliveryStatus> }) {
  if (!status.sends && status.reason === "spam-check") return null;
  const Icon = status.sends ? Info : TriangleAlert;
  return (
    <p className={status.sends ? "save-status" : "save-status save-status-warn"} data-forms-delivery-status="">
      <Icon aria-hidden="true" size={16} style={{ verticalAlign: "-0.2em", marginInlineEnd: "0.4rem" }} />
      <span>{formDeliveryStatusSentence(status)}</span>
    </p>
  );
}

/**
 * The Φόρμες tab (plan 34, DESIGN §4.1): the «Φόρμα επικοινωνίας» group (delivery switch, recipient and a line saying
 * whether the form sends, UXF-34), the «Newsletter» group (the list, confirmation template and return page, plan 39
 * task 3), drawn only while the site shows a newsletter, and the forms builder. Loaded with `next/dynamic`.
 *
 * A form is tried out on the published site (its `/api/forms/<id>`): the editor has no such route, so each form
 * says where (`LOCAL_TEST_SEND_NOTE`, audit 37 B-16).
 *
 * Delivery on with no Turnstile key says so under the switch (`FORMS_NO_TURNSTILE_SENTENCE`, the pre-publish check's
 * sentence): the form would draw itself inert (ENGINE-05). When the host can open the spam-check set-up
 * (`spamCheck`, UXF2-B4-D) the warning is a short sentence with that button instead of the menu path.
 *
 * Each form is told where it is shown (`formUsages`, audit 37 B-15), so one in use keeps its identifier.
 * «Αφαίρεση φόρμας» asks first, naming those places, and is one undoable step with «Αναίρεση» (`commit`, B-6).
 */
export default function TabForms({ content }: { content: Content }) {
  const { setContent, readOnly, dialogs, commit, spamCheck } = useEditor();
  // The document as it is when «Αφαίρεση φόρμας» is answered, not as it was when the button was drawn.
  const latest = useRef(content);
  useLayoutEffect(() => {
    latest.current = content;
  });
  const onForms = useCallback((forms: Content["forms"]) => setContent((c) => ({ ...c, forms })), [setContent]);
  // The switch keeps «Παραλήπτης φόρμας»: both live in `formDelivery`, one above the other (UXF-34 review MAJ1).
  const onDelivery = useCallback((enabled: boolean) => setContent(formDeliveryUpdater(enabled)), [setContent]);
  // An empty text removes the key (the site's own default: «Email επικοινωνίας»).
  const onRecipient = useCallback((text: string) => setContent((c) => withFormRecipient(c, text)), [setContent]);
  const { forms, pages, blocks, unassigned } = content;
  // Recomputed only when the forms or the sections change, so the memo'd builder keeps its memo while typing elsewhere.
  const formPlaces = useMemo(
    () => Object.fromEntries(forms.map((form) => [form.id, formUsages({ pages, blocks, unassigned }, form.id)])),
    [forms, pages, blocks, unassigned],
  );
  const onRemoveForm = useCallback(
    async (index: number) => {
      const form = latest.current.forms[index];
      if (!form) return false;
      const name = form.name.el || form.id;
      const confirmed = await dialogs.confirm({
        title: "Αφαίρεση φόρμας",
        message: formRemovalMessage(name, formUsages(latest.current, form.id)),
        confirmLabel: "Αφαίρεση",
        destructive: true,
      });
      if (!confirmed) return false;
      const doc = latest.current;
      commit({ ...doc, forms: doc.forms.filter((candidate) => candidate !== form) }, ui("Η φόρμα «{name}» αφαιρέθηκε.", { name }));
      return true;
    },
    [dialogs, commit],
  );
  return (
    <fieldset className="editor-lock" disabled={readOnly}>
      <>
        {/* One group for everything that decides whether the contact form sends (UXF-34): the switch, where it goes, and the status. */}
        <div className="field-group" data-forms-delivery="">
          <SubgroupTitle>{ui("Φόρμα επικοινωνίας")}</SubgroupTitle>
          <ToggleField path="integrations.formDelivery.enabled" value={content.integrations.formDelivery.enabled} onChange={onDelivery} />
          <TextField path="integrations.formDelivery.recipient" type="email" value={content.integrations.formDelivery.recipient ?? ""} onChange={onRecipient} />
          <DeliveryStatus status={formDeliveryStatus(content)} />
          {deliveryLacksTurnstile(content) ? (
            <div data-forms-turnstile-group="">
              <p className="save-status save-status-warn" role="status" data-forms-turnstile="">
                {ui(spamCheck ? FORMS_NO_TURNSTILE_EDITOR_SENTENCE : FORMS_NO_TURNSTILE_SENTENCE)}
              </p>
              {spamCheck ? (
                <button type="button" className="button-ghost" onClick={() => spamCheck({ newsletterShown: isNewsletterShown(content) })} data-forms-spam-check="">
                  {ui(SPAM_CHECK_BUTTON_LABEL)}
                </button>
              ) : null}
            </div>
          ) : null}
        </div>
        {/* The newsletter's own settings only matter while the site shows a newsletter form (the footer column or a section). */}
        {isNewsletterShown(content) ? <NewsletterSettings content={content} /> : null}
      </>
      <FormsBuilderPanel
        value={forms}
        onChange={onForms}
        readOnly={readOnly}
        formPlaces={formPlaces}
        onRemoveForm={onRemoveForm}
      />
    </fieldset>
  );
}
