import { useTranslations } from "next-intl";

/**
 * The words a link that opens a new tab adds for a screen reader: «(ανοίγει σε νέα καρτέλα)» / «(opens in a new tab)»
 * (`common.opensInNewTab`, UXF-37). Sync, so it works in a server section and in a client component alike.
 */
export function useNewTabNotice(): string {
  const t = useTranslations("common");
  return t("opensInNewTab");
}

/** The notice as visually hidden text at the end of a link whose visible words name it. */
export function NewTabNotice({ notice }: { notice: string }) {
  // One string, so the server HTML has no comment node between the space and the words.
  return <span className="sr-only">{` ${notice}`}</span>;
}

/** The notice in the page's language, for a link drawn where no component of its own reads the messages. */
export function NewTabText() {
  return <NewTabNotice notice={useNewTabNotice()} />;
}

/** A link's `aria-label` with the notice added: a label replaces the link's inner text, so a hidden span would be skipped. */
export function nameWithNewTab(name: string, notice: string): string {
  return `${name} ${notice}`;
}
