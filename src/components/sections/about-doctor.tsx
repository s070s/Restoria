import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { aboutDoctorPreset } from "@/lib/parts/presets/about-doctor";
import type { AboutDoctorLayout } from "@/lib/people-layouts";
import type { SectionTone } from "@/lib/tone";

interface AboutDoctorProps extends SiteMotion {
  /** "photo-left" (default, today's markup), "photo-right", "stacked", "text-only" or "story" (`resolveAboutLayout`). */
  layout?: AboutDoctorLayout;
  /** "surface" (default, today's tinted band) or "plain" (`resolveTone`). */
  tone?: SectionTone;
  kicker?: string;
  title?: string;
  body?: string;
  /** The optional button under the bio: drawn only with both (`linkHref` already checked by `safeHref`). */
  linkLabel?: string;
  linkHref?: string;
  /** `content/media/...` path of the portrait — variants only. */
  portraitSrc?: string | null;
  /** `readers.mediaUrl(portraitSrc)`, resolved by the caller. */
  portraitUrl?: string | null;
  portraitWidth?: number | null;
  portraitHeight?: number | null;
  /** The portrait's alt text; empty (the default) marks it decorative. */
  portraitAlt?: string;
  /** "story" only: the line under the framed photo. */
  portraitCaption?: string;
  /** The portrait is shown whole, with no frame (`portraitFrame: "free"`); set only when free. */
  portraitFree?: true;
  /** The portrait keeps its framed box without the background fill (`portraitFrame: "plain"`); set only when plain. */
  portraitPlain?: true;
  /** "h1" when this is a page's first section (plan 20/26 §11) — which the About page's is. */
  as?: "h1" | "h2";
}

/**
 * The doctor's About block: the portrait beside a kicker, a title and the
 * bio. Ported from the (now-frozen) `dr-deigmatias` fork's story teaser as
 * its About page used it (`hideCta`, so no "learn more" link back to itself),
 * keeping the portrait's `object-top` crop (fork `5679f66`: the face sits in
 * the upper third and a centred crop cut it off). Registered in the section
 * registry as `about-doctor` (`src/components/sections/index.tsx`), which
 * resolves the portrait through `readers.mediaUrl`/`mediaDimensions`.
 *
 * Every text is a prop and an empty one omits its element — nothing falls
 * back to copy in the messages file. When the block opens its page (`as="h1"`,
 * the About page) the portrait is the page's one high-priority image (plan 40
 * A18). Drawn from its preset tree (plan 42 phase 3, `aboutDoctorPreset`).
 */
export function AboutDoctor({
  layout = "photo-left",
  tone = "surface",
  kicker,
  title,
  body,
  linkLabel,
  linkHref,
  portraitSrc = null,
  portraitUrl = null,
  portraitWidth = null,
  portraitHeight = null,
  portraitAlt = "",
  portraitCaption,
  portraitFree,
  portraitPlain,
  as = "h2",
  components,
  section,
}: AboutDoctorProps) {
  // No key at all when framed, so a site that never chose «Ελεύθερη» builds the input it always did.
  const portrait = { portraitSrc, portraitUrl, portraitWidth, portraitHeight, portraitAlt, ...(portraitFree ? { portraitFree } : {}), ...(portraitPlain ? { portraitPlain } : {}) };
  const caption = portraitCaption ? { portraitCaption } : {};
  return drawPreset(aboutDoctorPreset({ layout, tone, kicker, title, body, linkLabel, linkHref, ...portrait, ...caption, opensPage: as === "h1" }), as, withSiteMotion(NO_SITE_DATA, { components, section }));
}
