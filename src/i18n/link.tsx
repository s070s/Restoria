"use client";

import type { ComponentProps } from "react";
import { createNavigation } from "next-intl/navigation";
import { useEditorSurface } from "@/components/shared/editor-surface";
import { routing } from "./routing";

const IntlLink = createNavigation(routing).Link;

type LinkProps = ComponentProps<typeof IntlLink>;

/**
 * The `prefetch` value a link gets: inside the editor's preview never a prefetch, unless the caller set one. A page
 * added in the editor exists only in the draft, so the built-in prefetch asked the server for a route that is not
 * there and logged a 404 on every load (audit 38 PAGES-03 / BUILD-05). On the published site the caller's own value
 * (or Next's default) applies, so the public markup and behaviour stay exactly as they were.
 */
export function linkPrefetch(inPreview: boolean, requested: LinkProps["prefetch"]): LinkProps["prefetch"] {
  if (inPreview && requested === undefined) return false;
  return requested;
}

/** The locale-aware `Link` every site component uses (re-exported by `@/i18n/navigation`). */
export function Link(props: LinkProps) {
  const inPreview = useEditorSurface();
  return <IntlLink {...props} prefetch={linkPrefetch(inPreview, props.prefetch)} />;
}
