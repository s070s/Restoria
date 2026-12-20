"use client";

/**
 * What the client-file dialog «Νέος πελάτης…» (`client-dialog.tsx`, its file row «Επιλογή αρχείου…», UXF-11) shares: the created-site
 * result, the folder name a preset starts with and the list of a file's problems. The old dashboard dialog «Αρχείο πελάτη…» is gone.
 */

import { ui } from "@/lib/ui-text";
import type { ClientPreset, PresetProblem } from "../lib/client-preset";
import { derivedFolderName } from "../lib/dashboard-copy";
import type { SiteMeta } from "../lib/sites";

/** A created site and what comes next: open it, or go straight to its first publish. */
export interface PresetCreated {
  readonly site: SiteMeta;
  readonly url: string;
  readonly preset: ClientPreset;
  readonly next: "open" | "publish";
}

/** The folder name a preset site starts with: the file's own when free, else derived from the name. */
export function presetFolderName(preset: ClientPreset, name: string, taken: ReadonlySet<string>): string {
  return preset.slug && !taken.has(preset.slug) ? preset.slug : derivedFolderName(name, taken);
}

/**
 * The file's problems, in a polite region that is always there (audit 37, E-13): the pasted text is checked on every
 * key, so an assertive alert would interrupt the typing again and again. «Επιλογή αρχείου…» of «Νέος πελάτης…» shows the same list.
 */
export function ProblemList({ problems }: { problems: readonly PresetProblem[] }) {
  const errors = problems.length === 1 ? ui("ένα λάθος") : ui("{count} λάθη", { count: problems.length });
  return (
    <div role="status">
      {problems.length > 0 ? (
        <div className="admin-dialog-error cp-form-alert">
          <p>{ui("Το αρχείο πελάτη έχει {errors}· διορθώστε το και δοκιμάστε ξανά:", { errors })}</p>
          <ul>
            {problems.map((problem, index) => (
              <li key={`${problem.field}-${index}`}>{ui(problem.message)}</li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}
