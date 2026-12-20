"use client";

import type { ComponentProps, RefObject } from "react";
import { FreeformCanvas, type CanvasKeyHandler, type FreeformTarget } from "./freeform-canvas";
import { PartsLayer, type PartsKeyHandler, type PartsSection, type PartsSelection } from "./parts-layer";
import { CanvasOverlay, type SelectedToolbar } from "./preview-overlay";

/**
 * The pieces `PreviewContent` (`PreviewApp.tsx`) draws: the canvas chrome over the site. Markup only: the content
 * keeps the state, the memos and the handlers and passes what they give in.
 */

/**
 * The three layers over the site: the section overlay (outlines and toolbar), the freeform canvas and the «Σύνθεση»
 * builder's parts layer. `selected` null = nothing selected; `freeformTarget` null = no canvas to draw.
 */
export function PreviewContentCanvas({
  selected,
  field,
  onAction,
  freeformTarget,
  canvasKeys,
  partsSections,
  partsSelected,
  partsBuilder,
  partsNames,
  partsKeys,
}: {
  selected: SelectedToolbar | null;
  field: string | undefined;
  onAction: ComponentProps<typeof CanvasOverlay>["onAction"];
  freeformTarget: FreeformTarget | null;
  canvasKeys: RefObject<CanvasKeyHandler | null>;
  partsSections: readonly PartsSection[];
  partsSelected: PartsSelection | null;
  partsBuilder: ComponentProps<typeof PartsLayer>["builder"];
  partsNames: Readonly<Record<string, string>>;
  partsKeys: RefObject<PartsKeyHandler | null>;
}) {
  return (
    <>
      <CanvasOverlay selected={selected} field={field} onAction={onAction} />
      <FreeformCanvas target={freeformTarget} keyHandlerRef={canvasKeys} />
      <PartsLayer sections={partsSections} selected={partsSelected} builder={partsBuilder} names={partsNames} keyHandlerRef={partsKeys} />
    </>
  );
}
