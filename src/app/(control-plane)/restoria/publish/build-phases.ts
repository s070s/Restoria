import { isRecord } from "../lib/is-record";
import { logLineText } from "./builds";

/** Seconds a Workers Build spent in each phase; `null` for a phase its log does not show. */
interface BuildPhases {
  readonly initializing: number | null;
  readonly cloning: number | null;
  readonly installing: number | null;
  readonly building: number | null;
  readonly deploying: number | null;
  /** The last log line's time minus the first. */
  readonly total: number | null;
}

type PhaseName = Exclude<keyof BuildPhases, "total">;

/** The first line of each phase, in the order Cloudflare runs them. */
const PHASE_STARTS: ReadonlyArray<{ readonly phase: PhaseName; readonly start: RegExp }> = [
  { phase: "initializing", start: /Initializing build environment/i },
  { phase: "cloning", start: /Cloning repository/i },
  { phase: "installing", start: /Installing (project )?dependencies/i },
  { phase: "building", start: /Executing user build command/i },
  { phase: "deploying", start: /Executing user deploy command/i },
];

const MILLISECONDS_PER_SECOND = 1000;

/** A log line's time in milliseconds: a number, a numeric string or a date text; `null` when it is none of them. */
function lineTime(line: unknown): number | null {
  if (!Array.isArray(line) && !isRecord(line)) return null;
  const raw = Array.isArray(line) ? line[0] : line.time;
  if (typeof raw === "number") return Number.isFinite(raw) ? raw : null;
  if (typeof raw !== "string" || raw.trim() === "") return null;
  const parsed = Number.isFinite(Number(raw)) ? Number(raw) : Date.parse(raw);
  return Number.isFinite(parsed) ? parsed : null;
}

function secondsBetween(from: number, to: number): number {
  return Math.round(((to - from) / MILLISECONDS_PER_SECOND) * 1000) / 1000;
}

/**
 * The seconds a build spent in each phase, from the lines of its log (`[time, text]`): a phase lasts from its first
 * line to the first line of the next phase found (the last found phase, to the last line of the log).
 */
export function buildPhases(lines: readonly unknown[]): BuildPhases {
  const timed = lines.flatMap((line) => {
    const time = lineTime(line);
    return time === null ? [] : [{ time, text: logLineText(line) ?? "" }];
  });
  const phases: Record<PhaseName, number | null> = {
    initializing: null,
    cloning: null,
    installing: null,
    building: null,
    deploying: null,
  };
  if (timed.length === 0) return { ...phases, total: null };

  const lastTime = timed[timed.length - 1].time;
  const starts = PHASE_STARTS.flatMap(({ phase, start }) => {
    const first = timed.find((line) => start.test(line.text));
    return first === undefined ? [] : [{ phase, time: first.time }];
  });
  starts.forEach(({ phase, time }, index) => {
    const end = index + 1 < starts.length ? starts[index + 1].time : lastTime;
    phases[phase] = secondsBetween(time, end);
  });
  return { ...phases, total: secondsBetween(timed[0].time, lastTime) };
}
