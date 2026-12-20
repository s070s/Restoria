import assert from "node:assert/strict";
import { test } from "node:test";
import { editorLabels, sectionPropLabels } from "@/lib/editor-labels.el";
import type { SpecMap } from "@/lib/field-spec";
import { specLabelMap } from "@/lib/field-specs";

/**
 * Section prop labels have one source (plan 34, DESIGN §3.4): `sectionPropLabels` (type → path) is derived from
 * the field specs alone, and `editorLabels` carries the same labels flattened into
 * `sections.<type>.<path>` keys — the two exports can no longer drift apart.
 */

test("every sections.* label the editor looks up is the one sectionPropLabels documents, and back", () => {
  for (const [type, props] of Object.entries(sectionPropLabels)) {
    for (const [path, label] of Object.entries(props)) {
      assert.deepEqual(editorLabels[`sections.${type}.${path}`], label, `${type}.${path}`);
    }
  }
  for (const [key, label] of Object.entries(editorLabels)) {
    if (!key.startsWith("sections.")) continue;
    const type = Object.keys(sectionPropLabels).find((candidate) => key.startsWith(`sections.${candidate}.`));
    assert.ok(type, `${key}: a sections.* label of no known type`);
    assert.deepEqual(sectionPropLabels[type][key.slice(`sections.${type}.`.length)], label, key);
  }
});

test("specLabelMap: the variant, top-level fields and list/object sub-fields, positions never a segment", () => {
  const specs: SpecMap = {
    demo: {
      type: "demo",
      variant: {
        name: "layout",
        label: "Διάταξη",
        description: "Πώς εμφανίζεται.",
        options: [{ value: "a", label: "Α", schematic: [] }],
        default: "a",
      },
      fields: [
        { name: "title", kind: "text", localized: true, label: "Τίτλος", description: "Ο τίτλος." },
        {
          name: "items",
          kind: "list",
          label: "Στοιχεία",
          description: "Η λίστα.",
          itemLabel: "στοιχείο",
          newItem: {},
          fields: [{ name: "q", kind: "text", localized: true, label: "Ερώτηση", description: "Η ερώτηση." }],
        },
        {
          name: "cta",
          kind: "object",
          label: "Κουμπί",
          description: "Το κουμπί.",
          fields: [{ name: "href", kind: "text", localized: false, label: "Σύνδεσμος", description: "Πού οδηγεί." }],
        },
        { name: "unlabelled", kind: "toggle", default: false },
      ],
      defaults: {},
    },
    empty: { type: "empty", fields: [], defaults: {} },
  };
  assert.deepEqual(specLabelMap(specs), {
    demo: {
      layout: { label: "Διάταξη", description: "Πώς εμφανίζεται." },
      title: { label: "Τίτλος", description: "Ο τίτλος." },
      items: { label: "Στοιχεία", description: "Η λίστα." },
      "items.q": { label: "Ερώτηση", description: "Η ερώτηση." },
      cta: { label: "Κουμπί", description: "Το κουμπί." },
      "cta.href": { label: "Σύνδεσμος", description: "Πού οδηγεί." },
    },
  });
});

test("the owner reads full descriptions and one spelling: no section prop is described by its file path alone, «πορτρέτο» throughout", () => {
  for (const [key, { label, description }] of Object.entries(editorLabels)) {
    assert.doesNotMatch(label + " " + description, /ορτραίτ/i, `${key}: spelled «πορτρέτο» everywhere else`);
    if (key.startsWith("sections.")) {
      assert.doesNotMatch(description, /^Διαδρομή αρχείου/, `${key}: say what the file is for, not only where it lives`);
    }
  }
  for (const path of ["about-doctor.portrait", "doctor-hero.portrait"]) {
    assert.match(editorLabels[`sections.${path}`].description, /^Η φωτογραφία του ιατρού/, path);
  }
});
