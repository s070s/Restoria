import type { ReactNode } from "react";
import { sizeAttributes, type SectionSizing } from "@/lib/section-size";

interface SizeScopeProps {
  /** The section's resolved «Μέγεθος» (`resolveSectionSizing`); null or unset = today's look. */
  size?: SectionSizing | null;
  children: ReactNode;
}

/**
 * The part of a section its «Μέγεθος» scales (plan 42): its cards, lists or photos, not its heading. Sized, the
 * children sit in one `<div>` that carries the size attributes `globals.css` reads; unsized, the children alone, so
 * a section that never set a size renders today's markup byte for byte.
 */
export function SizeScope({ size, children }: SizeScopeProps) {
  if (!size) return <>{children}</>;
  return <div {...sizeAttributes(size)}>{children}</div>;
}
