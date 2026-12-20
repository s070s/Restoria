/**
 * How long a page's search-engine title and description may be before the results cut them (audit 38 PAGES-06).
 * One source: the editor's counter and warning, and the service pages' automatic description, read these.
 */
import { ui } from "@/lib/ui-text";

/** Where a title stops fitting in a search result. */
export const SEO_TITLE_MAX = 60;

/** What the engine puts between a page's topic and the site name in its `<title>` (`titleTemplate`, `src/lib/seo.ts`). */
export const TITLE_SEPARATOR = " | ";

/** The `<title>` a search result shows for a page whose own title is `topic`: `<topic> | <site name>`. */
export function fullTitle(topic: string, suffix: string): string {
  return `${topic}${TITLE_SEPARATOR}${suffix}`;
}

/** Where a snippet stops being a meta description (Google truncates around here anyway). */
export const META_DESCRIPTION_MAX = 160;

/** What the editor says under a length-limited text. `warning` is `null` while the text fits; saving is never refused. */
interface LengthNote {
  counter: string;
  warning: string | null;
}

/**
 * The live counter and, past `max` characters, the warning. Counts code points, as a reader counts letters.
 * With a `suffix` (the site name the engine adds to this page's title) the full title is counted, because the
 * search result cuts that one; an empty text stays at 0, as the page then takes a title of its own making.
 */
export function lengthNote(text: string, max: number, suffix?: string): LengthNote {
  const counted = suffix && text.trim() !== "" ? fullTitle(text, suffix) : text;
  const count = [...counted].length;
  if (!suffix) return plainNote(count, max);
  const counter = ui("{count} από {max} χαρακτήρες, μαζί με το «{ending}»", { count, max, ending: fullTitle("", suffix).trim() });
  if (count <= max) return { counter, warning: null };
  return {
    counter,
    warning: ui("Πολύ μεγάλος τίτλος: οι μηχανές αναζήτησης θα τον κόψουν. Κρατήστε τον έως {max} χαρακτήρες, μαζί με το όνομα του ιστότοπου.", { max }),
  };
}

function plainNote(count: number, max: number): LengthNote {
  const counter = ui("{count} από {max} χαρακτήρες", { count, max });
  if (count <= max) return { counter, warning: null };
  return {
    counter,
    warning: ui("Πολύ μεγάλο κείμενο: οι μηχανές αναζήτησης θα το κόψουν. Κρατήστε το έως {max} χαρακτήρες.", { max }),
  };
}
