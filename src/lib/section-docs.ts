/**
 * `docs/developer/SECTION-PROPS.md`, rendered from the field specs (plan 34, DESIGN §2.3/§5.3): every section prop the
 * editor edits, with its Greek label, widget, group, visibility, default and description, each type's
 * variants, and the props a section inserted from the picker starts with. `scripts/gen-section-docs.mjs`
 * writes it; `section-docs.test.ts` fails when the file and the specs differ. Always `\n` line endings — the
 * script converts to the file's existing ones and the test normalises `\r\n` on read.
 */
import type { FieldSpec, SectionSpec, SpecMap } from "./field-spec";
import { walkFields } from "./field-spec-helpers";
import { FIELD_SPECS } from "./field-specs/index";
import { frameKey } from "./image-frame";
import { PARTS_SECTION_TYPE } from "./parts/tokens";
import { SECTION_CATEGORIES, SECTION_TYPES } from "./section-types";

/** A table cell: one line, pipes escaped. */
function cell(text: string): string {
  return text.replace(/\s*\n\s*/g, " ").replace(/\|/g, "\\|");
}

const code = (text: string) => `\`${text}\``;

/** The widget a field is drawn with, in words. */
function widget(field: FieldSpec): string {
  switch (field.kind) {
    case "text":
      if (field.localized) {
        const kind = field.rich ? "bilingual rich text" : field.multiline ? "bilingual paragraph" : "bilingual text";
        return field.inline === false ? `${kind}, not edited in the preview` : kind;
      }
      return `text${field.input && field.input !== "text" ? ` (${field.input})` : ""}${field.nullable ? ", empty = null" : ""}`;
    case "number":
      return `whole number ${field.min}–${field.max}, ${field.required ? "empty = not set" : "empty = default"}`;
    case "choice":
      return `choice: ${field.options.map((option) => code(option.value)).join(" · ")}`;
    case "choice-list":
      return `checkboxes: ${field.options.map((option) => code(option.value) + (option.verticals ? ` (${option.verticals.join(", ")} sites)` : "")).join(" · ")}`;
    case "toggle":
      return "on/off";
    case "media":
      if (field.blur) return `image (content/media), with a blur choice that also stores ${code(field.blur.sourceField)} and ${code(field.blur.levelField)}`;
      return [
        field.frame ? `image (content/media), with a frame choice that also stores ${code(frameKey(field.name))}` : "image (content/media)",
        ...(field.video ? [`also takes a video (${code(field.video.field)})`] : []),
      ].join("; ");
    case "list": {
      const extras = [
        field.max !== undefined ? `max ${field.max}` : null,
        field.bulkMedia !== undefined ? `multi-image picker fills ${code(field.bulkMedia)}` : null,
      ].filter((extra): extra is string => extra !== null);
      return `list of «${field.itemLabel}»${extras.length > 0 ? ` (${extras.join(", ")})` : ""}`;
    }
    case "string-list":
      return `${field.localized ? "list of bilingual texts" : "list of texts"} «${field.itemLabel}»`;
    case "object":
      return "group of fields";
    case "form-id":
      return "form (an id from «Φόρμες»)";
    case "animation":
      return "entrance animation (an `animation` object with an `enter` group only, plus `stillOn` and `reducedMotion`)";
  }
}

/** A field's own default, where it has one. */
function fieldDefault(field: FieldSpec): string {
  switch (field.kind) {
    case "number":
      // A `required` number has no default on the site: the form only suggests one.
      return field.required ? `— (suggested: ${field.default})` : String(field.default);
    case "choice":
      return code(field.default);
    case "toggle":
      return field.default ? "on" : "off";
    default:
      return "—";
  }
}

function shownWhen(field: FieldSpec, variantName: string | undefined): string {
  const rule = field.showIf;
  let when = "always";
  if (rule && "stored" in rule) when = "only while stored (legacy)";
  else if (rule && "prop" in rule) when = `${code(rule.prop)}: ${rule.values.map(code).join(", ")}`;
  else if (rule) when = `${variantName ?? "variant"}: ${rule.variants.map(code).join(", ")}`;
  const notes: string[] = [];
  // A field of one vertical's sites (`fieldsForVertical`): elsewhere it shows only while something is stored for it.
  if (field.verticals) notes.push(`${field.verticals.join(", ")} sites (elsewhere only while stored)`);
  if (notes.length === 0) return when;
  return when === "always" ? notes.join("; ") : [when, ...notes].join("; ");
}

function sectionBlock(type: string, spec: SectionSpec): string[] {
  const info = SECTION_TYPES.find((candidate) => candidate.type === type);
  const lines = [`### ${code(type)}${info ? ` — ${info.label}` : ""}`, ""];
  if (info) {
    const category = SECTION_CATEGORIES.find((candidate) => candidate.id === info.category)?.label ?? info.category;
    const verticals = info.verticals === "all" ? "all" : info.verticals.join(", ");
    lines.push(`Picker tab: ${category} · Verticals: ${verticals}`, "");
  }
  if (spec.data) lines.push(`Data: ${spec.data.note} (edited in the Site tab: ${code(spec.data.source)})`, "");
  if (spec.pickerRequires === "calcom") lines.push("Offered by the picker only when Cal.com booking is set up.", "");
  const variant = spec.variant;
  if (variant) {
    lines.push(
      `Variant ${code(variant.name)} — ${variant.label}: ${cell(variant.more === undefined ? variant.description : `${variant.description} ${variant.more}`)}`,
      "",
      "| Value | Label |",
      "|---|---|",
      ...variant.options.map(
        (option) => `| ${code(option.value)}${option.value === variant.default ? " (default)" : ""} | ${cell(option.label)} |`,
      ),
      "",
    );
  }
  if (spec.fields.length > 0) {
    lines.push("| Prop | Label | Widget | Group | Shown | Default | Description |", "|---|---|---|---|---|---|---|");
    for (const { field, path, depth } of walkFields(spec.fields)) {
      const group = depth === 0 ? (field.group ?? "content") : "—";
      lines.push(
        `| ${code(path)} | ${cell(field.label ?? "")} | ${cell(widget(field))} | ${group} | ${cell(shownWhen(field, variant?.name))} | ${fieldDefault(field)} | ${cell(field.description ?? "")} |`,
      );
    }
    lines.push("");
  } else if (type === PARTS_SECTION_TYPE) {
    lines.push("No fields of its own: its props are one part tree (`docs/developer/CONTENT-SCHEMA/`, «Σύνθεση»).", "");
  } else if (!variant) {
    lines.push("No fields: the section reads no props.", "");
  }
  lines.push(
    variant
      ? `A section inserted from the picker starts with these props (a variant other than ${code(variant.default)} adds its keyword):`
      : "A section inserted from the picker starts with these props:",
    "",
    "```json",
    JSON.stringify(spec.defaults, null, 2),
    "```",
    "",
  );
  return lines;
}

function specList(specs: SpecMap): string[] {
  const types = Object.keys(specs).sort();
  if (types.length === 0) return ["None yet.", ""];
  return types.flatMap((type) => sectionBlock(type, specs[type]));
}

export function renderSectionDocs(registrySpecs: SpecMap = FIELD_SPECS): string {
  const lines = [
    "# Section props",
    "",
    "> Generated from the field specs in `src/lib/field-specs/` by `npx tsx scripts/gen-section-docs.mjs`.",
    "> Do not edit this file by hand: `src/lib/section-docs.test.ts` fails when it and the specs differ.",
    "",
    "What the page editor shows for each section type (plan 34, DESIGN §3.4): every prop it edits — a",
    "sub-field of a list or group is written `list.sub` — with the Greek label and description the editor",
    "shows, the widget, the group («Περιεχόμενο» = content, «Εμφάνιση» = style), when it is shown, its",
    "default, the type's variants, and the props a section inserted from the picker starts with. Bilingual",
    "props are stored as `{el, en}`; a prop left empty renders nothing unless its description says",
    "otherwise. Section types without a field spec are not listed.",
    "",
    "## Page sections",
    "",
    ...specList(registrySpecs),
  ];
  while (lines.at(-1) === "") lines.pop();
  return `${lines.join("\n")}\n`;
}
