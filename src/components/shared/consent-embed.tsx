"use client";

import { useEffect, useRef, useState } from "react";
import { smallPillButton } from "@/components/ui/button-classes";
import { cx } from "@/lib/class-names";

/** What `focusEmbeddedFrame` needs of the wrapper: a way to find the frame inside it. */
interface FrameContainer {
  querySelector(selector: "iframe"): { focus(): void } | null;
}

/** Moves keyboard focus to the frame that just replaced the «load» button; nothing happens without one. */
export function focusEmbeddedFrame(container: FrameContainer | null): void {
  container?.querySelector("iframe")?.focus();
}

/**
 * Click-to-load facade for third-party embeds (Google Maps, YouTube). The
 * iframe is not rendered — and no request reaches the third party — until the
 * visitor explicitly opts in, satisfying GDPR/ePrivacy for pre-consent data
 * transfer. Also a performance win: the heavy embed never loads on first
 * paint.
 *
 * `className` should carry the same sizing as the wrapped iframe (e.g. "h-64",
 * "aspect-video") so the placeholder occupies the same space. It is joined to the card's own classes without
 * `tailwind-merge` (which would ship in every page): it must not repeat one of them (display, padding, gap,
 * background, text alignment); `class-names.test.ts` checks the sizes the sections hand over.
 */
export function ConsentEmbed({
  label,
  description,
  buttonLabel,
  className,
  before,
  children,
}: {
  label: string;
  description: string;
  buttonLabel: string;
  className?: string;
  /** What the card shows above its button (RS-UI-C01 «Εύκολη χρήση»: the address and a link to the map's own page); the
   * button is then as wide as the card and 48 px high. */
  before?: React.ReactNode;
  children: React.ReactNode;
}) {
  const [loaded, setLoaded] = useState(false);
  const loadedRef = useRef<HTMLDivElement>(null);

  const pill = smallPillButton("outline");

  // The button the visitor pressed is gone; without this, keyboard and screen-reader users land at the top of
  // the page (audit E-12). `loaded` only ever turns true from that button press.
  useEffect(() => {
    if (loaded) focusEmbeddedFrame(loadedRef.current);
  }, [loaded]);

  // `contents`: the wrapper draws no box, so the frame lays out exactly as a direct child would.
  if (loaded) {
    return (
      <div ref={loadedRef} className="contents">
        {children}
      </div>
    );
  }

  return (
    <div
      className={cx(
        "flex w-full flex-col items-center justify-center gap-3 bg-muted/30 px-6 text-center",
        className,
      )}
    >
      <p className="text-xs font-medium tracking-[0.25em] text-gold case-labels">
        {label}
      </p>
      <p className="max-w-sm text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {before}
      <button
        {...pill}
        {...(before ? { className: pill.className + " min-h-12 w-full" } : null)}
        type="button"
        onClick={() => setLoaded(true)}
      >
        {buttonLabel}
      </button>
    </div>
  );
}
