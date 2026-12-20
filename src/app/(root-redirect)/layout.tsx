/**
 * The root layout of "/" alone (the route group `(root-redirect)` adds nothing to the URL). Next 16.4 stops a
 * build with a page that has no root layout, and this app has no shared `src/app/layout.tsx` on purpose: the
 * public site (`[locale]/layout.tsx`), the editor (`admin/(editor)/layout.tsx`, `admin/preview/layout.tsx`) and
 * the control plane each own their whole document. So this layout is the document of the zero-JS meta refresh
 * described in `./page.tsx`: the refresh in `<head>` and the theme's light `--background` / `--foreground`
 * (`resolveRootColors`, read at build time) on `<body>`, since this page cannot load `globals.css`.
 */
import type { ReactNode } from "react";
import { getContent } from "@/lib/content";
import { resolveRootColors } from "@/lib/theme";
import { rootRedirectLocale, rootRedirectTarget } from "./root-redirect";

export default function RootRedirectLayout({ children }: { children: ReactNode }) {
  const target = rootRedirectTarget();
  const { background, foreground } = resolveRootColors(getContent().theme.tokens);

  return (
    <html lang={rootRedirectLocale}>
      <head>
        <meta httpEquiv="refresh" content={`0; url=${target}`} />
      </head>
      <body
        style={{
          margin: 0,
          minHeight: "100svh",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background,
          color: foreground,
          fontFamily: "system-ui, -apple-system, sans-serif",
        }}
      >
        {children}
      </body>
    </html>
  );
}
