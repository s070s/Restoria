/**
 * A new site starts hidden from search engines (plan 40 A21): `identity.noindex: true`, written out in its
 * document. The schema's default stays `false` — a site made before the field existed, with no key, is already
 * live and must stay as it is — so a new site never leaves the flag to it. Every way to make one ends in a document
 * that says `true`: the seeds (`site-seeds.ts`), a client preset, the intake import (`content-seed.ts`), a copy of
 * another site (`createSite`'s `duplicate`, and «Αποθήκευση ως νέος ιστότοπος…») — a copy of a launched site would
 * otherwise be a second, indexable site with the same text. The pre-publish check says so while it stays hidden
 * (`hidden_from_search`), and the launch flips it by hand (docs/developer/RUNBOOK/ §1).
 *
 * Pure and client-safe: `site-editor.tsx` calls it on the document a copy is saved with.
 */

/** A plain object (not an array, not `null`). */
function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

/**
 * `document` with `identity.noindex` set to `true`; anything that is no document (no `identity` object) comes back
 * as it is, so a refusal of such a value stays the save's own.
 */
export function startHidden<T>(document: T): T {
  if (!isPlainObject(document) || !isPlainObject(document.identity)) return document;
  return { ...document, identity: { ...document.identity, noindex: true } } as T;
}
