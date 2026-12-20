import { useTranslations } from "next-intl";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { useEditorPlaceholder } from "@/components/shared/editor-surface";

/*
 * The FROZEN old markup of the `cal-booking` section (test oracle, plan 42 phase 3, DESIGN-PHASES-2-5 §3.3): the site
 * now draws the section's box from its preset around the Cal.com island (`CalBookingSlot`), and
 * `parts-equivalence-wave-c.test.ts` keeps comparing it with this copy of what `CalBooking` drew before (its server
 * markup: the loader runs in an effect, which a server render never runs). Its class strings are literal on purpose
 * (not the recipes), so a changed recipe shows up as a difference. Test code only; never change it (one exception: AUD-15-c-001
 * put the click-to-load card inside the slot, so the oracle draws that card too).
 */

export function CalBookingOracle({ calcom }: { calcom: { username: string | null; eventType: string | null } }) {
  const { username, eventType } = calcom;
  const placeholder = useEditorPlaceholder("booking");
  const t = useTranslations("consent");
  if (!username || !eventType) return null;
  if (placeholder !== null) {
    return (
      <section className="mx-auto max-w-3xl px-4 section-y md:px-6">
        <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{placeholder}</p>
      </section>
    );
  }

  return (
    <section className="mx-auto max-w-3xl px-4 section-y md:px-6">
      <div id="cal-booking-inline" style={{ width: "100%", minHeight: "600px" }}>
        <ConsentEmbed label={t("bookingLabel")} description={t("bookingDescription")} buttonLabel={t("bookingButton")} className="min-h-[600px] rounded-lg border border-border">
          {null}
        </ConsentEmbed>
      </div>
    </section>
  );
}
