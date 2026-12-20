/**
 * The xml codec (RS-QUICKSTART-FILE, plan §4.1): `<quickstart kind version locales labels>` with one `<field key>` per
 * field; a field with two languages holds `<el>` and `<en>`, the others hold their text. The label, help and example
 * are attributes for the person editing. Reading goes only through `parseXmlSafe` (no DOCTYPE, no entities, capped
 * depth); writing escapes with the same module.
 */
import { decodeText } from "./quickstart-text-decode";
import { placedRows, rowText } from "./quickstart-layout";
import { currentLanguage, failedRead, makeProblem, say } from "./quickstart-model";
import { escapeXml, parseXmlSafe, textOf } from "./quickstart-xml-safe";
import { QUICKSTART_LIMITS, type QuickstartCodec, type QuickstartLayout, type RawEntry, type RawRead, type SiteLocale, type XmlNode } from "./quickstart-types";

type Element = Extract<XmlNode, { kind: "element" }>;

const isElement = (node: XmlNode): node is Element => node.kind === "element";

function writeXml(layout: QuickstartLayout): string {
  const { header } = layout;
  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    `<quickstart kind="${escapeXml(header.kind)}" version="${header.templateVersion}" locales="${escapeXml(header.locales.join(","))}" labels="${escapeXml(header.labels)}">`,
    // The instructions as comments (a comment may not hold two hyphens in a row).
    ...layout.instructions.map((line) => `  <!-- ${line.replace(/-+/g, "-")} -->`),
  ];
  for (const { row } of placedRows(layout)) {
    const attributes = [`key="${escapeXml(row.key)}"`, `label="${escapeXml(row.label)}"`];
    if (row.required) attributes.push('required="true"');
    if (row.help) attributes.push(`help="${escapeXml(row.help)}"`);
    if (row.example) attributes.push(`example="${escapeXml(row.example)}"`);
    const translated = row.values.some((value) => value.locale !== null);
    if (translated) {
      lines.push(`  <field ${attributes.join(" ")}>`, `    <el>${escapeXml(rowText(row, "el"))}</el>`, `    <en>${escapeXml(rowText(row, "en"))}</en>`, "  </field>");
    } else {
      lines.push(`  <field ${attributes.join(" ")}>${escapeXml(rowText(row, "el"))}</field>`);
    }
  }
  lines.push("</quickstart>");
  return `${lines.join("\n")}\n`;
}

export const xmlCodec: QuickstartCodec = {
  format: "xml",
  async write(layout) {
    return new TextEncoder().encode(writeXml(layout));
  },
  async read(bytes, context): Promise<RawRead> {
    const language = currentLanguage();
    const decoded = decodeText(bytes, "xml", language);
    if (decoded.refused) return failedRead(decoded.problems);
    const nodes = parseXmlSafe(decoded.text, { format: "xml", deadline: context.deadline });
    const root = nodes.filter(isElement).find((node) => node.name === "quickstart");
    if (!root) {
      const problem = makeProblem(language, "bad_syntax", "refusal", say(language, "Το αρχείο XML δεν έχει στοιχείο «quickstart»."), { location: { format: "xml" } });
      return failedRead([...decoded.problems, problem]);
    }
    const entries: RawEntry[] = [];
    const headerAttributes: readonly (readonly [string, string])[] = [["kind", "_kind"], ["version", "_templateVersion"], ["locales", "_locales"], ["labels", "_labels"]];
    for (const [attribute, key] of headerAttributes) {
      if (root.attributes[attribute] !== undefined) entries.push({ key, locale: null, text: root.attributes[attribute], location: { format: "xml", path: `quickstart/@${attribute}` } });
    }
    const fields = root.children.filter(isElement).filter((node) => node.name === "field");
    if (fields.length > QUICKSTART_LIMITS.maxRows) {
      const problem = makeProblem(language, "too_many_rows", "refusal", say(language, "Το αρχείο έχει πάνω από {rows} γραμμές ή {columns} στήλες.", { rows: QUICKSTART_LIMITS.maxRows, columns: QUICKSTART_LIMITS.maxColumns }), { location: { format: "xml" } });
      return failedRead([...decoded.problems, problem]);
    }
    fields.forEach((field, index) => {
      const key = (field.attributes.key ?? "").trim();
      if (key === "") return;
      const location = { format: "xml" as const, path: `quickstart/field[${key}]`, row: index + 1 };
      // Every <el> and <en> is an entry, a repeated one too: the model refuses the duplicate.
      const languages = field.children.filter(isElement).filter((child) => child.name === "el" || child.name === "en");
      if (languages.length === 0) {
        entries.push({ key, locale: null, text: textOf(field), location });
        return;
      }
      for (const child of languages) entries.push({ key, locale: child.name as SiteLocale, text: textOf(child), location });
    });
    if (entries.length > QUICKSTART_LIMITS.maxRows) {
      const problem = makeProblem(language, "too_many_rows", "refusal", say(language, "Το αρχείο έχει πάνω από {rows} γραμμές ή {columns} στήλες.", { rows: QUICKSTART_LIMITS.maxRows, columns: QUICKSTART_LIMITS.maxColumns }), { location: { format: "xml" } });
      return failedRead([...decoded.problems, problem]);
    }
    return { entries, photos: [], problems: decoded.problems };
  },
};
