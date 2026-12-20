/**
 * A split doctor hero draws its stored background photo, veil and scrim (RS-HERO-SPLIT-BG); before that it stored them and never drew
 * them. A background a split hero merely inherited (the doctor example's stock photo, a quick-start cover photo) must not suddenly
 * appear on a new site, so it is taken out on the FINAL layout, after the seed's variation and the file's own design. A background on
 * a centred or full-bleed hero stays.
 */
import { HERO_BACKGROUND_BLUR_PROP, HERO_BACKGROUND_SOURCE_PROP, resolveHeroLayout } from "@/lib/doctor-hero";
import { isRecord } from "./is-record";

const HERO_TYPE = "doctor-hero";
const COVER_PROPS = ["background", HERO_BACKGROUND_SOURCE_PROP, HERO_BACKGROUND_BLUR_PROP];
const STOCK_PROPS = [...COVER_PROPS, "backgroundVeil", "backgroundPosition", "backgroundFocusX"];

/** The props of every doctor hero on the document's pages. */
function heroPropsOf(document: unknown): Record<string, unknown>[] {
  const pages = isRecord(document) && Array.isArray(document.pages) ? document.pages : [];
  const sections = pages.flatMap((page) => (isRecord(page) && Array.isArray(page.sections) ? page.sections : []));
  return sections.flatMap((section) => (isRecord(section) && section.type === HERO_TYPE && isRecord(section.props) ? [section.props] : []));
}

/** The background photo paths the example documents give their doctor heroes (the stock photo a split hero must not inherit). */
export function exampleHeroBackgrounds(examples: readonly unknown[]): string[] {
  return examples.flatMap(heroPropsOf).flatMap((props) => (typeof props.background === "string" && props.background !== "" ? [props.background] : []));
}

interface InheritedBackgrounds {
  /** A quick-start site: the cover photo (and its blur) is the centred hero's, so a split hero drops it. */
  readonly dropCover: boolean;
  /** The example's stock photo paths: a split hero holding one drops its whole background look. */
  readonly stockPhotos: readonly string[];
}

/** `content` changed in place: each split doctor hero loses the backgrounds it inherited. */
export function dropInheritedSplitBackgrounds<T>(content: T, inherited: InheritedBackgrounds): T {
  for (const props of heroPropsOf(content)) {
    if (resolveHeroLayout(props.layout) !== "split") continue;
    const isStock = typeof props.background === "string" && inherited.stockPhotos.includes(props.background);
    const dropped = isStock ? STOCK_PROPS : inherited.dropCover ? COVER_PROPS : [];
    for (const prop of dropped) delete props[prop];
  }
  return content;
}
