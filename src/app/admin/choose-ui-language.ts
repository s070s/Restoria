import { ui, type UiLanguage } from "@/lib/ui-text";
import { chooseUiLanguage } from "@/lib/ui-text/ui-language-setting";

/**
 * What the task bar's ΕΛ/EN, the «Περισσότερα» menu items and the dashboard's switch do with a language choice
 * (RS-EDITOR-EN): show it, store it, and say so when the editor could not keep it (a polite live region, so the
 * choice never looks saved when a reload would undo it). `onSaved` runs after a stored choice: the dashboard reads
 * its lists again, so their server-built sentences come back in the new language.
 */

/** A region added already filled is often not spoken, so the text arrives this long after the region. */
const ANNOUNCE_DELAY_MS = 50;

/** The sentence a reader hears when the choice is shown but not stored. */
const NOT_SAVED = "Η γλώσσα άλλαξε εδώ, αλλά δεν αποθηκεύτηκε· δοκιμάστε ξανά.";

/** A zero-width space on every other message makes a repeated sentence a change the reader speaks. */
const REPEAT_MARK = "​";

/** One visually hidden polite region for the whole page, made on first use (outside React: the switch may be hidden). */
let liveRegion: HTMLElement | null = null;
let repeated = false;

function announce(text: string) {
  if (typeof document === "undefined") return;
  if (!liveRegion || !liveRegion.isConnected) {
    liveRegion = document.createElement("div");
    liveRegion.setAttribute("role", "status");
    liveRegion.setAttribute("aria-live", "polite");
    liveRegion.style.cssText = "position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap";
    document.body.append(liveRegion);
  }
  repeated = !repeated;
  const region = liveRegion;
  const message = repeated ? text + REPEAT_MARK : text;
  setTimeout(() => {
    region.textContent = message;
  }, ANNOUNCE_DELAY_MS);
}

/** Shows and stores `language`; announces a failed store; calls `onSaved` after a stored one. Resolves whether it was stored. */
export async function chooseUiLanguageReported(language: UiLanguage, onSaved?: () => void): Promise<boolean> {
  const kept = await chooseUiLanguage(language);
  if (kept) onSaved?.();
  else announce(ui(NOT_SAVED));
  return kept;
}
