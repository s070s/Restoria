"use client";

import { useEffect } from "react";
import { POPUP_ID_PREFIX, popupIdFromHash, popupName } from "@/lib/popup-ids";

/*
 * The pop-ups' only client code (audit 38 FREE-1), loaded only on a page that has a pop-up (`PopupDialogs`).
 * The `<dialog>`s are plain server markup; this opens one as a modal when its `#modal-<id>` link is clicked. The
 * browser does the rest: the page behind is inert, the keyboard stays inside, Esc closes. Here: the close button,
 * a click on the dimmed backdrop, and the keyboard back on the button that opened it.
 */

/** The pop-up a link opens: the `<dialog>` its `#modal-<id>` names, or `null`. */
export function popupForLink(link: Element): HTMLDialogElement | null {
  const href = link.getAttribute("href") ?? "";
  if (!href.startsWith(`#${POPUP_ID_PREFIX}`)) return null;
  const target = document.getElementById(href.slice(1));
  return target instanceof HTMLDialogElement ? target : null;
}

/** Opens `dialog` as a modal, named after the button that opened it (opened from the address: after its own heading); once it closes, the keyboard goes back there. */
export function openPopup(dialog: HTMLDialogElement, opener: HTMLElement | null): void {
  if (dialog.open) return;
  const name = popupName(opener?.textContent, dialog.querySelector("h1, h2, h3, h4, h5, h6")?.textContent);
  if (name) dialog.setAttribute("aria-label", name);
  if (opener) dialog.addEventListener("close", () => opener.focus(), { once: true });
  dialog.showModal();
}

function onDocumentClick(event: MouseEvent): void {
  if (event.defaultPrevented) return;
  const target = event.target instanceof Element ? event.target : null;
  if (!target) return;
  const closer = target.closest("[data-popup-close]");
  if (closer) {
    closer.closest("dialog")?.close();
    return;
  }
  // The pop-up's content fills its box, so a click that lands on the dialog itself is on the dimmed backdrop.
  if (target instanceof HTMLDialogElement && target.open && target.id.startsWith(POPUP_ID_PREFIX)) {
    target.close();
    return;
  }
  const link = target.closest(`a[href^="#${POPUP_ID_PREFIX}"]`);
  const dialog = link ? popupForLink(link) : null;
  if (!dialog) return;
  event.preventDefault();
  openPopup(dialog, link as HTMLElement);
}

/** A page opened at `…#modal-<id>` — or a pop-up button clicked before this code arrived — shows that pop-up. */
export function openFromAddress(): void {
  const id = popupIdFromHash(window.location.hash);
  if (!id) return;
  const dialog = document.getElementById(id);
  if (dialog instanceof HTMLDialogElement) openPopup(dialog, null);
}

/** Wires every pop-up link of the page; draws nothing. */
export function PopupLinks(): null {
  useEffect(() => {
    openFromAddress();
    document.addEventListener("click", onDocumentClick);
    return () => document.removeEventListener("click", onDocumentClick);
  }, []);
  return null;
}
