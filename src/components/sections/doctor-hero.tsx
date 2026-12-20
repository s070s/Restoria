import { useLocale, useTranslations } from "next-intl";
import { drawPreset } from "@/components/parts/parts-section";
import { STAR_COUNT } from "@/components/parts/review-parts";
import type { SiteMotion } from "@/lib/animation/components";
import { intlLocale } from "@/lib/format";
import type { HeroVideoFiles } from "@/lib/hero-video";
import { NO_SITE_DATA, withSiteMotion } from "@/lib/parts/parts-data";
import { doctorHeroPreset, type DoctorHeroInput, type HeroPhotoCardData, type HeroPhotoCardInput } from "@/lib/parts/presets/doctor-hero";
import type { Locale } from "@/lib/types";

/**
 * The doctor-vertical hero (plan 17 §3), in four layouts chosen by `layout` (`resolveHeroLayout`, doctor-hero.ts):
 *
 * - "split" (the default): kicker, name, specialty, the portrait, the four-case Book CTA (`resolveDoctorBookingCta`,
 *   doctor-cta.ts) and the trust line, in that DOM (phone) order; from `md` a grid puts the text back in the left
 *   column (kicker, name, specialty, trust line, buttons) beside the portrait.
 * - "centered" (plan 33): the brand hero — `identity.logo`, the name, the specialty and an optional tagline, centred
 *   over an optional full-bleed photo under a `--background` veil. The header carries the booking CTA from `sm` up
 *   (navbar.tsx), so by default the buttons only render below `sm`; `desktopButtons` shows them at every width.
 * - "full-bleed" and "text-only" (plan 34): the text on a full-width photo, or centred with no photo.
 *
 * Every text is a prop and an empty one omits its element — nothing falls back to copy in the messages file
 * (engine-doctor-parity Appendix A), the buttons included: a button whose label is empty is not drawn, and with none
 * drawn the row around them goes too. A synchronous server component with no hooks: its name is the page's `<h1>`
 * when it is the first section (`as`), an `<h2>` — without the header's top space — anywhere else, and only a hero
 * that opens its page asks for its photo at high priority. Drawn from its preset tree (plan 42 phase 3,
 * `doctorHeroPreset`).
 */
export function DoctorHero(props: DoctorHeroInput & SiteMotion) {
  if (props.photoCardData || props.portraitVideoData) return <DoctorHeroWithWords {...props} />;
  const { components, section, ...input } = props;
  return drawPreset(doctorHeroPreset(input), input.as ?? "h1", withSiteMotion(NO_SITE_DATA, { components, section }));
}

/**
 * The hero with its photo card (RS-UI-HERO-CARD) or its cut-out video (RS-UI-HERO-VIDEO): their words are read here, on
 * the server, and handed to the preset.
 */
function DoctorHeroWithWords({ components, section, photoCardData, portraitVideoData, ...input }: DoctorHeroInput & SiteMotion) {
  const tCommon = useTranslations("common");
  const tReviews = useTranslations("home.reviews");
  const tHero = useTranslations("hero");
  const locale = useLocale() as Locale;
  const photoCard =
    photoCardData &&
    photoCardWords(photoCardData, locale, {
      today: tCommon("today"),
      closed: tCommon("closed"),
      reviewCount: (count) => tHero("photoCardGoogle", { count }),
      stars: (value) => tReviews("starsOutOf", { value, max: STAR_COUNT }),
    });
  const portraitVideo = portraitVideoData && videoWords(portraitVideoData, { pauseLabel: tHero("videoPause"), playLabel: tHero("videoPlay") });
  const preset = doctorHeroPreset({ ...input, ...(photoCard ? { photoCard } : {}), ...(portraitVideo ? { portraitVideo } : {}) });
  return drawPreset(preset, input.as ?? "h1", withSiteMotion(NO_SITE_DATA, { components, section }));
}

function videoWords(files: HeroVideoFiles, labels: { pauseLabel: string; playLabel: string }) {
  return { files, ...labels };
}

interface PhotoCardWords {
  today: string;
  closed: string;
  reviewCount: (count: number) => string;
  stars: (score: string) => string;
}

function photoCardWords(data: HeroPhotoCardData, locale: Locale, words: PhotoCardWords): HeroPhotoCardInput {
  if (data.kind === "hours") {
    return { kind: "hours", hours: data.hours, closures: data.closures, todayLabel: words.today, closedLabel: words.closed };
  }
  const averageText = data.average.toLocaleString(intlLocale(locale));
  return { kind: "rating", average: data.average, averageText, countText: words.reviewCount(data.count), starsLabel: words.stars(averageText) };
}
