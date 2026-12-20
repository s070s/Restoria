/*
 * The two value tests a part tree needs both in the schema (`schema.ts`) and in the editor, which must never load
 * zod (`admin-imports.test.ts`): whether a value is taken from the data, and whether a text is written in both
 * languages. Plain functions over the stored JSON.
 */

/** A value taken from the list item or the site: `{ "bind": "name" }`. */
interface BindValue {
  bind: string;
}

/** Whether a prop value is a bind rather than a value of its own. */
export function isBind(value: unknown): value is BindValue {
  return typeof value === "object" && value !== null && "bind" in value;
}

/**
 * Whether a text says something in every language the site shows (an unresolved bind counts: its data says it).
 * `requireEnglish` is off for a Greek-only site (`identity.englishEnabled`): its English half is never shown.
 */
export function textIsFilled(value: string | { el: string; en: string } | BindValue | undefined, requireEnglish = true): boolean {
  if (value === undefined) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (isBind(value)) return true;
  const greekWritten = value.el.trim() !== "";
  if (!requireEnglish) return greekWritten;
  return greekWritten && value.en.trim() !== "";
}
