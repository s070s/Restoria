/**
 * The page-dates ledger on disk (`content/page-dates.json`, page-dates.ts): read by the build's sitemap, read and
 * written by the editor's publish. A missing, unreadable or foreign file is no ledger (`null`), never an error: a
 * site without one simply has a sitemap without `<lastmod>`.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { PAGE_DATES_PATH, parsePageDates, serializePageDates, type PageDates } from "@/lib/page-dates";

/** The ledger in the repository at `root`, or `null`. */
export function readPageDatesFile(root: string): PageDates | null {
  const file = join(root, PAGE_DATES_PATH);
  if (!existsSync(file)) return null;
  try {
    return parsePageDates(JSON.parse(readFileSync(file, "utf8")));
  } catch {
    return null;
  }
}

/** Writes `ledger` into the repository at `root`; whether the file changed (an unchanged ledger leaves it as it is). */
export function writePageDatesFile(root: string, ledger: PageDates): boolean {
  const file = join(root, PAGE_DATES_PATH);
  const text = serializePageDates(ledger);
  if (existsSync(file) && readFileSync(file, "utf8").replace(/\r\n/g, "\n") === text) return false;
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, text);
  return true;
}
