import type { HoursListLabels } from "@/components/shared/opening-hours-list";

/** The «open now» sentences of the `hours` messages, each with the placeholders the browser fills in. */
export type HoursSentence = "openUntil" | "opensAt" | "opensOn" | "closedUntil" | "closedUntilLabel";

const PLACEHOLDERS: Record<HoursSentence, readonly string[]> = {
  openUntil: ["time"],
  opensAt: ["time"],
  opensOn: ["day", "time"],
  closedUntil: ["date"],
  closedUntilLabel: ["date", "label"],
};

type FormatHoursSentence = (key: HoursSentence, values: Record<string, string>) => string;

/**
 * The sentences as text that still holds its `{placeholders}`: the browser fills in the time, which the static page
 * cannot know. Each placeholder is formatted as itself instead of reading the message with `raw()`, because the site
 * build precompiles the catalogues (`precompile` in next.config.ts): there `raw()` returns ready-to-format data, not
 * text, and the hours list failed on it in the browser (the contact page showed the error screen).
 */
export function hoursSentences(formatSentence: FormatHoursSentence): Pick<HoursListLabels, HoursSentence> {
  const sentence = (key: HoursSentence) =>
    formatSentence(key, Object.fromEntries(PLACEHOLDERS[key].map((name) => [name, `{${name}}`])));
  return {
    openUntil: sentence("openUntil"),
    opensAt: sentence("opensAt"),
    opensOn: sentence("opensOn"),
    closedUntil: sentence("closedUntil"),
    closedUntilLabel: sentence("closedUntilLabel"),
  };
}
