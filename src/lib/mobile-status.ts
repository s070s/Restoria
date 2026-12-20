import { isPlaceholderMobile, messengerLinks, parseMobile, type MessengerKey } from "@/lib/messengers";
import { ui } from "@/lib/ui-text";

/**
 * What the editor's contact form tells the Owner about the mobile number typed (`contact.mobile`,
 * src/app/admin/content-forms.tsx). PURE, so the wording and the rules are unit-tested: every judgement
 * comes from `src/lib/messengers.ts`, the same module the schema and the footer use, so the line can
 * never disagree with what Save accepts or with which buttons the site draws.
 */
interface MobileStatus {
  /** "ok" = a usable number, "warn" = usable but a reserved demo placeholder, "error" = Save would fail. */
  tone: "ok" | "warn" | "error";
  text: string;
}

/**
 * `raw` is `contact.mobile` as the form holds it: `null` when the field is empty (the form writes `null`
 * for empty), any other string is judged by `parseMobile` exactly like the schema, so a whitespace-only
 * value is an error here because Save would reject it. `apps` is `contact.mobileApps`. `null` = nothing to
 * say (an empty field is the normal «no buttons» state).
 */
export function mobileStatus(raw: string | null, apps: Partial<Record<MessengerKey, boolean>>): MobileStatus | null {
  if (raw === null) return null;
  if (parseMobile(raw) === null) {
    return {
      tone: "error",
      text: ui("Δεν αναγνωρίζεται ως κινητό: δεν θα εμφανιστούν κουμπιά και η αποθήκευση θα αποτύχει. Γράψτε π.χ. 69XXXXXXXX ή +30 69X XXX XXXX."),
    };
  }
  if (isPlaceholderMobile(raw)) {
    return {
      tone: "warn",
      text: ui("Δοκιμαστικός αριθμός: αντικαταστήστε τον με τον πραγματικό πριν τη δημοσίευση."),
    };
  }
  // The buttons the footer will draw: the very function it uses, so the two cannot drift.
  const shown = messengerLinks(raw, apps).map((link) => link.label);
  return {
    tone: "ok",
    text:
      shown.length > 0
        ? ui("Θα εμφανιστούν κουμπιά: {buttons}.", { buttons: shown.join(", ") })
        : ui("Και οι δύο εφαρμογές είναι απενεργοποιημένες: δεν θα εμφανιστούν κουμπιά."),
  };
}
