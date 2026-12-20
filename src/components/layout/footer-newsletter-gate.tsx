"use client";

import type { ReactNode } from "react";
import { usePathname } from "@/i18n/navigation";
import { showsFooterNewsletter, type NewsletterPages } from "@/lib/footer-newsletter-pages";

interface FooterNewsletterGateProps {
  pages: NewsletterPages;
  /** The locale-stripped path being shown; omitted on the built site, where the router's own path is read (like `Navbar`). */
  currentPath?: string;
  /** The footer's columns with the newsletter column and the grid that counts it, drawn on the server. */
  withColumn: ReactNode;
  /** The same columns without the newsletter column, in the grid of a footer that has none (no empty last column). */
  withoutColumn: ReactNode;
}

/**
 * Keeps the footer's newsletter column on the pages `site.footer.newsletter.pages` names (UXF-39). The footer sits in
 * the locale layout, which has no pathname of its own, so the page is read here from the router (it is known while a
 * page is prerendered too). The grid is chosen with the column (a page without it gets the grid of three columns, not
 * an empty fourth); on a page that does not show it the form is not mounted, so its Turnstile script is never loaded.
 */
export function FooterNewsletterGate({ pages, currentPath, withColumn, withoutColumn }: FooterNewsletterGateProps) {
  const routerPath = usePathname();
  return <>{showsFooterNewsletter(pages, currentPath ?? routerPath) ? withColumn : withoutColumn}</>;
}
