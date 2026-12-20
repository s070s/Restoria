import type { ReactNode } from "react";
import { SpecEditor } from "@/app/admin/spec-editor";
import type { SectionEditorProps } from "@/app/admin/section-editors";
import { isFieldless } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";

/**
 * Section type → its editor: `SpecEditor` over the type's spec, for every registry type whose spec draws
 * something (a variant or at least one field). A field-less spec (`cal-booking`, which reads no props) has no
 * entry — `SectionPropsEditor` shows its note instead — and neither does `freeform`, which keeps its own
 * elements editor. Hook-free: a test calls an entry as a plain function and walks the elements it returns.
 */
export const SECTION_EDITORS: Record<string, (p: SectionEditorProps) => ReactNode> = Object.fromEntries(
  Object.entries(FIELD_SPECS)
    .filter(([type, spec]) => type !== "freeform" && !isFieldless(spec))
    .map(([, spec]) => [spec.type, (p: SectionEditorProps) => SpecEditor({ spec, ...p })]),
);
