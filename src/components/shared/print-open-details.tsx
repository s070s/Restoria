"use client";

import { useEffect } from "react";

/** What the helper needs of a `<details>`: its `open` flag and its attributes (the accordion group is `name`). */
interface PrintableDetails {
  open: boolean;
  getAttribute(name: string): string | null;
  setAttribute(name: string, value: string): void;
  removeAttribute(name: string): void;
}

/**
 * UXF3-C14-V (C4-02): opens every closed row for paper and returns how to undo exactly that. Rows of one accordion share
 * a `name`, and the browser closes the others when one opens, so the names are set aside first and put back last.
 * Rows the visitor had opened stay open afterwards.
 */
export function openForPrint(rows: Iterable<PrintableDetails>): () => void {
  const all = [...rows];
  const groups = all.map((row) => row.getAttribute("name"));
  all.forEach((row, index) => {
    if (groups[index] !== null) row.removeAttribute("name");
  });
  const opened = all.filter((row) => !row.open);
  for (const row of opened) row.open = true;
  return () => {
    for (const row of opened) row.open = false;
    all.forEach((row, index) => {
      const group = groups[index];
      if (group !== null) row.setAttribute("name", group);
    });
  };
}

/**
 * On paper a folded answer (FAQ, «Αναδιπλούμενη λίστα») prints its text. `print.css` shows the panels where the browser
 * knows `::details-content`; this opens them everywhere else, while printing only. Draws nothing.
 */
export function PrintOpenDetails() {
  useEffect(() => {
    let restore: (() => void) | null = null;
    const afterPrint = () => {
      restore?.();
      restore = null;
    };
    const beforePrint = () => {
      afterPrint();
      restore = openForPrint(document.querySelectorAll("details"));
    };
    window.addEventListener("beforeprint", beforePrint);
    window.addEventListener("afterprint", afterPrint);
    return () => {
      window.removeEventListener("beforeprint", beforePrint);
      window.removeEventListener("afterprint", afterPrint);
    };
  }, []);
  return null;
}
