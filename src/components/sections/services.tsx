import { useTranslations } from "next-intl";
import { useId } from "react";
import { drawPreset } from "@/components/parts/parts-section";
import type { SiteMotion } from "@/lib/animation/components";
import { withSiteMotion } from "@/lib/parts/parts-data";
import { servicesPictureData, servicesPreset, type ServiceCard, type ServicePhoto } from "@/lib/parts/presets/services";
import type { SectionSizing } from "@/lib/section-size";
import type { ServicesLayout, ServicesPhoneLayout } from "@/lib/services-layout";

export type { ServiceCard, ServicePhoto } from "@/lib/parts/presets/services";

interface ServicesProps extends SiteMotion {
  services: ServiceCard[];
  /** "icon-cards" (default, today's cards), "photo-cards", "compact-list" or "accordion" (`resolveServicesLayout`). */
  layout?: ServicesLayout;
  /** «Διάταξη κινητού» (`resolveServicesPhoneLayout`): "same" (default, today's cards) or "rows" = one low row per
   * card below 640 px. Only the card layouts read it (`hasPhoneRows`). */
  phoneLayout?: ServicesPhoneLayout;
  kicker?: string;
  title?: string;
  /** Shared pictogram shown when a service has no `icon` of its own. */
  defaultIcon?: string | null;
  /** The shared pictogram is shown with no frame (`defaultIconFrame: "free"`); set only when free. */
  defaultIconFree?: true;
  /** The shared pictogram keeps its framed box without the background (`defaultIconFrame: "plain"`); set only when plain. */
  defaultIconPlain?: true;
  /** Show only the first N services (plan 36 WP4, audit I34); unset or 0 = all of them. */
  limit?: number;
  /** The services page (`getServicesContext().indexHref`): a shortened list links to it, «Όλες οι υπηρεσίες».
   * Null when the site has no such page — the list is then shortened with no link. */
  allServicesHref?: string | null;
  /** "h1" when this is a page's first section (plan 20/26 §11). */
  as?: "h1" | "h2";
  /** The cards' «Μέγεθος» (`sizeProp`); unset = today's cards. A small phone size puts two cards in a row. */
  size?: SectionSizing | null;
  /** «Λίστα με σημάδια» only: the one picture beside the list; set only for that layout. */
  sidePhoto?: ServicePhoto | null;
}

/**
 * Straight render of `practice.services[]` (plan 17 §3). Ported from the
 * (now-frozen) `dr-deigmatias` fork's component of the same name; registered
 * in the section registry as `services` (`src/components/sections/index.tsx`),
 * which maps `readers.getPractice(locale).services` into `ServiceCard`s.
 * A card links to the service's own page (`/services/<slug>`, plan 33) when
 * the registry supplies an `href`. Drawn from its preset tree (plan 42 phase 3,
 * `servicesPreset`); this component reads its messages once.
 */
export function Services({
  services,
  layout = "icon-cards",
  phoneLayout = "same",
  kicker,
  title,
  defaultIcon,
  defaultIconFree,
  defaultIconPlain,
  limit,
  allServicesHref,
  as,
  size,
  sidePhoto,
  components,
  section,
}: ServicesProps) {
  const t = useTranslations("services");
  const tSections = useTranslations("homeSections");
  const tCommon = useTranslations("common");
  // The accordion's rows share one `<details name>`, so opening one closes the others of this section only.
  const accordionName = `services-${useId()}`;
  const messages = {
    kicker: t("kicker"),
    learnMore: tCommon("learnMore"),
    fullPage: t("fullPage"),
    allServices: tSections("allServices"),
    duration: (minutes: number) => t("duration", { minutes }),
    fullPageLabel: (name: string) => t("fullPageLabel", { name }),
  };
  // No key at all when framed, so a site that never chose «Ελεύθερο» builds the input it always did.
  const free = defaultIconFree ? { defaultIconFree } : {};
  const plain = defaultIconPlain ? { defaultIconPlain } : {};
  const side = sidePhoto ? { sidePhoto } : {};
  const preset = servicesPreset({ services, layout, phoneLayout, kicker, title, defaultIcon, ...free, ...plain, ...side, limit, allServicesHref, as, size, accordionName, messages });
  return drawPreset(preset, as ?? "h2", withSiteMotion(servicesPictureData(services, defaultIcon), { components, section }));
}
