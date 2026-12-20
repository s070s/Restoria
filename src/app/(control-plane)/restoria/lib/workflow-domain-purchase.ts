/**
 * «Αγορά τομέα» (RS-AUTO-08-e): the editor names the site's domain, opens the registrar's home page (the Owner picks which)
 * and afterwards looks in the public DNS whether the domain now exists. It never acts on a purchase page: the details and the
 * payment are a person's own clicks, and no step writes anything to Cloudflare.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-domain-purchase-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const DOMAIN_PURCHASE_ID = "domain-purchase";

export const DOMAIN_PURCHASE: WorkflowDefinition = {
  id: DOMAIN_PURCHASE_ID,
  title: "Αγορά τομέα",
  description: "Δείχνει τον τομέα του ιστότοπου, ανοίγει τη σελίδα του καταχωρητή για την αγορά και ελέγχει στο δημόσιο DNS ότι ο τομέας υπάρχει.",
  scope: "site",
  steps: [
    { id: "domain", title: "Ο τομέας του ιστότοπου", kind: "api" },
    {
      id: "buy",
      title: "Αγορά στον καταχωρητή",
      kind: "human",
      human: {
        instructions:
          "Ανοίξτε τη σελίδα του καταχωρητή που διαλέξατε και αγοράστε τον τομέα που γράφει το πεδίο, με τα στοιχεία του γιατρού ή του ιατρείου όπως συμφωνήθηκε. Η πληρωμή είναι δικό σας κλικ στη σελίδα του καταχωρητή· ο επεξεργαστής δεν πατά τίποτα εκεί. Μετά πατήστε «Έλεγχος».",
        choiceLinkIds: ["rg-buy-cloudflare", "rg-buy-papaki", "rg-buy-pointer", "rg-buy-tophost", "rg-buy-godaddy"],
        copyValues: [{ label: "Τομέας", value: "{domain}" }],
        needsDoctor: false,
      },
    },
    { id: "exists", title: "Ο τομέας υπάρχει", kind: "check" },
  ],
};
