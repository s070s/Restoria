"use client";

import { type RefObject, useEffect, useRef, useState } from "react";
import { mapIframe } from "@/components/shared/map-frame";
import { NewTabNotice } from "@/components/shared/new-tab-notice";

interface LazyIframeProps {
  src: string;
  title: string;
  heightClass?: string;
  /** The address the placeholder prints; empty or missing prints none. */
  address?: string;
  /** Where «Άνοιγμα στους Χάρτες Google» goes; without it (or without `openLabel`) there is no link. */
  openHref?: string | null;
  openLabel?: string;
  /** «(ανοίγει σε νέα καρτέλα)», read aloud after the link's words. */
  newTabLabel?: string;
}

/**
 * A third-party iframe (the keyless Google Maps embed) that is mounted ON DEMAND
 * instead of sitting in the static HTML, where it used to load with the page and
 * slow it down (todo p33-20).
 *
 * The server renders only a neutral box of the final size (`h-96 w-full`, no preview
 * picture, named for assistive technology) plus a `<noscript>` holding the real
 * iframe, so a visitor without JavaScript still gets the map. In the browser the
 * iframe is mounted once BOTH hold: the window has fired `load` (the page's own
 * work is done first) and the box is within about 300 px of the viewport (an
 * IntersectionObserver with a 300 px rootMargin; without the observer the iframe
 * mounts right after `load`). The box keeps its size, so nothing shifts when the
 * map arrives, and it stays mounted afterwards.
 *
 * The box shows the address (`address`, when the site has one) behind the frame, which covers it only once Google paints (a slow or refused frame leaves it), and, under the box, a link
 * «Άνοιγμα στους Χάρτες Google» (`openHref`, `openLabel`) that is always there: it is the way on when Google answers
 * slowly or a blocker refuses the frame (UXF-37). The map still loads by itself (Owner decision 2026-10-07).
 *
 * `heightClass` (default `h-96`; the map section's `height` keyword, plan 34) sizes both the box and the iframe.
 * The iframe itself is `mapIframe` (map-frame.tsx), the one source of the map iframe's attributes.
 */
export function LazyIframe(props: LazyIframeProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    let loaded = document.readyState === "complete";
    let near = false;
    let done = false;
    let observer: IntersectionObserver | null = null;
    let timer = 0;

    const teardown = () => {
      window.removeEventListener("load", onLoad);
      observer?.disconnect();
      window.clearTimeout(timer);
    };
    const mountWhenReady = () => {
      if (done || !loaded || !near) return;
      done = true;
      teardown();
      setMounted(true);
    };
    function onLoad() {
      loaded = true;
      mountWhenReady();
    }

    if (!loaded) window.addEventListener("load", onLoad);
    if (typeof IntersectionObserver === "undefined") {
      near = true; // no observer: the load event alone decides
      timer = window.setTimeout(mountWhenReady, 0);
    } else {
      observer = new IntersectionObserver(
        (entries) => {
          if (entries.some((entry) => entry.isIntersecting)) {
            near = true;
            mountWhenReady();
          }
        },
        { rootMargin: "300px 0px" },
      );
      observer.observe(box);
    }
    return teardown;
  }, []);

  return <MapBox {...props} mounted={mounted} boxRef={boxRef} />;
}

/** The box, its address, the frame and the link row for one state (`mounted`: the browser has put the iframe in). Split out so a test can draw both states. */
export function MapBox({
  src,
  title,
  heightClass = "h-96",
  address,
  openHref,
  openLabel,
  newTabLabel,
  mounted,
  boxRef,
}: LazyIframeProps & { mounted: boolean; boxRef?: RefObject<HTMLDivElement | null> }) {
  const frame = mapIframe({ src, title, heightClass });
  // The address stays behind the frame for good (it is never removed): the transparent frame covers it only once Google paints, so a slow or refused frame still leaves the address and the link.
  const placeholder = address ? <p className="absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-muted-foreground">{address}</p> : null;

  const box = (
    <div
      ref={boxRef}
      className={`relative ${heightClass} w-full bg-muted/30`}
      // Named while it is only a box; once the iframe is in, its own `title` is the name.
      {...(mounted ? {} : { role: "group", "aria-label": title })}
    >
      {placeholder}
      <div className="relative z-10 h-full">{mounted ? frame : <noscript>{frame}</noscript>}</div>
    </div>
  );
  if (!openHref || !openLabel) return box;
  return (
    <>
      {box}
      <p className="border-t border-border bg-background px-4 text-center">
        <a href={openHref} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-sm font-medium text-gold transition-colors hover:text-gold-soft">
          {openLabel}
          {newTabLabel ? <NewTabNotice notice={newTabLabel} /> : null}
        </a>
      </p>
    </>
  );
}
