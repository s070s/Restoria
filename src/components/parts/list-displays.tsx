import { Fragment, type ReactNode } from "react";
import { PhotoGalleryLightbox } from "@/components/sections/photo-gallery-lightbox";
import { AccordionItem } from "@/components/shared/accordion-item";
import { AccordionOpenAll } from "@/components/shared/animation-runtime-lazy";
import type { CarouselLabels } from "@/components/shared/carousel";
import { Carousel } from "@/components/shared/carousel-lazy";
import { GalleryOpenButton } from "@/components/shared/gallery-open-button";
import { OPEN_ALL_MIN_ITEMS } from "@/lib/easy-use";
import { listClassName, outerClasses } from "@/lib/parts/part-classes";
import type { BoxPart, ImagePart, ListPart, Part } from "@/lib/parts/schema";
import { joinClasses, LIST_RESET_CLASS } from "@/lib/parts/style-classes";
import { galleryTileName, type PhotoGalleryItem } from "@/lib/photo-gallery";
import { recipeDetailOf, textOf, type RenderContext } from "./context";
import { renderImage } from "./media-parts";
import { PartsTabs } from "./parts-tabs-lazy";

/*
 * The list displays that need more than a grid or a column (plan 42 phase 2, D4 b): «Καρουζέλ», «Ακορντεόν»,
 * «Συλλογή» and «Καρτέλες». Each reuses what today's sections already draw — the shared `Carousel`, the FAQ's
 * `AccordionItem`, the photo gallery's `GalleryOpenButton` + `PhotoGalleryLightbox` — so they look and behave the
 * same, and the presets of phase 3 can draw those sections through them. Only the carousel and the tabs load client
 * code, each in its own chunk, and only on a page that shows one.
 */

/** Draws one part (render-part's `renderPart`, handed in so the two files do not import each other). */
export type DrawPart = (part: Part, context: RenderContext) => ReactNode;

/** The class of a display's wrapper: where the list hides, its room above and below; undefined = no class at all. */
function wrapperClass(list: ListPart): string | undefined {
  return outerClasses(list, "block") || undefined;
}

/** «Καρουζέλ»: one drawn item per slide (1 on a phone, 2 from md, 3 from lg), with arrows, dots and a pause. */
export function renderCarousel(list: ListPart, context: RenderContext, draw: DrawPart): ReactNode {
  const slides = (list.children ?? []).map((child) => draw(child, context)).filter((node) => node !== null);
  if (slides.length === 0) return null;
  const labels: CarouselLabels = {
    ...context.lists.carousel,
    region: textOf(list.props.label) || context.lists.carousel.region,
    dots: slides.map((_, index) => context.lists.goTo(index + 1)),
  };
  return (
    <Carousel key={list.id} perView="reviews" autoplay labels={labels} className={wrapperClass(list)}>
      {slides}
    </Carousel>
  );
}

/** An item of a titled display: its title (the template's first text) and the rest of its box, drawn under it. */
interface TitledItem {
  id: string;
  title: string;
  body: ReactNode;
}

/** The items of an «Ακορντεόν» or «Καρτέλες» list; an item whose title is empty is left out (it could not be named). */
function titledItems(list: ListPart, context: RenderContext, draw: DrawPart): TitledItem[] {
  const items: TitledItem[] = [];
  for (const child of list.children ?? []) {
    if (child.kind !== "box") continue;
    const [first, ...rest] = child.children ?? [];
    const title = first?.kind === "text" ? textOf(first.props.text).trim() : "";
    if (title === "") continue;
    const body: BoxPart = { ...child, children: rest };
    items.push({ id: child.id, title, body: draw(body, context) });
  }
  return items;
}

/** «Ακορντεόν»: each item a native `<details>` that opens under its title (the FAQ's `AccordionItem`). */
export function renderAccordion(list: ListPart, context: RenderContext, draw: DrawPart): ReactNode {
  const items = titledItems(list, context, draw);
  if (items.length === 0) return null;
  const recipe = recipeDetailOf(context, list.id);
  const drawn = items.map((item) => (
    <AccordionItem key={item.id} summary={item.title} {...(recipe?.accordion ? { easy: recipe.accordion } : {})}>
      {item.body}
    </AccordionItem>
  ));
  const words = recipe?.accordion;
  if (words?.openAll && words.closeAll && drawn.length >= OPEN_ALL_MIN_ITEMS) {
    return (
      <AccordionOpenAll key={list.id} openLabel={words.openAll} closeLabel={words.closeAll}>
        {drawn}
      </AccordionOpenAll>
    );
  }
  // A preset's accordion (the FAQ's questions) sits straight in its old section's box, with no box of its own.
  if (recipe?.tag === "fragment") return <Fragment key={list.id}>{drawn}</Fragment>;
  return (
    <div key={list.id} className={wrapperClass(list)}>
      {drawn}
    </div>
  );
}

/** «Καρτέλες»: a row of tabs, one item's panel at a time (`PartsTabs`, WAI-ARIA tabs). */
export function renderTabs(list: ListPart, context: RenderContext, draw: DrawPart): ReactNode {
  const items = titledItems(list, context, draw);
  if (items.length === 0) return null;
  // The ids start with the section's prefix, so two sections with the same part ids never share one.
  const tabs = items.map((item) => ({ id: `${context.scope}-${item.id}`, title: item.title }));
  return (
    <PartsTabs key={list.id} label={textOf(list.props.label) || undefined} tabs={tabs} className={wrapperClass(list)}>
      {items.map((item) => item.body)}
    </PartsTabs>
  );
}

/** One picture of a «Συλλογή»: what the viewer shows and the image part drawn in the grid. */
interface GalleryPicture {
  photo: PhotoGalleryItem;
  image: ImagePart;
}

/** The pictures of a «Συλλογή» the library serves, in order. */
function galleryPictures(list: ListPart, context: RenderContext): GalleryPicture[] {
  const pictures: GalleryPicture[] = [];
  for (const child of list.children ?? []) {
    if (child.kind !== "image" || typeof child.props.src !== "string") continue;
    const path = child.props.src;
    const url = context.data.mediaUrl(path);
    if (!url) continue;
    const size = context.data.mediaDimensions(path);
    const alt = child.props.decorative ? "" : textOf(child.props.alt);
    pictures.push({ image: child, photo: { path, url, width: size?.width ?? null, height: size?.height ?? null, alt, caption: null } });
  }
  return pictures;
}

/**
 * «Συλλογή»: a grid of pictures, each a button that opens the photo gallery's full-screen viewer (Esc closes it,
 * the arrows step, and the focus comes back to the picture last shown). The viewer's code is fetched on the first
 * click only.
 */
export function renderGallery(list: ListPart, context: RenderContext): ReactNode {
  const pictures = galleryPictures(list, context);
  if (pictures.length === 0) return null;
  const total = pictures.length;
  const photos = pictures.map((picture) => picture.photo);
  return (
    <PhotoGalleryLightbox key={list.id} photos={photos} labels={context.lists.viewer}>
      <ul className={joinClasses(LIST_RESET_CLASS, listClassName(list))}>
        {pictures.map(({ photo, image }, index) => {
          const name = galleryTileName(photo, context.lists.photoOf(index + 1, total));
          return (
            <li key={image.id}>
              <GalleryOpenButton index={index} label={context.lists.open(name)} frameClass="">
                {renderImage(image, context)}
              </GalleryOpenButton>
            </li>
          );
        })}
      </ul>
    </PhotoGalleryLightbox>
  );
}
