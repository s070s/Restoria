/**
 * The yaml codec (RS-QUICKSTART-FILE, plan §4.1): the json tree, with the label and help of each key as a comment above
 * it. Read with the core schema only: no custom tags, no merge keys, unique keys (checked in one pass), at most 50 aliases.
 */
import { Document, isMap, isScalar, LineCounter, parseDocument, visit, type Scalar, type YAMLMap } from "yaml";
import { decodeText } from "./quickstart-text-decode";
import { entriesFromTree, firstDuplicateKey, treeOf, type Tree } from "./quickstart-nested";
import { currentLanguage, failedRead, makeProblem, refusal, say } from "./quickstart-model";
import type { QuickstartCodec, QuickstartProblem, RawRead } from "./quickstart-types";

const MAX_ALIASES = 50;

/** Puts each key's note (`tree._help`) above the key as a comment, and writes every text in double quotes. */
function documentOf(tree: Tree): Document {
  const { _help: notes, _instructions: instructions, ...rest } = tree;
  const document = new Document(rest);
  visit(document, {
    Scalar(key, node) {
      if (key !== "key" && typeof node.value === "string") node.type = "QUOTE_DOUBLE";
    },
  });
  // The instructions are the first lines of the file, as comments.
  document.commentBefore = (instructions as string[]).map((line) => ` ${line}`).join("\n");
  const help = notes as Record<string, string>;
  for (const [section, prefix] of [["values", ""], ["design", "design."]] as const) {
    const map = document.get(section, true);
    if (!isMap(map)) continue;
    (map as YAMLMap).items.forEach((pair, index) => {
      const key = isScalar(pair.key) ? String(pair.key.value) : "";
      const note = help[`${prefix}${key}`];
      if (!note || !isScalar(pair.key)) return;
      (pair.key as Scalar).commentBefore = ` ${note}`;
      // A blank line between fields, none right under the section's name.
      if (index > 0) (pair.key as Scalar).spaceBefore = true;
    });
  }
  return document;
}

function lineIndex(document: Document, lines: LineCounter): Map<string, number> {
  const index = new Map<string, number>();
  const root = document.contents;
  if (!isMap(root)) return index;
  for (const item of root.items) {
    const name = isScalar(item.key) ? String(item.key.value) : "";
    if ((name !== "values" && name !== "design") || !isMap(item.value)) continue;
    for (const pair of item.value.items) {
      if (!isScalar(pair.key) || !pair.key.range) continue;
      index.set(name === "design" ? `design.${String(pair.key.value)}` : String(pair.key.value), lines.linePos(pair.key.range[0]).line);
    }
  }
  return index;
}

export const yamlCodec: QuickstartCodec = {
  format: "yaml",
  async write(layout) {
    return new TextEncoder().encode(documentOf(treeOf(layout)).toString({ lineWidth: 0 }));
  },
  async read(bytes, context): Promise<RawRead> {
    const language = currentLanguage();
    const decoded = decodeText(bytes, "yaml", language);
    if (decoded.refused) return failedRead(decoded.problems);
    const lines = new LineCounter();
    // Unique keys are checked by `firstDuplicateKey`, not by the library: its check is quadratic in the number of keys.
    const document = parseDocument(decoded.text, { schema: "core", customTags: [], merge: false, uniqueKeys: false, lineCounter: lines });
    if (document.errors.length > 0) {
      const problems: QuickstartProblem[] = document.errors.map((error) => {
        const location = { format: "yaml" as const, ...(error.linePos?.[0] ? { line: error.linePos[0].line } : {}) };
        return makeProblem(language, "bad_syntax", "refusal", say(language, "Το αρχείο YAML δεν είναι έγκυρο."), { location });
      });
      return failedRead([...decoded.problems, ...problems.slice(0, 5)]);
    }
    const duplicate = firstDuplicateKey(document, lines);
    if (duplicate) {
      return failedRead([...decoded.problems, refusal(language, "duplicate_key", say(language, "Υπάρχει δύο φορές το ίδιο κλειδί στο αρχείο."), { location: { format: "yaml", ...(duplicate.line ? { line: duplicate.line } : {}) } })]);
    }
    // A plain number or hex written without quotes keeps its text (`094012345`, `0x1F`): core-schema numbers would lose the leading 0.
    visit(document, {
      Scalar(_key, node) {
        if (node.type === "PLAIN" && node.value !== null && typeof node.value !== "string") node.value = node.source ?? String(node.value);
      },
    });
    let parsed: unknown;
    try {
      parsed = document.toJS({ maxAliasCount: MAX_ALIASES });
    } catch {
      return failedRead([...decoded.problems, refusal(language, "bad_syntax", say(language, "Το αρχείο YAML χρησιμοποιεί πάρα πολλές παραπομπές (aliases)."), { location: { format: "yaml" } })]);
    }
    const index = lineIndex(document, lines);
    const { entries, problem } = entriesFromTree(parsed, "yaml", (key) => index.get(key), context.deadline);
    return problem ? failedRead([...decoded.problems, problem]) : { entries, photos: [], problems: decoded.problems };
  },
};
