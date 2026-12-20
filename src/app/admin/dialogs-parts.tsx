"use client";

import { X } from "lucide-react";
import type { ReactNode } from "react";
import { ui } from "@/lib/ui-text";
import { Tooltip } from "./ui-kit/tooltip";

/** The head's «X», the same on a side sheet and a centred dialog. */
function CloseButton({ onClose }: { onClose: () => void }) {
  return (
    <Tooltip label={ui("Κλείσιμο")}>
      <button type="button" className="admin-dialog-close" aria-label={ui("Κλείσιμο")} onClick={onClose}>
        <X aria-hidden="true" size={20} />
      </button>
    </Tooltip>
  );
}

/** What `DialogSurface` hands to the layout of its placement: the pieces it already worked out, drawn in a fixed order. */
export interface DialogSurfaceLayoutProps {
  title: string;
  titleId: string;
  subtitleLine: ReactNode;
  headerExtra: ReactNode;
  onClose: () => void;
  descriptionLine: ReactNode;
  footerRow: ReactNode;
  children: ReactNode;
}

/** `DialogSurface` as a side sheet: the head, then the body (description and content) in its own scroll area, then the footer. */
export function DialogSurfaceSide({ title, titleId, subtitleLine, headerExtra, onClose, descriptionLine, footerRow, children }: DialogSurfaceLayoutProps) {
  return (
    <>
      <div className="admin-dialog-head">
        <div className="admin-dialog-heading">
          <h2 id={titleId} className="admin-dialog-title">
            {ui(title)}
          </h2>
          {subtitleLine}
        </div>
        {headerExtra}
        <CloseButton onClose={onClose} />
      </div>
      <div className="admin-dialog-body">
        {descriptionLine}
        {children}
      </div>
      {footerRow}
    </>
  );
}

/** `DialogSurface` as a centred dialog: the head, the description, the content and the footer, one after the other. */
export function DialogSurfaceCentre({ title, titleId, subtitleLine, headerExtra, onClose, descriptionLine, footerRow, children }: DialogSurfaceLayoutProps) {
  return (
    <>
      <div className="admin-dialog-head admin-dialog-head-centre">
        <div className="admin-dialog-heading">
          <h2 id={titleId} className="admin-dialog-title">
            {ui(title)}
          </h2>
          {subtitleLine}
        </div>
        {headerExtra}
        <CloseButton onClose={onClose} />
      </div>
      {descriptionLine}
      {children}
      {footerRow}
    </>
  );
}
