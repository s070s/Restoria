/**
 * The DKIM records the Owner pastes from an email provider's page (RS-AUTO-08-a, «Εγγραφές DKIM»): one record per line,
 * `name [ttl] [IN] TYPE content`, separated by spaces or tabs. TYPE is TXT or CNAME in any case. A TXT value may be one or
 * several "quoted" strings (providers split a long key): they are joined without spaces and the quotes go. A name that
 * ends in a dot is complete; one that does not ends in the domain already or gets `.<domain>`. The name must hold
 * `_domainkey` and end with the domain. Pure: the work is `publish/workflow-domain-dkim-impl.ts`.
 */

export interface DkimRecord {
  readonly type: "TXT" | "CNAME";
  /** Complete, lower case, no trailing dot. */
  readonly name: string;
  readonly content: string;
}

/** A line that is not a DKIM record: its number (from 1, counting blank lines) and its text. */
export interface DkimProblem {
  readonly line: number;
  readonly text: string;
}

export interface DkimParse {
  readonly records: readonly DkimRecord[];
  readonly problems: readonly DkimProblem[];
}

const DKIM_LABEL = "_domainkey";
/** name, optional TTL, optional IN, TYPE, then the content. */
const LINE_PATTERN = /^(\S+)\s+(?:\d+\s+)?(?:IN\s+)?(TXT|CNAME)\s+(\S.*)$/i;
const QUOTED_STRING = /"([^"]*)"/g;
/** Only quoted strings and the spaces between them. */
const ONLY_QUOTED_STRINGS = /^\s*(?:"[^"]*"\s*)+$/;

function withoutTrailingDot(value: string): string {
  return value.endsWith(".") ? value.slice(0, -1) : value;
}

/** The complete name, or `null` when it is not a DKIM name of `domain`. */
function completeName(written: string, domain: string): string | null {
  const lower = written.toLowerCase();
  const isComplete = lower.endsWith(".") || lower === domain || lower.endsWith(`.${domain}`);
  const name = isComplete ? withoutTrailingDot(lower) : `${lower}.${domain}`;
  return name.includes(DKIM_LABEL) && name.endsWith(domain) ? name : null;
}

function txtContent(written: string): string | null {
  if (!written.includes('"')) return written.trim();
  if (!ONLY_QUOTED_STRINGS.test(written)) return null;
  return [...written.matchAll(QUOTED_STRING)].map((match) => match[1]).join("");
}

function cnameContent(written: string): string | null {
  const target = written.trim();
  return /\s/.test(target) ? null : withoutTrailingDot(target);
}

function parseLine(line: string, domain: string): DkimRecord | null {
  const match = LINE_PATTERN.exec(line.trim());
  if (!match) return null;
  const name = completeName(match[1], domain);
  const type = match[2].toUpperCase() === "TXT" ? "TXT" : "CNAME";
  const content = type === "TXT" ? txtContent(match[3]) : cnameContent(match[3]);
  if (name === null || !content) return null;
  return { type, name, content };
}

/** The records and the problem lines of the pasted text; identical records are kept once. */
export function parseDkimPaste(text: string, domain: string): DkimParse {
  const records: DkimRecord[] = [];
  const problems: DkimProblem[] = [];
  const lower = domain.toLowerCase();
  text.split(/\r?\n/).forEach((line, index) => {
    if (line.trim() === "") return;
    const record = parseLine(line, lower);
    if (record === null) {
      problems.push({ line: index + 1, text: line.trim() });
      return;
    }
    const known = records.some((other) => other.type === record.type && other.name === record.name && other.content === record.content);
    if (!known) records.push(record);
  });
  return { records, problems };
}
