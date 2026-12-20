/**
 * The request bodies of the component library's routes (`api/library/**`, `api/sites/[slug]/components`), checked
 * before anything is read or written: a refused field is `invalid_request` 400, in Greek.
 */
import { SLUG_PATTERN } from "@/lib/slug";
import { ui } from "@/lib/ui-text";
import { isRecord } from "./is-record";
import { SiteError } from "./site-error";

const BAD_REQUEST = "Το αίτημα δεν είναι έγκυρο. Ανανεώστε τη σελίδα και δοκιμάστε ξανά.";

/** The refusal of a body or field that is not what the route takes. */
export function badRequest(): SiteError {
  return new SiteError("invalid_request", 400, ui(BAD_REQUEST));
}

interface IfMatch {
  siteId: string;
  revision: number;
}

/** A body as a record, else 400. */
export function bodyRecord(body: unknown): Record<string, unknown> {
  if (!isRecord(body)) throw badRequest();
  return body;
}

/** A required non-empty string field, else 400. */
export function textField(body: Record<string, unknown>, name: string): string {
  const value = body[name];
  if (typeof value !== "string" || value.trim() === "") throw badRequest();
  return value;
}

/** An optional non-empty string field (absent or `null` → undefined), else 400. */
export function optionalTextField(body: Record<string, unknown>, name: string): string | undefined {
  if (body[name] === undefined || body[name] === null) return undefined;
  return textField(body, name);
}

/** An optional version number (a whole number ≥ 1), from a body field or a query value, else 400. */
export function optionalVersion(value: unknown): number | undefined {
  if (value === undefined || value === null || value === "") return undefined;
  const number = typeof value === "string" ? Number(value) : value;
  if (typeof number !== "number" || !Number.isInteger(number) || number < 1) throw badRequest();
  return number;
}

/** The `ifMatch: {siteId, revision}` the editor sends (the document it saw), else 400; optional when allowed. */
export function ifMatchField(body: Record<string, unknown>, required: true): IfMatch;
export function ifMatchField(body: Record<string, unknown>, required: false): IfMatch | undefined;
export function ifMatchField(body: Record<string, unknown>, required: boolean): IfMatch | undefined {
  const value = body.ifMatch;
  if (value === undefined && !required) return undefined;
  if (!isRecord(value) || typeof value.siteId !== "string" || value.siteId === "") throw badRequest();
  if (typeof value.revision !== "number" || !Number.isInteger(value.revision) || value.revision < 0) throw badRequest();
  return { siteId: value.siteId, revision: value.revision };
}

/** The most site folder names one «Ενημέρωση όλων» request may name. */
export const MAX_UPDATE_SLUGS = 500;

/** An optional list of site folder names (each a valid slug, at most `MAX_UPDATE_SLUGS`), else 400. */
export function optionalSlugList(body: Record<string, unknown>, name: string): string[] | undefined {
  const value = body[name];
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.length > MAX_UPDATE_SLUGS) throw badRequest();
  if (!value.every((item) => typeof item === "string" && SLUG_PATTERN.test(item))) throw badRequest();
  return value;
}
