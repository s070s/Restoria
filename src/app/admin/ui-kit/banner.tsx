import { CircleAlert } from "lucide-react";
import type { ReactNode } from "react";
import { KitStyles } from "./kit-styles";

/** A banner's colour: a refusal or a failure, or a warning. */
type BannerTone = "error" | "warn";

/**
 * A problem inside a dialog or a group of fields: an icon, a bold title, one or two sentences and at most one action
 * button. It never leaves by itself (a finished action is a toast). `title` and `children` arrive already in the
 * interface language.
 */
export function Banner({
  title,
  children,
  action,
  tone = "error",
  role = "alert",
}: {
  title: string;
  children?: ReactNode;
  action?: ReactNode;
  tone?: BannerTone;
  /** `alert` (default) announces at once; a note that is always shown says `note` or `status`. */
  role?: "alert" | "note" | "status";
}) {
  return (
    <div className="kit-banner" data-tone={tone} role={role}>
      <KitStyles />
      <CircleAlert aria-hidden="true" size={20} className="kit-banner-icon" />
      <p className="kit-banner-title">{title}</p>
      {children ? <div className="kit-banner-text">{children}</div> : null}
      {action ? <div className="kit-banner-action">{action}</div> : null}
    </div>
  );
}
