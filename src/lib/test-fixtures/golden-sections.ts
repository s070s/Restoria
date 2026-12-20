import { readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { ResolvedSection } from "@/lib/content-resolve";
import { createReaders, type Readers } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import type { Locale } from "@/lib/types";

/* The golden pages the parts-equivalence tests draw sections from (shared by the wave C and wave D part 2 tests). */

const HERE = fileURLToPath(new URL(".", import.meta.url));
const GOLDEN_DIR = join(HERE, "golden");
export const DOCTOR_PATH = join(HERE, "..", "..", "..", "content", "examples", "doctor.content.json");
const DOCUMENTS = [
  { name: "doctor", path: DOCTOR_PATH },
  { name: "coverage", path: join(GOLDEN_DIR, "coverage.content.json") },
] as const;
export const LOCALES: readonly Locale[] = ["el", "en"];
const FIXED_NOW = Date.UTC(2026, 8, 29, 12, 0, 0);

export function readersOf(path: string): Readers {
  const content = parseContent(JSON.parse(readFileSync(path, "utf8")));
  return createReaders(content, { assertSample: false, generatedMediaDimensions: {}, mediaIndex: {}, now: () => FIXED_NOW });
}

/** One drawn section of a golden page: what the registry hands its component, and where it sits. */
export interface GoldenSection {
  section: ResolvedSection;
  as: "h1" | "h2";
  locale: Locale;
  readers: Readers;
  where: string;
  golden: string;
}

/** Every section of `type` on the golden pages, in both languages. */
export function goldenSections(type: string): GoldenSection[] {
  const found: GoldenSection[] = [];
  for (const doc of DOCUMENTS) {
    const readers = readersOf(doc.path);
    for (const { slug } of readers.content.pages) {
      for (const locale of LOCALES) {
        const sections = readers.getPage(slug, locale)?.sections ?? [];
        sections.forEach((section, position) => {
          if (section.type !== type) return;
          const golden = readFileSync(join(GOLDEN_DIR, `${doc.name}-${slug}-${locale}.html`), "utf8");
          found.push({ section, as: position === 0 ? "h1" : "h2", locale, readers, where: `${doc.name}/${slug}/${locale} section ${position}`, golden });
        });
      }
    }
  }
  return found;
}
