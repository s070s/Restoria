import type { ReactNode } from "react";
import { ui } from "@/lib/ui-text";
import { KitStyles } from "./kit-styles";

/** A status's colour: online, building, failed, a warning, or only on this computer. */
export type StatusTone = "ok" | "build" | "fail" | "warn" | "local";

/**
 * A small coloured pill with a status, e.g. «Δημοσιευμένος» or «Σε εξέλιξη». `label` is Greek (shown through `ui()`);
 * `children`, when given, are shown after it as they are (an icon, a time). `dot` draws a small dot in the tone's colour
 * before the words.
 */
export function StatusPill({ tone, label, children, dot = false }: { tone: StatusTone; label?: string; children?: ReactNode; dot?: boolean }) {
  return (
    <span className={`kit-pill kit-pill-${tone}`} data-tone={tone}>
      <KitStyles />
      {dot ? <span className="kit-pill-dot" aria-hidden="true" /> : null}
      {label ? ui(label) : null}
      {children}
    </span>
  );
}
