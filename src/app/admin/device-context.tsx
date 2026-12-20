"use client";

import { createContext, useContext } from "react";
import type { LayoutBreakpoint } from "@/lib/layout-breakpoints";
import { DEVICES, type PreviewDevice } from "./live-preview";

/**
 * The one device choice of the editor (plan 62 Phase 5, option B item 7): the toolbar's switch, the inspector's
 * «Διάταξη» copy of it and the per-device fields of «Σύνθεση» and «Ελεύθερη διάταξη» all read and set this, so
 * the preview and the fields always show the same screen size. The shell provides it (from `usePanes`).
 */

interface DeviceState {
  device: PreviewDevice;
  setDevice: (device: PreviewDevice) => void;
}

/** Outside a provider (a test, a lone field): desktop, and a choice that changes nothing. */
const NO_PROVIDER: DeviceState = { device: "desktop", setDevice: () => {} };

export const DeviceContext = createContext<DeviceState>(NO_PROVIDER);

export function useEditorDevice(): DeviceState {
  return useContext(DeviceContext);
}

/** The device after `device` in the order of `DEVICES`, the first again after the last: the phone toolbar's one button cycles through them. */
export function nextDevice(device: PreviewDevice): PreviewDevice {
  return DEVICES[(DEVICES.indexOf(device) + 1) % DEVICES.length];
}

/** The stored layout's name of a device: the preview's «phone» is the layout's «mobile». */
export function breakpointOfDevice(device: PreviewDevice): LayoutBreakpoint {
  return device === "phone" ? "mobile" : device;
}

/** The device a stored layout breakpoint is shown on. */
export function deviceOfBreakpoint(breakpoint: LayoutBreakpoint): PreviewDevice {
  return breakpoint === "mobile" ? "phone" : breakpoint;
}
