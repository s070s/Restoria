import { useTranslations } from "next-intl";
import type { ListLabels } from "./context";

/**
 * The words of the list displays from the site's messages: the carousel's (`carousel`, the same the photo gallery's
 * carousel uses) and the photo viewer's (`galleryViewer`). Read once by `PartsSection`.
 */
export function useListLabels(): ListLabels {
  const tCarousel = useTranslations("carousel");
  const tViewer = useTranslations("galleryViewer");
  return {
    carousel: {
      region: tCarousel("region"),
      previous: tCarousel("previous"),
      next: tCarousel("next"),
      pause: tCarousel("pause"),
      play: tCarousel("play"),
    },
    goTo: (n) => tCarousel("goTo", { n }),
    viewer: { label: tViewer("label"), close: tViewer("close"), previous: tViewer("previous"), next: tViewer("next") },
    open: (subject) => tViewer("open", { label: subject }),
    photoOf: (index, total) => tViewer("photoOf", { i: index, n: total }),
  };
}
