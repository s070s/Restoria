/**
 * Whether a path of a site document lies in a section prop that the section's current layout hides (AUD-06-d-001).
 * A hidden prop keeps its value in the document, but the editor draws no field for it, so a check that lists it
 * would send the Owner to a field that does not exist. Switching the layout later shows the prop, and the next
 * check lists it again.
 */
import { specFor } from "./field-specs";
import { asBag, isFieldShown, variantOf } from "./field-spec-helpers";

/** The position of the prop name in `pages.<p>.sections.<s>.props.<name>`. */
const PROP_NAME_INDEX = 5;

/** The section a path lies in (`pages.<p>.sections.<s>`), or `undefined` when the path is not inside a section's props. */
function sectionOfPath(content: unknown, path: readonly (string | number)[]): Record<string, unknown> | undefined {
  if (path.length <= PROP_NAME_INDEX) return undefined;
  if (path[0] !== "pages" || path[2] !== "sections" || path[4] !== "props") return undefined;
  const pages = asBag(content).pages;
  const page = Array.isArray(pages) ? pages[Number(path[1])] : undefined;
  const sections = asBag(page).sections;
  const section = Array.isArray(sections) ? sections[Number(path[3])] : undefined;
  return asBag(section);
}

export function isHiddenSectionField(content: unknown, path: readonly (string | number)[]): boolean {
  const section = sectionOfPath(content, path);
  if (section === undefined || typeof section.type !== "string") return false;
  const spec = specFor(section.type);
  const field = spec?.fields.find((candidate) => candidate.name === path[PROP_NAME_INDEX]);
  if (!spec || !field) return false;
  const props = asBag(section.props);
  return !isFieldShown(field, props, variantOf(spec, props));
}
