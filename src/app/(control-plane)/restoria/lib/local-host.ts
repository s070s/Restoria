/**
 * The editor host of a local site (plan 34, DESIGN §3.1): what the control-plane page hands `AdminApp` so it
 * loads and saves through `/restoria/sites/<slug>/…` (`hostUrls` derives every URL from `base`).
 */
import type { EditorHost } from "@/app/admin/host";
import { validateSiteSlug } from "./sites";

export function localHost(slug: string, meta: { displayName: string; readOnly: boolean }): EditorHost {
  validateSiteSlug(slug);
  return { mode: "local", base: `/restoria/sites/${slug}`, readOnly: meta.readOnly, siteName: meta.displayName };
}
