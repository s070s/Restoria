/**
 * The toml codec (RS-QUICKSTART-FILE, plan §4.1): one table per group (`[doctor]`, `[contact]`), a repeated item is an
 * array of tables (`[[services]]`, `[[services.faq]]`), a field with two languages is `{ el = "…", en = "…" }`, and the
 * label and help of each key are `#` comments above it. `smol-toml` reads; the writer is our own so the comments stay.
 */
import { parse } from "smol-toml";
import { decodeText } from "./quickstart-text-decode";
import { entriesFromTree, type Tree } from "./quickstart-nested";
import { placedRows, rowText } from "./quickstart-layout";
import { currentLanguage, failedRead, makeProblem, say } from "./quickstart-model";
import type { LayoutRow, QuickstartCodec, QuickstartLayout, RawRead } from "./quickstart-types";

/** A TOML basic string: quotes, backslashes and control characters escaped, everything else (Greek) as it is. */
function quoted(text: string): string {
  const escaped = text.replace(/[\\"\u0000-\u001f\u007f]/g, (character) => {
    const named: Record<string, string> = { "\\": "\\\\", '"': '\\"', "\n": "\\n", "\t": "\\t", "\r": "\\r", "\b": "\\b", "\f": "\\f" };
    return named[character] ?? `\\u${character.charCodeAt(0).toString(16).padStart(4, "0")}`;
  });
  return `"${escaped}"`;
}

function valueOf(row: LayoutRow): string {
  const translated = row.values.some((value) => value.locale !== null);
  return translated ? `{ el = ${quoted(rowText(row, "el"))}, en = ${quoted(rowText(row, "en"))} }` : quoted(rowText(row, "el"));
}

type Leaf = { name: string; value: string; note: string };
/** `order` keeps the tables and arrays of tables in the order the groups come in, so the design choices end the file. */
type Node = { leaves: Leaf[]; children: Map<string, Node>; tables: Map<string, Node[]>; lists: Map<string, Leaf[]>; order: { kind: "child" | "tables"; name: string }[] };

const newNode = (): Node => ({ leaves: [], children: new Map(), tables: new Map(), lists: new Map(), order: [] });
const isItemNumber = (part: string | undefined): boolean => part !== undefined && /^[1-9][0-9]{0,2}$/.test(part);

function noteOf(row: LayoutRow, layout: QuickstartLayout): string {
  const example = row.example ? `${layout.columns.example.replace(/\s*\[\w+\]\s*$/, "")}: ${row.example.replace(/\n/g, " ")}` : "";
  return [row.label + (row.required ? " *" : ""), row.help, example].filter(Boolean).join(" — ");
}

/** Walks the dotted key `parts` down from `root`, making the children, tables and lists on the way, and files `leaf` where the key ends. */
function placeLeaf(root: Node, parts: string[], leaf: Leaf): void {
  let node = root;
  for (let at = 0; at < parts.length; at += 1) {
    const part = parts[at];
    const next = parts[at + 1];
    if (next === undefined) {
      node.leaves.push(leaf);
      break;
    }
    if (isItemNumber(next)) {
      if (at + 2 >= parts.length) {
        // A repeat of one value (`about.expertise.2`): an array of values.
        const list = node.lists.get(part) ?? [];
        list[Number(next) - 1] = { ...leaf, name: part };
        node.lists.set(part, list);
        break;
      }
      if (!node.tables.has(part)) node.order.push({ kind: "tables", name: part });
      const items = node.tables.get(part) ?? [];
      items[Number(next) - 1] ??= newNode();
      node.tables.set(part, items);
      node = items[Number(next) - 1];
      at += 1;
      continue;
    }
    if (!node.children.has(part)) node.order.push({ kind: "child", name: part });
    const child = node.children.get(part) ?? newNode();
    node.children.set(part, child);
    node = child;
  }
}

function treeOfRows(layout: QuickstartLayout): Node {
  const root = newNode();
  for (const { row } of placedRows(layout)) {
    const parts = row.key.split(".");
    placeLeaf(root, parts, { name: parts[parts.length - 1], value: valueOf(row), note: noteOf(row, layout) });
  }
  return root;
}

function emitNode(node: Node, path: string, lines: string[]): void {
  for (const leaf of node.leaves) lines.push(`# ${leaf.note}`, `${leaf.name} = ${leaf.value}`);
  for (const [name, list] of node.lists) {
    lines.push(`# ${list[0]?.note ?? name}`, `${name} = [`, ...list.map((item) => `  ${item.value},`), "]");
  }
  for (const { kind, name } of node.order) {
    if (kind === "child") {
      lines.push("", `[${path}${name}]`);
      emitNode(node.children.get(name)!, `${path}${name}.`, lines);
      continue;
    }
    for (const item of node.tables.get(name)!) {
      lines.push("", `[[${path}${name}]]`);
      emitNode(item, `${path}${name}.`, lines);
    }
  }
}

function writeToml(layout: QuickstartLayout): string {
  const { header } = layout;
  const lines = [
    `# ${layout.title}`,
    ...layout.instructions.map((line) => `# ${line}`),
    "",
    `kind = ${quoted(header.kind)}`,
    `templateVersion = ${header.templateVersion}`,
    `locales = [${header.locales.map(quoted).join(", ")}]`,
    `labels = ${quoted(header.labels)}`,
  ];
  emitNode(treeOfRows(layout), "", lines);
  return `${lines.join("\n")}\n`;
}

export const tomlCodec: QuickstartCodec = {
  format: "toml",
  async write(layout) {
    return new TextEncoder().encode(writeToml(layout));
  },
  async read(bytes, context): Promise<RawRead> {
    const language = currentLanguage();
    const decoded = decodeText(bytes, "toml", language);
    if (decoded.refused) return failedRead(decoded.problems);
    let parsed: Tree;
    try {
      parsed = parse(decoded.text);
    } catch (error) {
      const line = typeof (error as { line?: number }).line === "number" ? (error as { line: number }).line : undefined;
      const problem = makeProblem(language, "bad_syntax", "refusal", say(language, "Το αρχείο TOML δεν είναι έγκυρο."), { location: { format: "toml", ...(line ? { line } : {}) } });
      return failedRead([...decoded.problems, problem]);
    }
    const { entries, problem } = entriesFromTree(parsed, "toml", undefined, context.deadline);
    return problem ? failedRead([...decoded.problems, problem]) : { entries, photos: [], problems: decoded.problems };
  },
};
