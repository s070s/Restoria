import { drawPreset } from "@/components/parts/parts-section";
import { useConsentLabels } from "@/components/shared/consent-frames";
import type { SiteMotion } from "@/lib/animation/components";
import { buildMapEmbedUrl } from "@/lib/content-resolve";
import type { MapHeight } from "@/lib/media-layouts";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { mapEmbedPreset } from "@/lib/parts/presets/map-embed";

interface MapEmbedProps extends SiteMotion {
  /** `presence.googleMaps` — the Business Profile link a `cid` is pulled from. */
  googleMapsUrl: string | null;
  /** `contact.coords` — the no-`cid` fallback. */
  coords: { lat: number; lng: number } | null;
  /** The shown whole address line (`shownFullAddress`: `contact.address.full`, or the parts' line while it is empty) — geocoded query preferred over bare lat/lng. */
  addressQuery: string;
  /** Operator-pasted Maps *Share → Embed a map* `<iframe src>` — the section's
   * own `props.embedUrl`. It wins over the URL derived from the facts above
   * (engine-doctor-parity §3.8): pasting one is the operator saying which map
   * this section shows. Only an allow-listed https embed URL counts
   * (`safeEmbedSrc`, `src/lib/safe-urls.ts`); any other value is ignored, as
   * if it were empty, and the derived map shows instead. */
  embedUrl?: string;
  /** false = no click-to-load card: the map loads by itself, ON DEMAND (a `LazyIframe`: after the window's `load`
   * event, once the map area is within about 300 px of the viewport; a visitor who never scrolls to it sends nothing
   * to Google). The default is false since plan 41 (Owner decision 2026-10-07: maps load without asking); true keeps
   * the GDPR/ePrivacy facade. With false, Google receives the visitor's IP
   * address when the map loads. Set per section in content.json (`props.requireConsent`); a site that opts out must
   * say so in its privacy and cookie pages (plan 33). */
  requireConsent?: boolean;
  /** "md" (default, `h-96`), "sm" (`h-64`) or "lg" (`h-[32rem]`): one class for the card, the iframe and the
   * on-demand box (plan 34, DESIGN §5.2). */
  height?: MapHeight;
  /** RS-UI-C01 «Εύκολη χρήση» (`site.easyUse`): the click-to-load card shows the address, a link and a wide button. */
  easy?: boolean;
}

/**
 * The Google Maps embed (plan 17 §3; CID-preferring per the 2026-07-29
 * delta — see `buildMapEmbedUrl`, content-resolve.ts). A section's own
 * `embedUrl` wins; without one the map is derived from the facts —
 * `presence.googleMaps`' `cid`, else a `contact.coords`/address-query embed.
 * Ported from the (now-frozen) `dr-deigmatias` fork's component of the same
 * name; registered in the section registry as `map-embed`
 * (`src/components/sections/index.tsx`), which passes the three facts from
 * `readers.getPresence()` / `readers.getContact()`.
 *
 * With `requireConsent: true` (a literal boolean, set per section in content.json; see the registry entry) the map
 * sits behind `ConsentEmbed`'s click-to-load card and the static HTML holds no iframe. By default (plan 41) it
 * renders a `LazyIframe` instead: a neutral `h-96` box (no preview picture, named for assistive technology) and a
 * `<noscript>` iframe in the static HTML, the real iframe mounted by the browser only after the window's `load` event
 * and once the box is within about 300 px of the viewport; Google receives the visitor's IP address when it is. The
 * iframe's attributes are the same in both modes (`title`, `loading="lazy"`, Google's own `referrerPolicy`; no
 * `sandbox`: a wrong token set can break the keyless embed) and the `h-96 w-full` box inside the same bordered box
 * reserves the space either way, so nothing shifts between the card, the empty box and the map.
 *
 * Drawn from its preset tree (plan 42 phase 3, `mapEmbedPreset`): one map part, the same one «Σύνθεση» draws.
 */
export function MapEmbed({ googleMapsUrl, coords, addressQuery, embedUrl, requireConsent = false, height = "md", easy, components, section }: MapEmbedProps) {
  // The site's own map from its facts: the address a map part draws when it has no embed address (`partsData`).
  const data = withSiteMotion({ ...NO_SITE_DATA, siteMapUrl: buildMapEmbedUrl(googleMapsUrl, coords, addressQuery) }, { components, section });
  const preset = mapEmbedPreset({ embedUrl, siteMapUrl: data.siteMapUrl, requireConsent, height, address: addressQuery, easy });
  const consent = useConsentLabels();
  // The section has no heading of its own.
  return drawPreset(preset, "h2", data, consent);
}
