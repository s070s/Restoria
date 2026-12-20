import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { test } from "node:test";
import { fileURLToPath } from "node:url";
import { MANUALS } from "@/lib/docs-map";
import type { SpecMap } from "@/lib/field-spec";
import { walkFields } from "@/lib/field-spec-helpers";
import { FIELD_SPECS } from "@/lib/field-specs";
import { renderSectionDocs } from "@/lib/section-docs";

/*
 * `docs/developer/SECTION-PROPS.md` is generated from the field specs (plan 34): a spec change without a regenerated
 * doc fails here. Line endings are compared as `\n` — a Windows checkout with core.autocrlf has CRLF.
 */

const DOC = join(fileURLToPath(new URL(".", import.meta.url)), "..", "..", MANUALS.sectionProps);

test("docs/developer/SECTION-PROPS.md is exactly what gen-section-docs writes from the specs", () => {
  const onDisk = readFileSync(DOC, "utf8").replace(/\r\n/g, "\n");
  assert.ok(
    onDisk === renderSectionDocs(),
    "docs/developer/SECTION-PROPS.md is out of date: run `npx tsx scripts/gen-section-docs.mjs` and commit the result",
  );
});

test("the doc lists every spec'd type with every prop path, label, variant option and its insert props", () => {
  const doc = renderSectionDocs();
  for (const [type, spec] of Object.entries(FIELD_SPECS)) {
    assert.ok(doc.includes(`### \`${type}\``), type);
    for (const { field, path } of walkFields(spec.fields)) {
      assert.ok(doc.includes(`| \`${path}\` | ${field.label} |`), `${type}.${path}`);
    }
    for (const option of spec.variant?.options ?? []) assert.ok(doc.includes(`| \`${option.value}\``), `${type} ${option.value}`);
    assert.ok(doc.includes(JSON.stringify(spec.defaults, null, 2)), `${type}: insert props`);
  }
});

test("the doc's format: one-line cells with pipes escaped, sub-fields as list.sub, visibility and defaults spelled out, types sorted", () => {
  const specs: SpecMap = {
    zeta: { type: "zeta", fields: [], defaults: {}, pickerRequires: "calcom", data: { note: "Σημείωση.", source: "contact" } },
    alpha: {
      type: "alpha",
      variant: {
        name: "layout",
        label: "Διάταξη",
        description: "Α | Β",
        default: "a",
        options: [
          { value: "a", label: "Α", schematic: [] },
          { value: "b", label: "Β", schematic: [] },
        ],
      },
      fields: [
        { name: "size", kind: "number", min: 1, max: 5, default: 2, group: "style", showIf: { variants: ["b"] }, label: "Μέγεθος", description: "Γραμμή 1\nγραμμή 2" },
        { name: "old", kind: "text", localized: true, showIf: { stored: true }, label: "Παλιό", description: "Παλιό πεδίο." },
        {
          name: "items",
          kind: "list",
          itemLabel: "στοιχείο",
          max: 4,
          bulkMedia: "img",
          newItem: {},
          label: "Στοιχεία",
          description: "Η λίστα.",
          fields: [{ name: "img", kind: "media", label: "Εικόνα", description: "Η εικόνα." }],
        },
      ],
      defaults: { items: [] },
    },
  };
  const doc = renderSectionDocs(specs);
  assert.ok(doc.indexOf("### `alpha`") < doc.indexOf("### `zeta`"), "sorted by type");
  assert.ok(doc.includes("Variant `layout` — Διάταξη: Α \\| Β"));
  assert.ok(doc.includes("| `a` (default) | Α |"));
  assert.ok(doc.includes("| `size` | Μέγεθος | whole number 1–5, empty = default | style | layout: `b` | 2 | Γραμμή 1 γραμμή 2 |"));
  assert.ok(doc.includes("| `old` | Παλιό | bilingual text | content | only while stored (legacy) | — | Παλιό πεδίο. |"));
  assert.ok(doc.includes("| `items.img` | Εικόνα | image (content/media) | — | always | — | Η εικόνα. |"));
  assert.ok(doc.includes("list of «στοιχείο» (max 4, multi-image picker fills `img`)"));
  assert.ok(doc.includes("Data: Σημείωση. (edited in the Site tab: `contact`)"));
  assert.ok(doc.includes("Offered by the picker only when Cal.com booking is set up."));
  assert.ok(doc.includes("No fields: the section reads no props."));
  assert.ok(doc.endsWith("\n") && !doc.includes("\r"), "\\n line endings, one final newline");
});

test("a frame media field documents its stored key", () => {
  const specs: SpecMap = {
    beta: {
      type: "beta",
      fields: [
        { name: "portrait", kind: "media", frame: "photo", label: "Πορτρέτο", description: "Η φωτογραφία." },
        { name: "cover", kind: "media", label: "Εξώφυλλο", description: "Το εξώφυλλο." },
      ],
      defaults: {},
    },
  };
  const doc = renderSectionDocs(specs);
  assert.ok(doc.includes("| `portrait` | Πορτρέτο | image (content/media), with a frame choice that also stores `portraitFrame` |"));
  assert.ok(doc.includes("| `cover` | Εξώφυλλο | image (content/media) |"));
});
