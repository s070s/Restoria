import { useTranslations } from "next-intl";
import { CookieSettingsLink } from "@/components/shared/cookie-settings-link";

/**
 * The control that withdraws the analytics decision, drawn by `SiteShell` only while analytics is live (the same
 * gate as the banner and the beacon), so a site without analytics carries nothing of it. A server component: the
 * label is read here from the `cookieSettings` messages, which are not in `CLIENT_NAMESPACES`, and handed to the
 * client link as a prop.
 */
export function CookieSettings() {
  const t = useTranslations("cookieSettings");
  return <CookieSettingsLink label={t("link")} />;
}
