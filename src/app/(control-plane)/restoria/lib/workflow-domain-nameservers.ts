/**
 * «Nameservers του τομέα» (RS-AUTO-08-c): the two nameservers Cloudflare gave the domain's zone are shown with copy buttons,
 * the Owner (or the Doctor) sets them at the registrar where the domain was bought, and the editor waits a short while for
 * the zone to turn active. Nothing is changed at a registrar by the editor: the registrars have no API for it here.
 * Texts are plain Greek; the views say them with `ui()`. Pure: the work is `publish/workflow-domain-nameservers-impl.ts`.
 */
import type { WorkflowDefinition } from "./workflow-model";

export const DOMAIN_NAMESERVERS_ID = "domain-nameservers";

export const DOMAIN_NAMESERVERS: WorkflowDefinition = {
  id: DOMAIN_NAMESERVERS_ID,
  title: "Nameservers του τομέα",
  description: "Δείχνει τους nameservers που έδωσε το Cloudflare στον τομέα, για να τους βάλετε στον καταχωρητή, και περιμένει να ενεργοποιηθεί ο τομέας.",
  scope: "site",
  steps: [
    { id: "ns", title: "Οι nameservers του Cloudflare", kind: "api" },
    {
      id: "change",
      title: "Αλλαγή στον καταχωρητή",
      kind: "human",
      human: {
        instructions:
          "Ανοίξτε τη σελίδα του καταχωρητή όπου αγοράστηκε ο τομέας (αν δεν είναι στη λίστα, ψάξτε στη βοήθειά του για την αλλαγή nameservers), μπείτε με τον λογαριασμό σας και αντικαταστήστε τους nameservers με τους δύο που αντιγράφετε από εδώ. Η αλλαγή γίνεται μόνο με δικό σας κλικ και τα στοιχεία σας πληκτρολογούνται μόνο στη σελίδα του καταχωρητή. Μετά πατήστε «Έλεγχος».",
        choiceLinkIds: ["rg-ns-cloudflare", "rg-ns-papaki", "rg-ns-pointer", "rg-ns-tophost", "rg-ns-godaddy"],
        copyValues: [
          { label: "Nameserver 1", value: "{ns1}" },
          { label: "Nameserver 2", value: "{ns2}" },
        ],
      },
    },
    { id: "wait", title: "Αναμονή μέχρι να ενεργοποιηθεί", kind: "check" },
  ],
};
