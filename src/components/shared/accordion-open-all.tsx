"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { nextOpenAllState } from "@/lib/easy-use";

interface AccordionOpenAllProps {
  openLabel: string;
  closeLabel: string;
  /** The list's own `<details>` items. */
  children: ReactNode;
}

/** The list's own items: the `<details>` directly inside the box, not one an answer may hold. */
const itemsOf = (box: HTMLDivElement | null) => Array.from(box?.querySelectorAll<HTMLDetailsElement>(":scope > details") ?? []);

/**
 * RS-UI-C01 «Εύκολη χρήση»: one button above a long list of questions that opens or closes all of them. Without script
 * the button does nothing, and each question still opens on its own. The box draws no box of its own (`contents`), so
 * the list keeps its layout (the two-column FAQ included).
 */
export function AccordionOpenAll({ openLabel, closeLabel, children }: AccordionOpenAllProps) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [allOpen, setAllOpen] = useState(false);

  // The visitor may also open or close the items one by one: the button's word follows. `toggle` does not bubble,
  // so the box listens in the capture phase.
  useEffect(() => {
    const box = boxRef.current;
    if (!box) return;
    const followItems = () => setAllOpen(!nextOpenAllState(itemsOf(box).map((item) => item.open)));
    box.addEventListener("toggle", followItems, true);
    return () => box.removeEventListener("toggle", followItems, true);
  }, []);

  function toggleAll() {
    const items = itemsOf(boxRef.current);
    const open = nextOpenAllState(items.map((item) => item.open));
    for (const item of items) item.open = open;
    setAllOpen(open);
  }

  return (
    <div ref={boxRef} className="contents">
      <div className="col-span-full flex justify-end">
        <button type="button" className="min-h-12 rounded-full px-4 text-sm font-medium text-gold focus-visible:outline-3 focus-visible:outline-offset-2" onClick={toggleAll}>
          {allOpen ? closeLabel : openLabel}
        </button>
      </div>
      {children}
    </div>
  );
}
