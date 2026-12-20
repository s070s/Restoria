import { isValidElement, type ComponentProps, type ReactNode, type RefObject } from "react";
import { carouselSlideClass, type CarouselPerView } from "@/lib/carousel";
import { cn } from "@/lib/utils";

/** A slide's React key: the child's own key when it has one (a reordered gallery keeps its slides), else its place. */
export const slideKey = (child: ReactNode, index: number) => (isValidElement(child) && child.key != null ? `k:${child.key}` : `i:${index}`);

/** The carousel's slides: one group per child, the current one marked when the pages are one slide each. */
export function CarouselSlides({
  slides,
  page,
  perView,
  focus,
  roleDescription,
}: {
  slides: readonly ReactNode[];
  page: number;
  perView: CarouselPerView;
  focus: boolean;
  roleDescription: string;
}) {
  const total = slides.length;
  return slides.map((child, index) => (
    <div
      key={slideKey(child, index)}
      role="group"
      aria-roledescription={roleDescription}
      aria-label={`${index + 1} / ${total}`}
      aria-current={focus && total > 1 && index === page ? "true" : undefined}
      className={carouselSlideClass(perView, index === page, total)}
    >
      {child}
    </div>
  ));
}

/** One pagination dot per page; the current one is filled. */
export function CarouselDots({
  pages,
  page,
  dotLabels,
  dotClass,
  onSelect,
}: {
  pages: number;
  page: number;
  dotLabels: readonly string[];
  dotClass: string;
  onSelect: (index: number) => unknown;
}) {
  return Array.from({ length: pages }, (_, index) => (
    <button
      key={index}
      type="button"
      aria-label={dotLabels[index] ?? String(index + 1)}
      aria-current={index === page ? "true" : undefined}
      onClick={() => onSelect(index)}
      className={dotClass}
    >
      <span
        aria-hidden="true"
        className={cn(
          "block size-2.5 rounded-full border-2 transition-colors",
          index === page ? "border-gold bg-gold" : "border-muted-foreground bg-transparent group-hover/dot:border-gold",
        )}
      />
    </button>
  ));
}

/** The focus mode's thumbnail row: one pressable thumbnail per page, scrolling on its own. */
export function CarouselThumbRow({
  thumbs,
  pages,
  page,
  dotLabels,
  rowRef,
  thumbClass,
  onSelect,
}: {
  thumbs: readonly ReactNode[] | undefined;
  pages: number;
  page: number;
  dotLabels: readonly string[];
  rowRef: RefObject<HTMLDivElement | null>;
  thumbClass: (active: boolean) => string;
  onSelect: (index: number) => unknown;
}) {
  return (
    <div ref={rowRef} className="relative flex max-w-full min-w-0 gap-2 overflow-x-auto p-1 [scrollbar-width:thin]">
      {thumbs?.slice(0, pages).map((thumb, index) => (
        <button
          key={slideKey(thumb, index)}
          type="button"
          aria-label={dotLabels[index] ?? String(index + 1)}
          aria-pressed={index === page}
          onClick={() => onSelect(index)}
          className={thumbClass(index === page)}
        >
          {thumb}
        </button>
      ))}
    </div>
  );
}

/** The slideshow's thumbnail grid: one thumbnail button per slide, in the server HTML. */
export function CarouselThumbGrid({
  thumbs,
  total,
  page,
  dotLabels,
  gridRef,
  gridClass,
  thumbClass,
  onSelect,
}: {
  thumbs: readonly ReactNode[] | undefined;
  total: number;
  page: number;
  dotLabels: readonly string[];
  gridRef: RefObject<HTMLDivElement | null>;
  gridClass: string;
  thumbClass: (active: boolean) => string;
  onSelect: (index: number) => unknown;
}) {
  return (
    <div ref={gridRef} className={gridClass}>
      {thumbs?.slice(0, total).map((thumb, index) => (
        <button
          key={slideKey(thumb, index)}
          type="button"
          aria-label={dotLabels[index] ?? String(index + 1)}
          aria-current={index === page ? "true" : undefined}
          onClick={() => onSelect(index)}
          className={thumbClass(index === page)}
        >
          {thumb}
        </button>
      ))}
    </div>
  );
}

/** The focus mode's controls: the arrow row with the «3 / 12» counter, then the thumbnails or dots below it. */
export function CarouselFocusControls({
  rowClass,
  previousButton,
  nextButton,
  trailing,
  counter,
  counterLiveMode,
  lower,
}: {
  rowClass: string;
  previousButton: ReactNode;
  nextButton: ReactNode;
  trailing: ReactNode;
  counter: string;
  counterLiveMode: ComponentProps<"span">["aria-live"];
  lower: ReactNode;
}) {
  return (
    <>
      <div className={rowClass}>
        {previousButton}
        <span aria-live={counterLiveMode} className="min-w-16 text-center text-sm text-muted-foreground tabular-nums">
          {counter}
        </span>
        {nextButton}
        {trailing}
      </div>
      {lower}
    </>
  );
}
