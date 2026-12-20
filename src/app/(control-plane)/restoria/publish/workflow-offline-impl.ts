/**
 * The work of «Εργασίες εκτός υπολογιστή» (RS-AUTO-15-c, definition `lib/workflow-offline.ts`).
 * - «Τι λένε τα Windows»: ONE fixed read-only PowerShell command (`DEVICE_ENCRYPTION_COMMAND`) asks the system drive's
 *   BitLocker protection through the Explorer property, which needs no administrator rights (the WMI class did: live run
 *   2026-12-10 said «άγνωστη» on an encrypted PC). When Windows prints nothing clear or the program is missing, the answer
 *   is «άγνωστη» and the step is still done: it never fails the run.
 * - The tick of the device encryption is passed over when Windows says the protection is on (the plan reads the same
 *   command), and refused only when Windows clearly says it is off.
 * - The other steps only wait for the Owner's tick; the run's saved steps are the record of what was ticked.
 */
import { OFFLINE_WORK } from "../lib/workflow-offline";
import { ui } from "@/lib/ui-text";
import type { PublishCommandRunner } from "./run-command";
import type { WorkflowImplementation, WorkflowStepContext } from "./workflow-runner";

/**
 * The system drive's BitLocker protection as Explorer shows it: 1 on, 2 off, 6 on and locked; other values (encrypting,
 * suspended, none) are not a clear answer. Read only, no administrator rights.
 */
export const DEVICE_ENCRYPTION_COMMAND =
  "(New-Object -ComObject Shell.Application).NameSpace($env:SystemDrive).Self.ExtendedProperty('System.Volume.BitLockerProtection')";
const ON_ANSWERS = new Set(["1", "6"]);
const OFF_ANSWER = "2";
const COMMAND_TIMEOUT_MS = 30_000;

export type DeviceEncryption = "on" | "off" | "unknown";

/** What Windows says about the system drive's protection; `unknown` for any failure or unclear answer. */
export async function readDeviceEncryption(run: PublishCommandRunner): Promise<DeviceEncryption> {
  const result = await run({
    command: "pwsh",
    args: ["-NoProfile", "-NonInteractive", "-Command", DEVICE_ENCRYPTION_COMMAND],
    purpose: "read the device encryption state",
    timeoutMs: COMMAND_TIMEOUT_MS,
  });
  if (result.exitCode !== 0 || result.timedOut) return "unknown";
  const answer = result.stdout.trim();
  if (ON_ANSWERS.has(answer)) return "on";
  return answer === OFF_ANSWER ? "off" : "unknown";
}

function stateSentence(state: DeviceEncryption): string {
  if (state === "on") return ui("Τα Windows λένε: η κρυπτογράφηση του δίσκου των Windows είναι ενεργή.");
  if (state === "off") return ui("Τα Windows λένε: η κρυπτογράφηση του δίσκου των Windows είναι ανενεργή.");
  return ui("Τα Windows δεν δίνουν σαφή απάντηση: η κατάσταση είναι άγνωστη. Δείτε τη στις «Ρυθμίσεις» των Windows.");
}

async function stateStep(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  return { ok: true, detail: stateSentence(await readDeviceEncryption(ctx.deps.run)) };
}

async function tickEncryption(ctx: WorkflowStepContext): Promise<{ ok: boolean; detail: string }> {
  const state = await readDeviceEncryption(ctx.deps.run);
  if (state === "off") return { ok: false, detail: ui("Τα Windows λένε ότι η κρυπτογράφηση είναι ανενεργή. Ενεργοποιήστε την και πατήστε ξανά «Έλεγχος».") };
  return { ok: true, detail: ui("Σημειώθηκε ότι η κρυπτογράφηση της συσκευής είναι ενεργή.") };
}

const WAITS = { plan: async () => ({ state: "needs_you" as const }) };

export const OFFLINE_WORK_IMPL: WorkflowImplementation = {
  definition: OFFLINE_WORK,
  handlers: {
    "encryption-state": { plan: async () => ({ state: "will_create" }), check: stateStep },
    "device-encryption": {
      plan: async (ctx) =>
        (await readDeviceEncryption(ctx.deps.run)) === "on" ? { state: "exists", detail: stateSentence("on") } : { state: "needs_you" },
      check: tickEncryption,
    },
    "usb-backup": WAITS,
    lawyer: WAITS,
    accountant: WAITS,
  },
};
