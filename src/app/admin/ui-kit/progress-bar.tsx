import { KitStyles } from "./kit-styles";
import type { StatusTone } from "./status-pill";

/** The share done as a whole percentage, kept inside 0–100. */
function percentOf(progress: number): number {
  return Math.round(Math.min(1, Math.max(0, progress)) * 100);
}

/** The 6 px bar of a run in its tone's colour: `value` is 0–1, `label` is already in the interface language. */
export function ProgressBar({ value, tone, label }: { value: number; tone: StatusTone; label: string }) {
  const percent = percentOf(value);
  return (
    <div className="kit-progress" data-tone={tone} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent}>
      <KitStyles />
      <span style={{ width: `${percent}%` }} />
    </div>
  );
}
