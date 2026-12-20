"use client";

import { useEffect } from "react";
import { recoverFromChunkError } from "@/lib/chunk-recovery";

/**
 * Replaces the entire root layout, so it renders its own <html>/<body> and
 * intentionally avoids next-intl, Tailwind utility classes, or any data
 * fetch — this is the fallback for when the locale layout itself throws
 * (e.g. the database is unreachable), so it must not depend on anything
 * that could also be failing.
 *
 * That rules out the wordmark this page used to print above the heading:
 * it is a client component, so reading `identity` here would ship the whole
 * content module to the browser — and it would couple the last-resort error
 * screen to the very data whose failure can put the visitor on it. So this
 * page stays brand-less by design; every other surface names the client.
 *
 * It speaks the language of the address (a path under `/en` is English, anything else Greek) and is light unless the
 * visitor's device prefers dark (UXF2-B6-C, B6-20). The colours sit in one small style block because an inline style
 * cannot hold a media query.
 */

const TEXT = {
  el: { title: "Κάτι πήγε στραβά", message: "Η σελίδα δεν φόρτωσε. Δοκιμάστε να ανανεώσετε σε λίγο.", retry: "Δοκιμή ξανά", home: "Αρχική σελίδα", homeHref: "/" },
  en: { title: "Something went wrong", message: "The page did not load. Please try refreshing in a moment.", retry: "Try again", home: "Home page", homeHref: "/en" },
} as const;

/** «Δοκιμή ξανά» and the way home (UXF3-C14-X, C4-07) look alike: an outlined pill in the page's own colour. */
const ACTION_STYLE = {
  padding: "0.75rem 2rem",
  borderRadius: "9999px",
  border: "1px solid currentColor",
  background: "transparent",
  color: "inherit",
  cursor: "pointer",
  fontSize: "0.875rem",
  textDecoration: "none",
  lineHeight: 1.5,
} as const;

// Light first, then the dark values the page always had. The button takes its colour from the page (`currentColor`).
const COLORS_CSS =
  ":root{color-scheme:light dark}" +
  "body{background:#ffffff;color:#1a1a1a}" +
  "@media (prefers-color-scheme: dark){body{background:#0c0b09;color:#f3ede3}}";

/** English under `/en` (the address is the only thing to go on here), Greek otherwise and while there is no window. */
function languageOfAddress(): "el" | "en" {
  if (typeof window === "undefined") return "el";
  const firstSegment = window.location.pathname.split("/")[1];
  return firstSegment === "en" ? "en" : "el";
}

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("[global error boundary]", error);
    // A code file that failed to load right after a publish: fetch it past the cache and reload once.
    void recoverFromChunkError(error);
  }, [error]);

  const language = languageOfAddress();
  const text = TEXT[language];

  return (
    // `suppressHydrationWarning`: a server-rendered error page is Greek, the browser then knows the address.
    <html lang={language} suppressHydrationWarning>
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          padding: "1.5rem",
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        <style dangerouslySetInnerHTML={{ __html: COLORS_CSS }} />
        <h1 style={{ marginTop: "1rem", fontSize: "2rem", fontWeight: 500 }}>{text.title}</h1>
        <p style={{ marginTop: "1rem", maxWidth: "28rem", opacity: 0.8 }}>{text.message}</p>
        <div style={{ marginTop: "2rem", display: "flex", flexWrap: "wrap", gap: "0.75rem", justifyContent: "center" }}>
          <button type="button" onClick={reset} style={ACTION_STYLE}>
            {text.retry}
          </button>
          <a href={text.homeHref} style={ACTION_STYLE}>
            {text.home}
          </a>
        </div>
      </body>
    </html>
  );
}
