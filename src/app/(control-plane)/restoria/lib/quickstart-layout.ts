// ui-text-keep-file: the template's title, instructions and fixed words are the quickstart file's own words (Greek and English pairs shown in the file), not editor interface text
/**
 * From a bundle to the page a codec draws (RS-QUICKSTART-FILE, plan §4.5): `buildLayout` renders the catalogue and the
 * document's values into words of one language (labels, choices as words, yes/no, «Κλειστό»), grouped as the file
 * shows them. Codecs only place this text; they know nothing of the catalogue. The readers undo it (the model accepts
 * either language's word).
 */
import type { UiLanguage } from "@/lib/ui-text";
import { designOf } from "./quickstart-model";
import { QUICKSTART_CATALOGUE, repeatSlots, type RepeatSlot } from "./quickstart-catalogue";
import {
  HEADER_KEYS,
  QUICKSTART_KIND,
  TEMPLATE_VERSION,
  type CatalogueField,
  type CatalogueGroup,
  type FieldValue,
  type GroupId,
  type LayoutGroup,
  type LayoutRow,
  type LayoutSection,
  type LayoutValue,
  type QuickstartBundle,
  type QuickstartHeader,
  type QuickstartLayout,
  type SiteLocale,
} from "./quickstart-types";

type Pair = { el: string; en: string };

const TITLE: Pair = { el: "Αρχείο γρήγορης έναρξης Restoria", en: "Restoria quickstart file" };

const INSTRUCTIONS: readonly Pair[] = [
  { el: "Συμπληρώστε μόνο τις στήλες «Τιμή». Υποχρεωτικά είναι μόνο το όνομα και η ειδικότητα του ιατρού· όλα τα άλλα είναι προαιρετικά.", en: "Fill in the \"Value\" columns only. Only the doctor's name and specialty are required; everything else is optional." },
  { el: "Μην αλλάξετε τα κλειδιά (τα ονόματα σε αγκύλες [ ]) και μην προσθέτετε ή διαγράφετε γραμμές.", en: "Do not change the keys (the names in square brackets [ ]) and do not add or delete rows." },
  { el: "Το αγγλικό κείμενο είναι προαιρετικό· αν μείνει κενό, στα αγγλικά εμφανίζεται το ελληνικό.", en: "English text is optional; if it is left empty, the Greek text is shown on the English pages." },
  { el: "Για τις φωτογραφίες γράψτε το όνομα του αρχείου και στείλτε τις φωτογραφίες μαζί με το αρχείο.", en: "For photos, write the file name and send the photos together with the file." },
  { el: "Μη γράφετε ποτέ κωδικούς πρόσβασης σε αυτό το αρχείο.", en: "Never write passwords in this file." },
];

const WORDS = {
  yes: { el: "Ναι", en: "Yes" },
  no: { el: "Όχι", en: "No" },
  closed: { el: "Κλειστό", en: "Closed" },
  keyHeader: { el: "Κλειδί — μην το αλλάξετε", en: "Key — do not change" },
  item: { el: "Στοιχείο", en: "Item" },
  options: { el: "Επιλογές", en: "Choices" },
} satisfies Record<string, Pair>;

const COLUMNS = {
  key: { el: "Κλειδί — μην το αλλάξετε [key]", en: "Key — do not change [key]" },
  label: { el: "Πεδίο [label]", en: "Field [label]" },
  valueEl: { el: "Τιμή (EL) [el]", en: "Value (EL) [el]" },
  valueEn: { el: "Τιμή (EN) [en]", en: "Value (EN) [en]" },
  required: { el: "Υποχρεωτικό [required]", en: "Required [required]" },
  help: { el: "Οδηγία [help]", en: "Help [help]" },
  example: { el: "Παράδειγμα [example]", en: "Example [example]" },
} satisfies Record<string, Pair>;

const HEADER_LABELS: Record<(typeof HEADER_KEYS)[number], Pair> = {
  _kind: { el: "Είδος αρχείου", en: "File type" },
  _templateVersion: { el: "Έκδοση προτύπου", en: "Template version" },
  _locales: { el: "Γλώσσες", en: "Languages" },
  _labels: { el: "Γλώσσα ετικετών", en: "Label language" },
  _design: { el: "Επιλογές εμφάνισης", en: "Look choices" },
};

/** The words of a choice in `labels`, joined for a help text. */
function optionsHelp(entry: CatalogueField, labels: UiLanguage): string {
  const words = entry.type === "yesno" ? [WORDS.yes[labels], WORDS.no[labels]] : (entry.choices ?? []).map((choice) => choice.label[labels]);
  return words.length > 0 ? `${WORDS.options[labels]}: ${words.join(" · ")}` : "";
}

function helpOf(entry: CatalogueField, labels: UiLanguage): string {
  return [entry.help?.[labels] ?? "", entry.type === "choice" || entry.type === "yesno" ? optionsHelp(entry, labels) : ""].filter(Boolean).join(" ");
}

/** A canonical value as the words of `labels` (a choice's label, yes/no, closed). */
function shown(entry: CatalogueField, text: string, labels: UiLanguage): string {
  if (text === "") return "";
  if (entry.type === "choice") return entry.choices?.find((choice) => choice.value === text)?.label[labels] ?? text;
  if (entry.type === "yesno") return text === "true" ? WORDS.yes[labels] : text === "false" ? WORDS.no[labels] : text;
  if (entry.type === "time-ranges" && text === "closed") return WORDS.closed[labels];
  return text;
}

const textOf = (value: FieldValue | undefined, locale: SiteLocale): string => (value === undefined ? "" : typeof value === "string" ? (locale === "el" ? value : "") : value[locale]);

function rowOf(entry: CatalogueField, key: string, label: string, bundle: QuickstartBundle, labels: UiLanguage, readOnly: boolean): LayoutRow {
  const value = bundle.document.values.get(key);
  const multiline = entry.type === "longtext" || entry.type === "list";
  const choiceWords = entry.type === "choice" ? (entry.choices ?? []).map((choice) => choice.label[labels]) : entry.type === "yesno" ? [WORDS.yes[labels], WORDS.no[labels]] : undefined;
  const make = (locale: SiteLocale | null): LayoutValue => ({
    locale,
    text: shown(entry, textOf(value, locale ?? "el"), labels),
    multiline,
    ...(choiceWords ? { choices: choiceWords } : {}),
  });
  const photoName = entry.type === "photo" ? textOf(value, "el") : "";
  const photo = photoName ? bundle.photos.get(photoName) : undefined;
  return {
    key,
    label,
    required: entry.required === true,
    help: helpOf(entry, labels),
    example: entry.example?.[labels] ?? "",
    type: entry.type,
    values: entry.translatable ? [make("el"), make("en")] : [make(null)],
    ...(photo ? { photo } : {}),
    ...(readOnly ? { readOnly: true } : {}),
  };
}

/** The title of an item: «Υπηρεσία 2», and for a nested one «Υπηρεσία 2 · Ερώτηση 1». */
function slotTitle(group: CatalogueGroup, slot: RepeatSlot, labels: UiLanguage): string {
  const chain = group.repeats.filter((candidate) => slot.repeat.key === candidate.key || slot.repeat.key.startsWith(`${candidate.key}.*.`));
  chain.sort((first, second) => first.key.length - second.key.length);
  return chain.map((candidate, depth) => `${candidate.itemLabel[labels]} ${slot.numbers[depth]}`).join(" · ");
}

function groupSections(group: CatalogueGroup, bundle: QuickstartBundle, labels: UiLanguage, readOnly: boolean, present: readonly string[]): LayoutSection[] {
  const sections: LayoutSection[] = [];
  const fields = QUICKSTART_CATALOGUE.fields;
  const plain = group.fields.map((key) => rowOf(fields.get(key)!, key, fields.get(key)!.label[labels], bundle, labels, readOnly));
  if (plain.length > 0) sections.push({ level: 1, id: group.id, title: group.label[labels], rows: plain });
  const slots = repeatSlots(group, present, true);
  // A repeat of one field (expertise, insurance) is one list: its items are rows of one section.
  const singles = new Map<string, LayoutRow[]>();
  for (const slot of slots) {
    if (slot.repeat.fields.length === 1) {
      const entry = fields.get(slot.repeat.fields[0])!;
      const rows = singles.get(slot.repeat.key) ?? [];
      rows.push(rowOf(entry, slot.keys[0], `${slot.repeat.itemLabel[labels]} ${slot.numbers.at(-1)}`, bundle, labels, readOnly));
      singles.set(slot.repeat.key, rows);
      continue;
    }
    const rows = slot.repeat.fields.map((pattern, index) => rowOf(fields.get(pattern)!, slot.keys[index], fields.get(pattern)!.label[labels], bundle, labels, readOnly));
    sections.push({ level: 2, id: slot.keys[0].split(".").slice(0, -1).join("."), title: slotTitle(group, slot, labels), rows });
  }
  for (const [repeatKey, rows] of singles) {
    const repeat = group.repeats.find((candidate) => candidate.key === repeatKey)!;
    sections.push({ level: 2, id: repeatKey, title: repeat.label[labels], rows });
  }
  return sections;
}

const DEFAULT_LOCALES: readonly SiteLocale[] = ["el", "en"];

/**
 * Every group of the catalogue rendered in `labels` with the bundle's values; `readOnlyGroups` rows are marked read-only.
 * `includeDesign: false` leaves the design group (and its header row) out of the file; absent means included.
 */
export function buildLayout(bundle: QuickstartBundle, labels: UiLanguage, readOnlyGroups: readonly GroupId[] = [], options: { includeDesign?: boolean } = {}): QuickstartLayout {
  const includeDesign = options.includeDesign !== false;
  const present = [...bundle.document.values.keys()];
  const locales = bundle.document.header.locales.length > 0 ? [...bundle.document.header.locales] : [...DEFAULT_LOCALES];
  const header: QuickstartHeader = { ...bundle.document.header, kind: QUICKSTART_KIND, templateVersion: TEMPLATE_VERSION, locales, labels, design: includeDesign ? designOf(bundle.document.values) : {} };
  // `_design` is written empty: the design choices are the rows of the design group, and nothing reads this row.
  const headerText: Record<(typeof HEADER_KEYS)[number], string> = {
    _kind: QUICKSTART_KIND,
    _templateVersion: String(TEMPLATE_VERSION),
    _locales: header.locales.join(","),
    _labels: labels,
    _design: "",
  };
  return {
    header,
    headerRows: HEADER_KEYS.filter((key) => includeDesign || key !== "_design").map((key) => ({ key, label: HEADER_LABELS[key][labels], text: headerText[key] })),
    title: TITLE[labels],
    instructions: INSTRUCTIONS.map((line) => line[labels]),
    columns: {
      key: COLUMNS.key[labels],
      label: COLUMNS.label[labels],
      values: { el: COLUMNS.valueEl[labels], en: COLUMNS.valueEn[labels] },
      required: COLUMNS.required[labels],
      help: COLUMNS.help[labels],
      example: COLUMNS.example[labels],
    },
    words: { yes: WORDS.yes[labels], no: WORDS.no[labels], closed: WORDS.closed[labels], keyHeader: WORDS.keyHeader[labels], item: WORDS.item[labels] },
    groups: QUICKSTART_CATALOGUE.groups.filter((group) => includeDesign || group.id !== "design").map((group) => ({
      id: group.id,
      title: group.label[labels],
      ...(group.intro ?? group.optional ? { intro: (group.intro ?? group.optional)![labels] } : {}),
      sections: groupSections(group, bundle, labels, readOnlyGroups.includes(group.id), present),
    })),
  };
}

/** A row with the group and the section it sits in. */
type PlacedRow = { row: LayoutRow; group: LayoutGroup; section: LayoutSection };

/** Every row of the layout in file order. */
export function placedRows(layout: QuickstartLayout): PlacedRow[] {
  return layout.groups.flatMap((group) => group.sections.flatMap((section) => section.rows.map((row) => ({ row, group, section }))));
}

/** The text a row shows for `locale`: a one-value row (no translation) shows its value under `el` and nothing under `en`. */
export function rowText(row: LayoutRow, locale: SiteLocale): string {
  return row.values.find((value) => value.locale === locale)?.text ?? (locale === "el" ? (row.values.find((value) => value.locale === null)?.text ?? "") : "");
}
