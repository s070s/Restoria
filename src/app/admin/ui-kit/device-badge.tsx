"use client";

import { ui } from "@/lib/ui-text";
import { DEVICE_LABELS, type PreviewDevice } from "../live-preview";
import { KitStyles } from "./kit-styles";

/**
 * «μόνο Κινητό» beside a per-device field while the tablet or the phone is chosen: the value set there applies to
 * that device only. Nothing on the desktop, whose values are the base every device starts from.
 */
export function DeviceBadge({ device }: { device: PreviewDevice }) {
  if (device === "desktop") return null;
  return (
    <span className="kit-device-badge" data-device-badge={device}>
      <KitStyles />
      {ui("μόνο {device}", { device: ui(DEVICE_LABELS[device]) })}
    </span>
  );
}
