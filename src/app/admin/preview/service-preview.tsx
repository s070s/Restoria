"use client";

import { useTranslations } from "next-intl";
import { ServiceDetail } from "@/components/services/service-detail";
import { AnimationPlays } from "@/components/shared/animation-runtime-lazy";
import { needsAnimationPlays } from "@/lib/animation/resolve";
import { pageFrameClass } from "@/lib/page-rules";
import type { Readers } from "@/lib/readers";
import { serviceDetailProps } from "@/lib/service-detail-props";
import type { Locale } from "@/lib/types";

/** The frame `/services/<slug>` draws its page in (`pageFrameClass("services")`, as the site's route does). */
const SERVICE_FRAME_SLUG = "services";

/**
 * A service's own page in the editor's preview (D2), drawn from the draft with the very props the site's
 * `/services/<slug>` route uses (`serviceDetailProps`). `null` when the draft has no page for `slug` (the service was
 * renamed or removed meanwhile): the caller then shows the active page.
 */
export function ServicePreview({ readers, locale, slug }: { readers: Readers; locale: Locale; slug: string }) {
  const services = useTranslations("services");
  const nav = useTranslations("nav");
  const servicePage = useTranslations("servicePage");
  const easyUse = useTranslations("easyUse");
  const detail = serviceDetailProps(readers, locale, slug, { services, nav, servicePage, easyUse });
  if (!detail) return null;
  return (
    <main className={pageFrameClass(SERVICE_FRAME_SLUG)}>
      <ServiceDetail {...detail} />
      {needsAnimationPlays([], {}, readers.getContent().theme) ? <AnimationPlays /> : null}
    </main>
  );
}
