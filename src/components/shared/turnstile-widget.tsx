"use client";

import { useEffect, useId, useRef } from "react";
import { useEditorPlaceholder } from "@/components/shared/editor-surface";
import { ensureTurnstile, loadOnFirstInteraction, turnstileRenderOptions, type TurnstileRenderOptions } from "@/lib/turnstile-token";
import { pageTurnstileTheme } from "@/lib/turnstile-theme";

const SCRIPT_SRC = "https://challenges.cloudflare.com/turnstile/v0/api.js";

declare global {
  interface Window {
    turnstile?: {
      render(
        container: string | HTMLElement,
        options: TurnstileRenderOptions,
      ): string;
      remove(widgetId: string): void;
    };
  }
}

interface TurnstileWidgetProps {
  siteKey: string | null;
  onToken: (token: string) => void;
  /** The token ran out (after about 5 minutes) before it was used: the form forgets it and draws a fresh widget. */
  onExpire: () => void;
}

/**
 * Cloudflare Turnstile challenge widget (plan 23 §2/§3.2) — gated on
 * `integrations.turnstile.siteKey` exactly like `AnalyticsBeacon` gates on
 * `beaconToken`: an un-provisioned site renders nothing, and the form
 * around it still submits — the Worker's `withTurnstileGuard` just 403s on
 * the empty token until a real site key + `TURNSTILE_SECRET_KEY` are
 * provisioned (h23-09), matching every other per-site integration here.
 *
 * In the editor's preview (it has a placeholder: `useEditorPlaceholder`, plan 34 DESIGN §3.5) it loads no script and shows a
 * one-line placeholder instead: that frame is same-origin with the editor and runs no third-party code.
 */
export function TurnstileWidget({ siteKey, onToken, onExpire }: TurnstileWidgetProps) {
  const placeholder = useEditorPlaceholder("turnstile");
  const editorSurface = placeholder !== null;
  const containerId = useId().replace(/:/g, "");
  const widgetIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!siteKey || editorSurface) return;
    let cancelled = false;

    function renderWidget() {
      if (cancelled || !window.turnstile) return;
      const theme = pageTurnstileTheme(document.getElementById(containerId));
      widgetIdRef.current = window.turnstile.render(`#${containerId}`, turnstileRenderOptions({ siteKey: siteKey!, theme, onToken, onExpire }));
    }

    function loadScriptThenRender() {
      ensureTurnstile({
        hasApi: () => Boolean(window.turnstile),
        findScript: () => document.querySelector<HTMLScriptElement>(`script[src="${SCRIPT_SRC}"]`),
        addScript: () => {
          const script = document.createElement("script");
          script.src = SCRIPT_SRC;
          script.async = true;
          script.defer = true;
          document.head.appendChild(script);
          return script;
        },
        render: renderWidget,
      });
    }

    // The script is already there (a fresh widget after a send, or a second form): render at once. Otherwise the
    // download waits for the visitor's first focus or typing in the form (the widget's parent), not the page load.
    let stopWaiting: (() => void) | null = null;
    if (window.turnstile) {
      renderWidget();
    } else {
      const form = document.getElementById(containerId)?.parentElement;
      if (form) stopWaiting = loadOnFirstInteraction(form, loadScriptThenRender);
    }

    return () => {
      cancelled = true;
      stopWaiting?.();
      if (widgetIdRef.current && window.turnstile) {
        window.turnstile.remove(widgetIdRef.current);
      }
    };
  }, [siteKey, containerId, onToken, onExpire, editorSurface]);

  if (!siteKey) return null;
  if (editorSurface) return <p className="text-xs text-muted-foreground">{placeholder}</p>;
  return <div id={containerId} />;
}
