"use client";

import { Monitor, Smartphone, Tablet } from "lucide-react";
import { useId } from "react";
import { deviceCycleName, deviceCycleTitle, deviceNowText } from "@/lib/task-bar-copy";
import { ui } from "@/lib/ui-text";
import { nextDevice, useEditorDevice } from "../device-context";
import { DEVICE_LABELS, DEVICES, type PreviewDevice } from "../live-preview";
import { Segmented, type ChoiceOption } from "./segmented";

/** Where a device switch sits: the toolbar above the preview, or the inspector's «Διάταξη» tab. */
type DeviceSwitchPlace = "toolbar" | "inspector";

const DEVICE_ICONS = {
  desktop: <Monitor aria-hidden="true" size={18} />,
  tablet: <Tablet aria-hidden="true" size={18} />,
  phone: <Smartphone aria-hidden="true" size={18} />,
} as const;

const DEVICE_OPTIONS: readonly ChoiceOption<PreviewDevice>[] = DEVICES.map((device) => ({
  value: device,
  label: DEVICE_LABELS[device],
  icon: DEVICE_ICONS[device],
}));

/**
 * «Συσκευή προεπισκόπησης» (plan 62 Phase 5): the one device choice (`DeviceContext`), drawn in the toolbar and in
 * the inspector. Every button is named; the toolbar shows the words from 1200 px, the inspector shows icons only.
 * On a phone (under 768 px, RS-UX-FIX-08, UX-028) the toolbar has room for one button only: each press goes on to the
 * next device (`nextDevice`); the three-button group is hidden there. The button shows the icon of the device a press
 * goes to (its word only from 768 px: under it the word is hidden so the page strip keeps its width, UXF-30) and is
 * named «Προβολή: …» for it (UXF-13); the device shown now is its tooltip's tail and its description, so a phone says it too.
 */
export function DeviceSwitch({ place }: { place: DeviceSwitchPlace }) {
  const { device, setDevice } = useEditorDevice();
  const nowId = useId();
  const group = (
    <Segmented
      label="Συσκευή προεπισκόπησης"
      options={DEVICE_OPTIONS}
      value={device}
      onChange={setDevice}
      compactIcons={place === "toolbar" ? "compact" : true}
      groupProps={{ "data-device-switch": place }}
    />
  );
  if (place !== "toolbar") return group;
  // The button names the device a press goes to (UXF-13): its icon and its word are that device's too.
  const target = nextDevice(device);
  const name = deviceCycleName(DEVICE_LABELS[target]);
  const nowText = deviceNowText(DEVICE_LABELS[device]);
  return (
    <>
      <span className="editor-device-group">{group}</span>
      <button type="button" className="editor-tool editor-device-cycle" data-device-cycle="" aria-label={name} title={deviceCycleTitle(DEVICE_LABELS[target], DEVICE_LABELS[device])} aria-describedby={nowId} onClick={() => setDevice(target)}>
        {DEVICE_ICONS[target]}
        <span className="editor-device-cycle-word" aria-hidden="true">
          {ui(DEVICE_LABELS[target])}
        </span>
      </button>
      <span id={nowId} hidden>
        {nowText}
      </span>
    </>
  );
}
