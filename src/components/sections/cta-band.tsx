import { useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import type { CtaBandLayout } from "@/lib/cta-band";
import type { PartsData } from "@/lib/parts/parts-data";
import { ctaBandPreset } from "@/lib/parts/presets/cta-band";
import type { RowPhoto } from "@/lib/row-photo";
import type { SectionTone } from "@/lib/tone";

interface CtaBandProps {
  /** `partsData(readers, locale)`: its `actions` are the phone and the booking link the whole site uses. */
  data: PartsData;
  tone: SectionTone;
  title?: string;
  text?: string;
  callLabel?: string;
  bookLabel?: string;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as: "h1" | "h2";
  /** "photo" draws «Φωτογραφία με φράση», when there is a photo to draw. */
  layout?: CtaBandLayout;
  photo?: RowPhoto | null;
}

/**
 * A call-to-action band (plan 34, DESIGN §5.3): a heading, a sentence and up to two buttons — book (the header's
 * button link, else the DoctorAnytime profile) and call (`tel:`). The links come from the site's settings, so a
 * changed phone number reaches every button at once; a site with neither gets the text alone. Nothing to show
 * at all ⇒ nothing; the editor then shows its placeholder card. The heading always renders (an empty title falls
 * back to the neutral «Επικοινωνήστε μαζί μας»), so a band that opens a page still gives it its one `<h1>`.
 * Drawn from its preset tree (plan 42 phase 3, `ctaBandPreset`); this component reads its messages once.
 */
export function CtaBand({ data, tone, title, text, callLabel, bookLabel, as, layout, photo }: CtaBandProps) {
  const t = useTranslations("ctaBand");
  const messages = { title: t("title"), book: t("book"), call: t("call") };
  // No new key without both, so every other band builds the input it always did.
  const photoLook = layout === "photo" && photo ? { layout, photo } : {};
  const preset = ctaBandPreset({ title, text, callLabel, bookLabel, tone, actions: data.actions, messages, ...photoLook });
  return drawPreset(preset, as, data);
}
