"use client";

import { useMemo } from "react";
import type { FieldSpec } from "@/lib/field-spec";
import { galleryRows, NEW_GALLERY_ROW } from "@/lib/freeform-values";
import { ObjectListField } from "./field-kit-lists";
import { FieldsEditor } from "./spec-editor";

// The picker of a button or link moved to its own file when a section's field began to use it (plan 40).
export { LinkTargetField } from "./link-target-field";

/*
 * Two of the freeform element fields (audit 38 FREE-6 and the «pickers instead of typing» rule), drawn with the
 * same widgets the section forms use: the gallery's pictures here, the button's page picker in
 * `link-target-field.tsx`. Their labels are the `elements.props.*` entries of `editor-labels.el.ts`.
 */

/** A gallery's pictures: the photo list of the section forms (file picker, «Πολλές εικόνες…», a
 *  description per picture and the warning for a picture without one). */
const GALLERY_FIELD: Extract<FieldSpec, { kind: "list" }> = {
  name: "images",
  kind: "list",
  itemLabel: "εικόνα",
  bulkMedia: "src",
  newItem: { ...NEW_GALLERY_ROW },
  fields: [
    { name: "src", kind: "media", frame: "photo" },
    { name: "alt", kind: "text", localized: true },
  ],
};

/**
 * A gallery element's pictures, as rows of `{src, alt}`. An old list of plain paths is shown as rows
 * (`galleryRows`) and written back as rows on the first change; the conversion is kept for as long as the
 * stored list is the same, so the rows keep their keys while one is being typed in.
 */
export function GalleryImagesField({ images, onChange }: { images: unknown; onChange: (next: unknown[]) => void }) {
  const rows = useMemo(() => galleryRows(images), [images]);
  return <ObjectListField path="elements.props.images" field={GALLERY_FIELD} value={rows} onChange={onChange} renderFields={FieldsEditor} />;
}
