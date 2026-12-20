"use client";

import { useTranslations } from "next-intl";
import { useEffect, useRef } from "react";
import { ConsentEmbed } from "@/components/shared/consent-embed";
import { useEditorPlaceholder } from "@/components/shared/editor-surface";

interface CalBookingSlotProps {
  /** `integrations.calcom` — both halves must be set, or the section renders
   * nothing (no placeholder, no partial widget). */
  calcom: { username: string | null; eventType: string | null };
  /**
   * Not the page's own first booking slot (a later section, or one inside a pop-up). The server decides it: the first
   * slot keeps the link-target id of the booking links (`CAL_BOOKING_ANCHOR`), a later one is marked
   * `data-cal-booking` instead (the mobile bar covers both, `BAR_HIDING_TARGETS`), so no two elements share an id.
   */
  later?: boolean;
}

type CalQueue = unknown[][];

interface CalNamespaceApi {
  (...args: unknown[]): void;
  q: CalQueue;
}

interface CalApi {
  (...args: unknown[]): void;
  q: CalQueue;
  ns: Record<string, CalNamespaceApi>;
  loaded?: boolean;
}

const CAL_EMBED_SRC = "https://app.cal.com/embed/embed.js";

/**
 * Cal.com's official vanilla loader snippet, typed: installs a queuing
 * `window.Cal` once and appends `embed.js` on first use; every call made
 * before the script loads is replayed by it. Idempotent — a second mount
 * (the live preview re-rendering as you type) reuses the existing global.
 */
function ensureCalLoader(): CalApi {
  const w = window as Window & { Cal?: CalApi };
  if (w.Cal) return w.Cal;
  const push = (target: { q: CalQueue }, args: unknown[]) => {
    target.q.push(args);
  };
  const cal = ((...args: unknown[]) => {
    if (!cal.loaded) {
      const script = document.createElement("script");
      script.src = CAL_EMBED_SRC;
      document.head.appendChild(script);
      cal.loaded = true;
    }
    if (args[0] === "init") {
      const api = ((...nsArgs: unknown[]) => {
        push(api, nsArgs);
      }) as CalNamespaceApi;
      api.q = api.q || [];
      const namespace = args[1];
      if (typeof namespace === "string") {
        cal.ns[namespace] = cal.ns[namespace] || api;
        push(cal.ns[namespace], args);
        push(cal, ["initNamespace", namespace]);
      } else {
        push(cal, args);
      }
      return;
    }
    push(cal, args);
  }) as CalApi;
  cal.q = [];
  cal.ns = {};
  w.Cal = cal;
  return cal;
}

/** The calendar's own box: the card's height, so nothing shifts when the calendar arrives. */
const SLOT_STYLE = { width: "100%", minHeight: "600px" } as const;

/**
 * The calendar itself. It is mounted only by the card's button (`ConsentEmbed` renders its children after the click), so
 * the loader below never runs before the visitor asks: nothing from app.cal.com is requested on page load.
 */
function CalInline({ username, eventType, label }: { username: string; eventType: string; label: string }) {
  const slot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = slot.current;
    if (!el) return;
    const Cal = ensureCalLoader();
    Cal("init", eventType, { origin: "https://cal.com" });
    const ns = Cal.ns[eventType];
    ns("inline", {
      elementOrSelector: el,
      calLink: `${username}/${eventType}`,
      config: { layout: "month_view" },
    });
    ns("ui", { hideEventTypeDetails: false, layout: "month_view" });
    // The clicked button is gone and Cal's iframe arrives later: keep keyboard focus on the calendar's box meanwhile.
    el.focus({ preventScroll: true });
    return () => {
      // Cal injects its iframe into our (childless) div; drop it so a re-run
      // with new props (preview edits) never stacks two widgets.
      el.replaceChildren();
    };
  }, [username, eventType]);

  return <div ref={slot} style={SLOT_STYLE} tabIndex={-1} role="region" aria-label={label} />;
}

/**
 * Cal.com's inline embed (plan 18 §2 task 1), behind a click-to-load card (AUD-15-c-001, Owner 2026-12-02): the card is
 * the same `ConsentEmbed` the YouTube and map frames use, and only its button loads Cal.com's script. Vanilla-JS loader,
 * not the `@calcom/embed-react` package — only the two `integrations.calcom` strings cross into the client bundle, as
 * props. The loader runs from `useEffect` (not a `<script dangerouslySetInnerHTML>`) so it also runs on a client-side
 * mount — the `/admin` live preview — not just when the static HTML parses.
 *
 * Renders nothing when either `username` or `eventType` is unset — no
 * placeholder, no partial widget. Serves every vertical unchanged: only the
 * event-type configured in Cal.com differs (a doctor's appointment), never
 * this component.
 *
 * The slot alone: the section's box around it is drawn by the `cal-booking` preset (plan 42 phase 3), so this
 * island hydrates only the slot's own `<div>` (it keeps the link-target id) or the editor's placeholder.
 *
 * In the editor's preview (it has a placeholder: `useEditorPlaceholder`, plan 34 DESIGN §3.5) it loads nothing and says where the
 * booking will be instead: that frame is same-origin with the editor and runs no third-party code.
 */
export function CalBookingSlot({ calcom, later = false }: CalBookingSlotProps) {
  const { username, eventType } = calcom;
  const placeholder = useEditorPlaceholder("booking");
  const t = useTranslations("consent");

  if (!username || !eventType) return null;
  if (placeholder !== null) {
    return <p className="rounded-lg border border-dashed border-border p-6 text-center text-sm text-muted-foreground">{placeholder}</p>;
  }
  const mark = later ? { "data-cal-booking": "" } : { id: "cal-booking-inline" };
  return (
    <div {...mark} style={SLOT_STYLE}>
      <ConsentEmbed
        label={t("bookingLabel")}
        description={t("bookingDescription")}
        buttonLabel={t("bookingButton")}
        className="min-h-[600px] rounded-lg border border-border"
      >
        <CalInline username={username} eventType={eventType} label={t("bookingLabel")} />
      </ConsentEmbed>
    </div>
  );
}
