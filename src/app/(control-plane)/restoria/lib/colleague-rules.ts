/**
 * «Συνεργάτες» (plan 39 task 1): the people who make and publish client sites for the Owner's business with their own
 * copy of the editor. Each has a name, an e-mail address (the one Restoria invites into each Doctor's Cloudflare
 * account) and a GitHub login (his membership of the organisation). The one set of rules for the settings dialog and
 * for the route (`colleagues.ts`), pure, so a client component may import it.
 */
import { GITHUB_NAME, OWNER_EMAIL } from "./deploy-settings";
import { ui } from "@/lib/ui-text";

export interface Colleague {
  readonly name: string;
  readonly email: string;
  readonly githubLogin: string;
}

/** The fields of one colleague, as the form names them. */
export type ColleagueField = keyof Colleague;

/** A problem of one field of one row of the list, said next to that field. */
export interface ColleagueProblem {
  readonly index: number;
  readonly field: ColleagueField;
  readonly message: string;
}

/** More would be a list nobody checks; Cloudflare also sends one invitation e-mail each. */
export const MAX_COLLEAGUES = 50;
const MAX_COLLEAGUE_NAME = 80;

/** The form's field names (1–2 words) and the hints under them. */
export const COLLEAGUE_LABELS: Readonly<Record<ColleagueField, string>> = {
  name: "Όνομα",
  email: "Email",
  githubLogin: "GitHub",
};

export const COLLEAGUE_HINTS: Readonly<Record<ColleagueField, string>> = {
  name: "Το ονοματεπώνυμο του συνεργάτη.",
  email: "Η διεύθυνση με την οποία μπαίνει στο Cloudflare: εκεί έρχεται η πρόσκληση για κάθε λογαριασμό ιατρού.",
  githubLogin: "Το όνομα του λογαριασμού του στο GitHub, μέλος του οργανισμού των ιστότοπων.",
};

function messages() {
  return {
    name: ui("Γράψτε το όνομα του συνεργάτη (έως {maximum} χαρακτήρες).", { maximum: MAX_COLLEAGUE_NAME }),
    email: ui("Η διεύθυνση email δεν είναι σωστά γραμμένη (π.χ. onoma@gmail.com)."),
    duplicate: ui("Αυτή η διεύθυνση email υπάρχει ήδη σε άλλη γραμμή της λίστας."),
    githubLogin: ui("Γράψτε το όνομα του λογαριασμού GitHub με λατινικά γράμματα, αριθμούς και παύλες (π.χ. maria-p)."),
  } as const;
}

/** The list is too long: said above the list (index -1 names no row). */
export function tooManyColleaguesSentence(): string {
  return ui("Η λίστα δέχεται έως {maximum} συνεργάτες.", { maximum: MAX_COLLEAGUES });
}

/** One row as typed, cleaned: surrounding spaces dropped, the address in lower case. */
export function cleanColleague(input: { name?: unknown; email?: unknown; githubLogin?: unknown }): Colleague {
  const text = (value: unknown) => (typeof value === "string" ? value.trim() : "");
  return { name: text(input.name), email: text(input.email).toLowerCase(), githubLogin: text(input.githubLogin) };
}

/** Every problem of one cleaned row, one per wrong field (the e-mail says «not an address» before «already in the list»). */
function rowProblems(colleague: Colleague, index: number, seen: ReadonlySet<string>): ColleagueProblem[] {
  const problems: ColleagueProblem[] = [];
  if (!colleague.name || colleague.name.length > MAX_COLLEAGUE_NAME) problems.push({ index, field: "name", message: messages().name });
  if (!OWNER_EMAIL.test(colleague.email)) problems.push({ index, field: "email", message: messages().email });
  else if (seen.has(colleague.email)) problems.push({ index, field: "email", message: messages().duplicate });
  // The login is no longer asked (RS-UX-FORMS-g: nothing reads it): a new row holds none, a stored one is still checked.
  if (colleague.githubLogin !== "" && !GITHUB_NAME.test(colleague.githubLogin)) problems.push({ index, field: "githubLogin", message: messages().githubLogin });
  return problems;
}

/**
 * The fields of a row that must be filled (marked «*», RS-EDITOR-REQUIRED): the ones an empty row is refused for,
 * taken from `rowProblems` itself.
 */
export function requiredColleagueFields(): ReadonlySet<ColleagueField> {
  return new Set(rowProblems(cleanColleague({}), 0, new Set()).map((problem) => problem.field));
}

/** Every problem of the cleaned list, row by row (a too long list is one problem, `index` -1, and stops there). */
export function colleagueProblems(list: readonly Colleague[]): ColleagueProblem[] {
  if (list.length > MAX_COLLEAGUES) return [{ index: -1, field: "name", message: tooManyColleaguesSentence() }];
  const seen = new Set<string>();
  const problems: ColleagueProblem[] = [];
  for (let index = 0; index < list.length; index++) {
    problems.push(...rowProblems(list[index], index, seen));
    seen.add(list[index].email);
  }
  return problems;
}

/** The first problem of the cleaned list, row by row, or `null` when every row is right. */
export function colleaguesProblem(list: readonly Colleague[]): ColleagueProblem | null {
  return colleagueProblems(list)[0] ?? null;
}

/** The sentence a row's problem is said with, naming the row when there are several. */
export function colleagueProblemSentence(problem: ColleagueProblem, rows: number): string {
  if (problem.index < 0 || rows <= 1) return problem.message;
  return ui("Γραμμή {value}: {message}", { value: problem.index + 1, message: problem.message });
}
