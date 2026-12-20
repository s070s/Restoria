/*
 * RS-UI-C08: keeps the page behind a modal from scrolling. `overflow: hidden` alone is not enough, since iOS Safari
 * ignores it for touch scrolling: the body is also fixed in place, moved up by the scroll so nothing seems to move.
 * Pure apart from the window it is handed.
 */

type StyleBag = Record<"overflow" | "position" | "top" | "left" | "right" | "paddingRight", string>;

/** The parts of `window` the lock reads and writes. */
export interface ScrollLockHost {
  scrollY: number;
  innerWidth: number;
  scrollTo(options: { top: number; left: number; behavior: "instant" }): void;
  document: { documentElement: { clientWidth: number; style: StyleBag }; body: { style: StyleBag } };
}

const LOCKED_PROPERTIES = ["overflow", "position", "top", "left", "right", "paddingRight"] as const;

const savedStyles = (style: StyleBag) => LOCKED_PROPERTIES.map((property) => [property, style[property]] as const);

function restoreStyles(style: StyleBag, saved: ReturnType<typeof savedStyles>): void {
  for (const [property, value] of saved) style[property] = value;
}

/** Locks the page's scroll and returns the unlock, which puts every style and the scroll place back, once. */
export function lockPageScroll(host: ScrollLockHost = window): () => void {
  const root = host.document.documentElement;
  const body = host.document.body;
  const scrollTop = host.scrollY;
  // The width of the scroll bar that goes away (0 on a phone): its room is kept, so the page does not jump sideways.
  const scrollBarWidth = host.innerWidth - root.clientWidth;
  const rootBefore = savedStyles(root.style);
  const bodyBefore = savedStyles(body.style);

  root.style.overflow = "hidden";
  Object.assign(body.style, { overflow: "hidden", position: "fixed", top: `-${scrollTop}px`, left: "0", right: "0" });
  if (scrollBarWidth > 0) body.style.paddingRight = `${scrollBarWidth}px`;

  let locked = true;
  return () => {
    if (!locked) return;
    locked = false;
    restoreStyles(root.style, rootBefore);
    restoreStyles(body.style, bodyBefore);
    // «instant» wins over the site's smooth scrolling: the page is simply where it was.
    host.scrollTo({ top: scrollTop, left: 0, behavior: "instant" });
  };
}
