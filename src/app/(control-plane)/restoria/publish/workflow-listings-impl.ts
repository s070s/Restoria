/**
 * The work of «Καταχωρίσεις του ιατρείου» (RS-AUTO-12-c, definition `lib/workflow-listings.ts`). Only the first step works:
 * it reads the office's name, address, phone and weekly hours from the site's document (`readSite`) into the run's values
 * `officeName`, `officeAddress`, `officePhone` and `officeHours`, which fill the cards' copy values. A detail the document
 * lacks is a dash. It calls no outside service; the three listings are a person's own work and only wait for «Έλεγχος».
 */
import { shownFullAddress } from "@/lib/address";
import { formatRanges } from "@/lib/hours";
import { WEEKDAY_LABELS_EL } from "@/lib/hours-edit";
import type { Content } from "@/lib/schema";
import { ui } from "@/lib/ui-text";
import { readSite } from "../lib/sites";
import { CLINIC_LISTINGS } from "../lib/workflow-listings";
import { siteSlugOf } from "./workflow-site";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

const MISSING = "—";
// Copied into Greek services, so these stay Greek whatever the editor's language is.
const CLOSED_DAY = "Κλειστά";

function orDash(text: string | null | undefined): string {
  const trimmed = text?.trim() ?? "";
  return trimmed === "" ? MISSING : trimmed;
}

function hoursLine(hours: Content["contact"]["hours"]): string {
  if (hours.length === 0) return MISSING;
  return hours
    .map((day) => `${WEEKDAY_LABELS_EL[day.day]} ${day.open ? formatRanges(day.ranges) : CLOSED_DAY}`)
    .join(" · ");
}

/** The office details of the site's document, as the run's values. */
function officeDetails(ctx: WorkflowStepContext): Record<string, string> {
  const { content } = readSite(siteSlugOf(ctx.accountKey));
  return {
    officeName: orDash(content.identity.name.el),
    // The line the site shows: a new site stores only the parts (live run 2026-12-10 showed «—»).
    officeAddress: orDash(shownFullAddress(content.contact.address)),
    officePhone: orDash(content.contact.phone),
    officeHours: hoursLine(content.contact.hours),
  };
}

function summary(details: Record<string, string>): string {
  return ui("{name} · {address} · {phone}", { name: details.officeName, address: details.officeAddress, phone: details.officePhone });
}

export const CLINIC_LISTINGS_IMPL: WorkflowImplementation = {
  definition: CLINIC_LISTINGS,
  handlers: {
    details: {
      async plan(ctx) {
        return { state: "will_create", detail: summary(officeDetails(ctx)) };
      },
      async run(ctx) {
        const details = officeDetails(ctx);
        return { detail: summary(details), outputs: details };
      },
    },
  },
};
