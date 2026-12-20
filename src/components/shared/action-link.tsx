import type { ComponentProps } from "react";
import { NewTabNotice, nameWithNewTab, useNewTabNotice } from "@/components/shared/new-tab-notice";
import { Link } from "@/i18n/navigation";
import { hasLocalePrefix } from "@/lib/locale-path";

type ActionLinkProps = Omit<ComponentProps<"a">, "href" | "target" | "rel"> & {
  href: string;
  /** An absolute `http(s)` link to another site (`SiteAction.external`). */
  external: boolean;
};

/**
 * A link to another site: a new tab that says so (UXF-37). A link with its own `aria-label` has the label as its name
 * (the inner text is skipped), so the notice goes into the label; otherwise it follows the words as hidden text. A
 * component of its own, so only a link that opens a new tab reads the messages.
 */
function NewTabLink({ href, children, ...rest }: Omit<ActionLinkProps, "external">) {
  const notice = useNewTabNotice();
  const ownLabel = rest["aria-label"];
  if (ownLabel) {
    return (
      <a href={href} target="_blank" rel="noopener noreferrer" {...rest} aria-label={nameWithNewTab(ownLabel, notice)}>
        {children}
      </a>
    );
  }
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" {...rest}>
      {children}
      <NewTabNotice notice={notice} />
    </a>
  );
}

/**
 * A link to wherever a site setting points (the header button, a logo's site, the phone), drawn the one way every
 * section and the mobile bar share: another site opens in a new tab; a `tel:`, `mailto:` or `#anchor` link is a
 * plain `<a>`; a page of this site (`/contact`) goes through next-intl's `Link`, which adds the locale prefix
 * (`/el/contact`). The export has no middleware, so a bare `/contact` would be a 404 on the published site. A path
 * the owner already wrote with its locale (`/el/contact`) is used as it is.
 */
export function ActionLink({ href, external, children, ...rest }: ActionLinkProps) {
  if (external) {
    return (
      <NewTabLink href={href} {...rest}>
        {children}
      </NewTabLink>
    );
  }
  // Not a site path, or one that already names its locale: next-intl's Link would prefix it (again).
  if (!href.startsWith("/") || hasLocalePrefix(href)) {
    return (
      <a href={href} {...rest}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} {...rest}>
      {children}
    </Link>
  );
}
