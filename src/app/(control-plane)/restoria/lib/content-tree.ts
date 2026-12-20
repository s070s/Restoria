/** Reading and changing a content document as plain data. Pure: no imports of the editor's server code, so browser files may reach it. */
import { isRecord } from "./is-record";

export type Doc = Record<string, unknown>;

export function rec(value: unknown): Doc {
  return isRecord(value) ? value : {};
}

export function list(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

export function pagesOf(content: Doc): Doc[] {
  return list(content.pages).filter(isRecord);
}

export function sectionsOf(page: Doc): Doc[] {
  return list(page.sections).filter(isRecord);
}

export function pageBySlug(content: Doc, slug: string): Doc | undefined {
  return pagesOf(content).find((page) => page.slug === slug);
}

export function propsOf(section: Doc): Doc {
  if (!isRecord(section.props)) section.props = {};
  return section.props as Doc;
}
