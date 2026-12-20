import { Fragment } from "react";
import { shortcutKeys } from "@/lib/editor-shortcuts";
import { KitStyles } from "./kit-styles";

/**
 * A shortcut drawn as separate small key caps («Ctrl» «Shift» «Z»), one run per alternative with a «/» between them.
 * Decoration only (`aria-hidden`): every caller names the shortcut to assistive technology through `aria-keyshortcuts`.
 * `shortcut` is a label of `shortcutLabel`; `className` adds to the outer span (`kit-keycaps-menu` right-aligns it in a menu row).
 */
export function KeyCaps({ shortcut, className }: { shortcut: string; className?: string }) {
  const alternatives = shortcutKeys(shortcut);
  if (alternatives.length === 0) return null;
  return (
    <span className={className ? `kit-keycaps ${className}` : "kit-keycaps"} aria-hidden="true">
      <KitStyles />
      {alternatives.map((keys, alternativeIndex) => (
        <Fragment key={`${keys.join("+")}-${alternativeIndex}`}>
          {alternativeIndex > 0 ? <span className="kit-keycaps-or">/</span> : null}
          {keys.map((key, keyIndex) => (
            <kbd key={`${key}-${keyIndex}`} className="kit-keycap">
              {key}
            </kbd>
          ))}
        </Fragment>
      ))}
    </span>
  );
}
