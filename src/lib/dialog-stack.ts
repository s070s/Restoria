/**
 * The editor's stack of Esc-closable layers (RS-AUDIT-COMPONENTS shell-a): every modal `<dialog>` and the outline
 * popover registers while it is shown, in the order it opened, and Esc closes only the top one. One place decides,
 * so no layer patches its own Esc: a layer never stops the key for the layers under it, and a layer under another
 * never answers. An inline image picker is not a layer: it is no overlay, so it closes on the Esc of its own focus.
 *
 * - One document listener (bubble phase, added with the first layer and removed with the last) takes an Esc that no
 *   inner control handled (`defaultPrevented`: the command search's «empty the text first», a link row, an open
 *   menu), closes the top layer and prevents the browser default, so a `<dialog>` does not also fire its own
 *   `cancel` and close under the layer that took the key.
 * - A `cancel` the browser raises anyway (a key handler that stopped the event, a platform close request) goes
 *   through `escapeTop` as well, so it still closes the top layer, not the dialog that happened to get the event.
 */

/** One layer: what Esc does for it (close it, and put the focus back where it belongs). */
export interface EscapeLayer {
  close(): void;
}

/** The part of a key event the stack reads. */
export interface EscapeKeyEvent {
  key: string;
  defaultPrevented: boolean;
  preventDefault(): void;
}

export class DialogStack {
  private readonly layers: EscapeLayer[] = [];
  private readonly onFirst: (() => void) | undefined;
  private readonly onEmpty: (() => void) | undefined;

  constructor(hooks: { onFirst?: () => void; onEmpty?: () => void } = {}) {
    this.onFirst = hooks.onFirst;
    this.onEmpty = hooks.onEmpty;
  }

  /** Puts `layer` on top; the returned function takes it off again (wherever it is in the stack). */
  push(layer: EscapeLayer): () => void {
    this.layers.push(layer);
    if (this.layers.length === 1) this.onFirst?.();
    return () => {
      const index = this.layers.indexOf(layer);
      if (index < 0) return;
      this.layers.splice(index, 1);
      if (this.layers.length === 0) this.onEmpty?.();
    };
  }

  isTop(layer: EscapeLayer): boolean {
    return this.layers[this.layers.length - 1] === layer;
  }

  get size(): number {
    return this.layers.length;
  }

  /** Esc: closes the top layer. False when there is none. */
  escapeTop(): boolean {
    const top = this.layers[this.layers.length - 1];
    if (!top) return false;
    top.close();
    return true;
  }

  /** The document's keydown: an Esc nobody handled closes the top layer and keeps the browser from closing a dialog. */
  onKeyDown = (event: EscapeKeyEvent): void => {
    if (event.key !== "Escape" || event.defaultPrevented) return;
    if (this.escapeTop()) event.preventDefault();
  };
}

/** The editor's one stack; its document listener exists only while a layer is open. */
export const dialogStack = new DialogStack({
  onFirst: () => {
    if (typeof document !== "undefined") document.addEventListener("keydown", dialogStack.onKeyDown);
  },
  onEmpty: () => {
    if (typeof document !== "undefined") document.removeEventListener("keydown", dialogStack.onKeyDown);
  },
});

/**
 * Opens `dialog` as a modal (the page behind it is inert and dimmed) or, for the settings panel beside the preview,
 * not modal: the page stays live. The one place that chooses, so a test can pin that the panel never inerts the preview.
 */
export function openDialogElement(dialog: { show(): void; showModal(): void }, modal: boolean): void {
  if (modal) dialog.showModal();
  else dialog.show();
}

/** The part of an open `<dialog>` `lastModalDialog` reads. */
interface OpenDialogLike {
  matches(selectors: string): boolean;
  contains(node: Node | null): boolean;
}

/**
 * The last of `open` (in page order) that is modal, or that holds the focus: a non-modal panel (the settings panel
 * beside the preview) counts only while the focus is inside it, so the editor's keys still work from the page next to it.
 * A click on plain text in the panel drops the focus to the body: the panel counts then too, or the structural keys
 * (Delete, Ctrl+D) would act on the section that is hidden under it.
 */
export function lastModalDialog<Dialog extends OpenDialogLike>(open: readonly Dialog[], active: Node | null): Dialog | null {
  const focusFellToBody = active === null || active.nodeName === "BODY";
  return open.filter((dialog) => dialog.matches(":modal") || dialog.contains(active) || focusFellToBody).at(-1) ?? null;
}

/** The modal dialog on top (see `lastModalDialog`), or null with none open. */
export function topModalDialog(): HTMLDialogElement | null {
  return lastModalDialog(Array.from(document.querySelectorAll<HTMLDialogElement>("dialog[open]")), document.activeElement);
}
