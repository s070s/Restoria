import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";

/**
 * An empty list's block: at most one calm line icon, a short title, one sentence on the next step and at most one main
 * button, centred. `title` and `text` are Greek (shown through `ui()`). The title is a paragraph, not a heading: the
 * lists sit under headings of their own.
 */
export function EmptyState({ title, text, action, icon: Icon }: { title: string; text: string; action?: ReactNode; icon?: LucideIcon }) {
  return (
    <div className="kit-empty">
      <KitStyles />
      {Icon ? (
        <span className="kit-empty-icon" aria-hidden="true">
          <Icon size={24} strokeWidth={1.5} />
        </span>
      ) : null}
      <p className="kit-empty-title">{ui(title)}</p>
      <p className="kit-empty-text">{ui(text)}</p>
      {action ? <div className="kit-empty-action">{action}</div> : null}
    </div>
  );
}
