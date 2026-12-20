import { X } from "lucide-react";
import type { ReactNode } from "react";
import { popupDomId } from "@/lib/popup-ids";

/**
 * One pop-up's box (audit 38 FREE-1): a native `<dialog>` with the hidden block drawn inside and a 44 px close
 * button first, so the keyboard lands on it when the pop-up opens. Plain server markup — closed, it shows nothing
 * and takes no space; `PopupLinks` opens it. The look uses the site's own colour tokens.
 */
export function PopupDialog({ blockId, closeLabel, children }: { blockId: string; closeLabel: string; children: ReactNode }) {
  return (
    <dialog
      id={popupDomId(blockId)}
      className="popup-dialog m-auto max-h-[calc(100dvh-2rem)] w-[min(40rem,calc(100vw-2rem))] max-w-none overflow-y-auto rounded-xl border border-border bg-background p-0 text-foreground backdrop:bg-black/60"
    >
      {/* The close row is sticky, opaque and above the content: a long pop-up scrolls under it, never over the button. */}
      <div className="relative">
        <div className="sticky top-0 z-10 flex justify-end bg-background px-2 pt-2 pb-1">
          <button
            type="button"
            data-popup-close=""
            aria-label={closeLabel}
            className="inline-flex size-11 items-center justify-center rounded-full transition-colors hover:bg-foreground/10 focus-visible:outline-2 focus-visible:outline-gold motion-reduce:transition-none"
          >
            <X aria-hidden="true" />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
