import type { CSSProperties } from "react";
import { NewTabNotice } from "@/components/shared/new-tab-notice";
import { MESSENGER_ICONS } from "@/components/shared/social-icons";
import { BRAND_COLORS } from "@/lib/brand-colors";
import { appNoticeFor, type MessengerLink } from "@/lib/messengers";

/**
 * The icon takes the messenger's brand colour (`BRAND_COLORS`) through its own `--brand-color`, so one class serves
 * both apps. Only the glyph is coloured: the button's border, text and hover stay as they are. ONE value for both
 * colour schemes: a site may keep the same light colours under a dark OS setting (dr-deigmatias does), so a brighter
 * "dark" shade picked by `prefers-color-scheme` alone would sit on a white page. Each value is 3:1 or more on every
 * kit's light and dark background and surface (src/lib/messenger-colors.test.ts).
 */
export const MESSENGER_ICON_CLASS = "size-5 text-[var(--brand-color)]";
/** On the strong-color panel the brand colors nearly vanish (WhatsApp green on a blue), so each glyph sits on a white disc. */
export const MESSENGER_ON_DARK_ICON_CLASS = `${MESSENGER_ICON_CLASS} rounded-full bg-white p-0.5`;

const MESSENGER_BUTTON_CLASS =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-border px-4 text-sm text-muted-foreground outline-none transition-colors hover:border-gold hover:text-gold focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50";
/** White text and border, for the strong-color panel (RS-UI-S17); the icons keep their brand color, on white. */
export const MESSENGER_ON_DARK_CLASS =
  "inline-flex min-h-11 items-center gap-2 rounded-full border border-white/50 px-4 text-sm text-white outline-none transition-colors hover:border-white focus-visible:ring-3 focus-visible:ring-white/60";

/**
 * LABELLED chat buttons for the contact page's phone card (p33-26), drawn under the landline. The visible text IS
 * the accessible name (WCAG 2.5.3, Label in Name): no `aria-label`, and the glyph is decorative. The mobile number
 * is never printed and never a `tel:` link: only the derived chat hrefs exist (src/lib/messengers.ts). An https link
 * opens in a new tab with `rel="noopener noreferrer"`; the `viber://` link carries no `target` (a custom scheme with
 * `_blank` leaves a blank tab behind on desktop).
 *
 * Sync and hook-free, and it reads no content: the links arrive as a prop (`contact.messengers`), so it works in a
 * server section and in the admin preview's client React alike. Renders NOTHING, no wrapper, when `links` is empty.
 */
export function MessengerButtons({
  links,
  newTabLabel,
  needsViberNotice,
  look = "default",
}: {
  links: readonly MessengerLink[];
  newTabLabel?: string;
  needsViberNotice?: string;
  /** `onDark`: on the contact opening's strong-color panel. */
  look?: "default" | "onDark";
}) {
  if (links.length === 0) return null;
  return (
    <div data-messengers="contact" className="mt-4 flex flex-wrap gap-3">
      {links.map(({ key, label, href, external }) => {
        const Icon = MESSENGER_ICONS[key];
        const iconClass = look === "onDark" ? MESSENGER_ON_DARK_ICON_CLASS : MESSENGER_ICON_CLASS;
        const icon = <Icon className={iconClass} style={{ "--brand-color": BRAND_COLORS[key] } as CSSProperties} />;
        // A `viber://` link opens nothing without the Viber app (UXF2-B6-D, B6-27): the hidden text says so once, in the
        // link's name. The tooltip sits on the visible part, not on the link: a link's own `title` would be read again
        // as its description (UXF2-B6-D review), a child's never is.
        const appNotice = appNoticeFor(key, needsViberNotice);
        return (
          <a
            key={key}
            href={href}
            {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
            data-messenger={key}
            className={look === "onDark" ? MESSENGER_ON_DARK_CLASS : MESSENGER_BUTTON_CLASS}
          >
            {appNotice ? (
              <span title={appNotice} className="inline-flex items-center gap-2">
                {icon}
                {label}
              </span>
            ) : (
              <>
                {icon}
                {label}
              </>
            )}
            {external && newTabLabel ? <NewTabNotice notice={newTabLabel} /> : null}
            {appNotice ? <span className="sr-only">{` ${appNotice}`}</span> : null}
          </a>
        );
      })}
    </div>
  );
}
