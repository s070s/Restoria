// ui-text-keep-file: the template's page-one words, captions and marks are the quickstart file's own words (Greek and English pairs written into the document), not editor interface text
/**
 * The Word (.docx) codec (plan §4.1, D7). Own OOXML writer and reader, no document library.
 *
 * Write (the friendly page for a doctor who is not good with computers): A4 portrait, one title page with a warm
 * introduction and three numbered steps, then one section per group. Every field is its bold label (with
 * «(υποχρεωτικό)» when required), a small grey help sentence, a grey italic example and a light-grey fill-in box (a
 * one-cell table); a field with an English value gets a second, smaller box. Every box holds a content control
 * (`w:sdt`) tagged `key@locale` (a drop-down list for a choice); a photo is a JPEG/PNG inside the control, below the
 * file name. No key and no technical word is visible. The file's meta values (`_kind`, `_templateVersion`,
 * `_locales`, `_labels`, `_design`) are custom document properties (`docProps/custom.xml`): Word and LibreOffice keep
 * both the content controls and the custom properties when they save, which plain hidden text or bookmarks do not.
 *
 * Read: a one-cell table is a box: its content-control tag names the field; without a tag (Google Docs drops
 * controls and properties) the label paragraph above it does (`label_match` warning). A table of several cells is the
 * earlier layout (key · label · Greek · English · …) and is read as before: tag, then key cell, then label. Deleted
 * text (`w:delText`) is never read, and a box still showing its placeholder is empty.
 */
import sharp from "sharp";
import { ui } from "@/lib/ui-text";
import { photoMime } from "./quickstart-images";
import {
  attachPictures,
  attr,
  CONTENT_TYPES_NS,
  DEADLINE_CHECK_EVERY_PICTURES,
  DEADLINE_CHECK_EVERY_TABLE_ROWS,
  descendant,
  descendants,
  embeddedPhotoName,
  kid,
  kids,
  localName,
  openPackage,
  readGrid,
  relationshipsXml,
  REL_NS,
  requireMainPart,
  tooManyRowsRefusal,
  XML_DECLARATION,
  type ElementNode,
  type FoundPicture,
  type GridRow,
  type OpenedPackage,
} from "./quickstart-ooxml";
import { writeZip } from "./quickstart-zip";
import { checkDeadline, escapeXml, warning } from "./quickstart-xml-safe";
import {
  HEADER_KEYS,
  QUICKSTART_LIMITS,
  type QuickstartCodec,
  type QuickstartLayout,
  type QuickstartLocation,
  type QuickstartProblem,
  type LayoutRow,
  type LayoutValue,
  type QuickstartPhoto,
  type RawEntry,
  type RawPhoto,
  type ReadContext,
  type SiteLocale,
  type ZipFileInput,
} from "./quickstart-types";

const FORMAT = "docx" as const;
const W_NS = "http://schemas.openxmlformats.org/wordprocessingml/2006/main";
const WP_NS = "http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing";
const A_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const PIC_NS = "http://schemas.openxmlformats.org/drawingml/2006/picture";
const CUSTOM_PROPERTIES_NS = "http://schemas.openxmlformats.org/officeDocument/2006/custom-properties";
const VT_NS = "http://schemas.openxmlformats.org/officeDocument/2006/docPropsVTypes";
const CUSTOM_PROPERTIES_PART = "docProps/custom.xml";
const CUSTOM_PROPERTIES_FORMAT_ID = "{D5CDD505-2E9C-48CA-B2B6-95B8DE2A8D5F}";
const FIRST_PROPERTY_ID = 2; // ids 0 and 1 are reserved by the property-set format
const PIXELS_TO_EMU = 9525;
const PHOTO_BOX_PIXELS = 120;
const FIRST_CONTROL_ID = 1000;

// Page: A4 portrait, 2 cm side margins; the text is 9638 twips (1/20 pt) wide.
const PAGE_WIDTH = 11906;
const PAGE_HEIGHT = 16838;
const SIDE_MARGIN = 1134;
const TEXT_WIDTH = PAGE_WIDTH - 2 * SIDE_MARGIN;

// Look: one calm accent, light-gray boxes.
const ACCENT = "2F6B8A";
const MUTED = "6B6B6B";
const BOX_FILL = "F2F2F2";
const BOX_FILL_LOCKED = "E2E2E2";
const BOX_BORDER = "9E9E9E";
const BOX_HEIGHT = { single: 460, long: 2268, englishSingle: 400, englishLong: 1134 } as const;

type Control = { next: number };
type Language = "el" | "en";
type Pair = Record<Language, string>;

/** The words the friendly page writes itself (the catalogue's labels, helps and examples come in the layout). */
const WORDS = {
  headerLine: { el: "Στοιχεία για την ιστοσελίδα σας", en: "Details for your website" },
  pageWord: { el: "Σελίδα", en: "Page" },
  ofWord: { el: "από", en: "of" },
  title: { el: "Ας φτιάξουμε μαζί την ιστοσελίδα σας", en: "Let's build your website together" },
  intro: {
    el: "Σας ευχαριστούμε που μας εμπιστεύεστε! Σε αυτό το έγγραφο γράφετε με δικά σας λόγια τα στοιχεία που χρειαζόμαστε για την ιστοσελίδα του ιατρείου σας. Δεν χρειάζεται καμία ειδική γνώση: αρκεί να γράψετε όπως θα μιλούσατε σε έναν ασθενή.",
    en: "Thank you for trusting us! In this document you write, in your own words, the details we need for your office's website. No special skills are needed: just write as you would speak to a patient.",
  },
  steps: [
    { el: "Γράψτε μέσα στα γκρι κουτιά. Πατήστε πάνω στο κουτί και πληκτρολογήστε· όπου υπάρχει λίστα, διαλέξτε από αυτήν.", en: "Write inside the gray boxes. Click on a box and type; where there is a list, choose from it." },
    { el: "Ό,τι δεν ξέρετε αφήστε το κενό — μόνο όσα έχουν «(υποχρεωτικό)» χρειάζονται οπωσδήποτε.", en: "Leave empty whatever you do not know; only the items marked \"(required)\" are needed." },
    { el: "Αποθηκεύστε το αρχείο και στείλτε το πίσω με email, μαζί με τις φωτογραφίες σας.", en: "Save the file and send it back by email, together with your photos." },
  ],
  englishHint: {
    el: "Τα μικρότερα κουτιά «Στα αγγλικά» είναι προαιρετικά· αν μείνουν κενά, στις αγγλικές σελίδες θα φανεί το ελληνικό κείμενο.",
    en: "The smaller \"In English\" boxes are optional; if they stay empty, the English pages show the Greek text.",
  },
  passwords: { el: "Μη γράφετε ποτέ κωδικούς πρόσβασης σε αυτό το αρχείο.", en: "Never write passwords in this file." },
  required: { el: "(υποχρεωτικό)", en: "(required)" },
  example: { el: "π.χ. ", en: "e.g. " },
  englishBox: { el: "Στα αγγλικά (προαιρετικό)", en: "In English (optional)" },
  greekBox: { el: "Στα ελληνικά", en: "In Greek" },
  photoName: { el: "Όνομα αρχείου φωτογραφίας", en: "Photo file name" },
  photoHelp: { el: "Στείλτε τη φωτογραφία μαζί με το email.", en: "Send the photo together with the email." },
  typeHere: { el: "Πατήστε εδώ και γράψτε", en: "Click here and type" },
  chooseHere: { el: "Επιλέξτε από τη λίστα", en: "Choose from the list" },
} satisfies Record<string, Pair | Pair[]>;

/** Every word a box shows before anything is typed: never a value, in whichever language the file was made. */
const PLACEHOLDER_TEXTS: ReadonlySet<string> = new Set([WORDS.typeHere, WORDS.chooseHere].flatMap((pair) => [pair.el, pair.en]));
const ENGLISH_CAPTIONS: ReadonlySet<string> = new Set([WORDS.englishBox.el, WORDS.englishBox.en]);
const GREEK_CAPTIONS: ReadonlySet<string> = new Set([WORDS.greekBox.el, WORDS.greekBox.en]);
const REQUIRED_MARK = new RegExp(`\\s*(${[WORDS.required.el, WORDS.required.en].map((mark) => mark.replace(/[()]/g, "\\$&")).join("|")})\\s*$`);

function textRuns(text: string, properties = ""): string {
  const lines = text.split("\n");
  const runProperties = properties ? `<w:rPr>${properties}</w:rPr>` : "";
  return lines
    .map((line, index) => `<w:r>${runProperties}${index > 0 ? "<w:br/>" : ""}<w:t xml:space="preserve">${escapeXml(line)}</w:t></w:r>`)
    .join("");
}

function paragraph(inner: string, style?: string, extraProperties = ""): string {
  const properties = `${style ? `<w:pStyle w:val="${style}"/>` : ""}${extraProperties}`;
  return `<w:p>${properties ? `<w:pPr>${properties}</w:pPr>` : ""}${inner}</w:p>`;
}

type PhotoPart = { relationshipId: string; width: number; height: number; name: string };

function drawingRun(part: PhotoPart, id: number): string {
  const cx = part.width * PIXELS_TO_EMU;
  const cy = part.height * PIXELS_TO_EMU;
  const name = escapeXml(part.name);
  return `<w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="${id}" name="Picture ${id}" descr="${name}"/><wp:cNvGraphicFramePr><a:graphicFrameLocks noChangeAspect="1"/></wp:cNvGraphicFramePr><a:graphic><a:graphicData uri="${PIC_NS}"><pic:pic><pic:nvPicPr><pic:cNvPr id="0" name="${name}"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="${part.relationshipId}"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r>`;
}

/** The size in pixels of a photo, fitted into a box of `PHOTO_BOX_PIXELS`. */
async function photoSize(bytes: Uint8Array): Promise<{ width: number; height: number }> {
  try {
    const { width = 0, height = 0 } = await sharp(Buffer.from(bytes), { limitInputPixels: QUICKSTART_LIMITS.maxImagePixels }).metadata();
    if (width > 0 && height > 0) {
      const scale = Math.min(PHOTO_BOX_PIXELS / width, PHOTO_BOX_PIXELS / height);
      return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
    }
  } catch {
    // an unreadable picture still gets a box
  }
  return { width: PHOTO_BOX_PIXELS, height: PHOTO_BOX_PIXELS };
}

type Media = { files: ZipFileInput[]; relationships: { id: string; type: string; target: string }[]; extensions: Set<string>; drawings: number };

/** The picture run of a photo field, with its media part and relationship registered; empty for WebP (never embedded). */
async function pictureRuns(photo: QuickstartPhoto | undefined, media: Media): Promise<string> {
  if (!photo || (photo.mime !== "image/jpeg" && photo.mime !== "image/png")) return "";
  const extension = photo.mime === "image/png" ? "png" : "jpeg";
  media.drawings += 1;
  const mediaName = `image${media.drawings}.${extension}`;
  media.files.push({ name: `word/media/${mediaName}`, data: photo.bytes, store: true });
  media.extensions.add(extension);
  const relationshipId = `rIdImage${media.drawings}`;
  media.relationships.push({ id: relationshipId, type: "image", target: `media/${mediaName}` });
  const size = await photoSize(photo.bytes);
  return `<w:r><w:br/></w:r>${drawingRun({ relationshipId, ...size, name: photo.name }, media.drawings)}`;
}

type BoxOptions = { language: Language; row: LayoutRow; value: LayoutValue; locale: SiteLocale; control: Control; picture: string; small: boolean };

/** One fill-in box: a one-cell, light-grey table whose paragraph holds the tagged content control. */
function fillInBox(options: BoxOptions): string {
  const { language, row, value, locale, control, picture, small } = options;
  const id = control.next++;
  const isChoice = value.choices !== undefined && value.choices.length > 0;
  // A box that holds a picture is a rich-text control (no kind element): Word calls the file corrupt when a
  // plain-text control contains a drawing.
  const textKind = picture ? "" : '<w:text w:multiLine="1"/>';
  const kind = isChoice
    ? `<w:dropDownList>${(value.choices ?? []).map((choice) => `<w:listItem w:displayText="${escapeXml(choice)}" w:value="${escapeXml(choice)}"/>`).join("")}</w:dropDownList>`
    : textKind;
  const isEmpty = value.text === "";
  const placeholder = isChoice ? WORDS.chooseHere[language] : WORDS.typeHere[language];
  const content = isEmpty ? `<w:r><w:rPr><w:rStyle w:val="PlaceholderText"/></w:rPr><w:t xml:space="preserve">${escapeXml(placeholder)}</w:t></w:r>` : textRuns(value.text);
  const alias = small ? `${row.label} — ${WORDS.englishBox[language]}` : row.label;
  const properties = `<w:sdtPr><w:alias w:val="${escapeXml(alias)}"/><w:tag w:val="${escapeXml(`${row.key}@${locale}`)}"/><w:id w:val="${id}"/><w:lock w:val="sdtLocked"/>${isEmpty ? "<w:showingPlcHdr/>" : ""}${kind}</w:sdtPr>`;
  const cellParagraph = paragraph(`<w:sdt>${properties}<w:sdtContent>${content}${picture}</w:sdtContent></w:sdt>`, "BoxText");
  const height = value.multiline ? (small ? BOX_HEIGHT.englishLong : BOX_HEIGHT.long) : small ? BOX_HEIGHT.englishSingle : BOX_HEIGHT.single;
  const fill = row.readOnly === true ? BOX_FILL_LOCKED : BOX_FILL;
  const borders = ["top", "left", "bottom", "right"].map((side) => `<w:${side} w:val="single" w:sz="6" w:space="0" w:color="${BOX_BORDER}"/>`).join("");
  const margins = ["top", "left", "bottom", "right"].map((side) => `<w:${side} w:w="${side === "top" || side === "bottom" ? 60 : 140}" w:type="dxa"/>`).join("");
  return (
    `<w:tbl><w:tblPr><w:tblW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:tblBorders>${borders}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar>${margins}</w:tblCellMar></w:tblPr>` +
    `<w:tblGrid><w:gridCol w:w="${TEXT_WIDTH}"/></w:tblGrid>` +
    `<w:tr><w:trPr>${value.multiline ? "" : "<w:cantSplit/>"}<w:trHeight w:val="${height}" w:hRule="atLeast"/></w:trPr><w:tc><w:tcPr><w:tcW w:w="${TEXT_WIDTH}" w:type="dxa"/><w:shd w:val="clear" w:color="auto" w:fill="${fill}"/></w:tcPr>${cellParagraph}</w:tc></w:tr></w:tbl>` +
    // A paragraph after every table: Word merges two tables that touch.
    paragraph("", "Spacer")
  );
}

/** One field: label (+ required mark), help, example, the Greek (or only) box, and the English box when it has an English value. */
async function fieldXml(row: LayoutRow, language: Language, control: Control, media: Media): Promise<string> {
  const parts: string[] = [];
  const required = row.required ? `<w:r><w:rPr><w:color w:val="${ACCENT}"/></w:rPr><w:t xml:space="preserve"> ${escapeXml(WORDS.required[language])}</w:t></w:r>` : "";
  parts.push(paragraph(`${textRuns(row.label)}${required}`, "FieldLabel"));
  const isPhoto = row.type === "photo";
  const greek = row.values.find((value) => value.locale === "el") ?? row.values.find((value) => value.locale === null);
  // A choice keeps its list of options in the help line: Google Docs drops the drop-down.
  const help = isPhoto ? [row.help, WORDS.photoHelp[language]].filter(Boolean).join(" ") : row.help;
  if (help) parts.push(paragraph(textRuns(help), "FieldHelp"));
  if (row.example) parts.push(paragraph(textRuns(`${WORDS.example[language]}${row.example}`), "FieldExample"));
  if (isPhoto) parts.push(paragraph(textRuns(WORDS.photoName[language]), "FieldCaption"));
  const english = row.values.find((value) => value.locale === "en");
  if (greek) {
    // In the English template the first box is the Greek text, so it says so; the Greek template needs no caption.
    if (english && language === "en") parts.push(paragraph(textRuns(WORDS.greekBox[language]), "FieldCaption"));
    const picture = isPhoto ? await pictureRuns(row.photo, media) : "";
    parts.push(fillInBox({ language, row, value: greek, locale: "el", control, picture, small: false }));
  }
  if (english) {
    parts.push(paragraph(textRuns(WORDS.englishBox[language]), "FieldCaption"));
    parts.push(fillInBox({ language, row, value: english, locale: "en", control, picture: "", small: true }));
  }
  return parts.join("");
}

/** The first page: title, warm introduction, three numbered steps, the English-boxes hint and the password notice. */
function firstPageXml(language: Language): string {
  const parts = [paragraph(textRuns(WORDS.title[language]), "Title"), paragraph(textRuns(WORDS.intro[language]), "Intro")];
  WORDS.steps.forEach((step, index) => {
    parts.push(paragraph(`<w:r><w:rPr><w:b/><w:color w:val="${ACCENT}"/></w:rPr><w:t>${index + 1}</w:t></w:r><w:r><w:tab/></w:r>${textRuns(step[language])}`, "Step"));
  });
  parts.push(paragraph(textRuns(WORDS.englishHint[language], `<w:color w:val="${MUTED}"/>`), "Intro"));
  parts.push(paragraph(textRuns(WORDS.passwords[language], "<w:b/>"), "Notice"));
  return parts.join("");
}

const STYLE_PARAGRAPH = (id: string, name: string, properties: string, runProperties = ""): string =>
  `<w:style w:type="paragraph" w:styleId="${id}"><w:name w:val="${name}"/><w:basedOn w:val="Normal"/><w:next w:val="Normal"/><w:qFormat/><w:pPr>${properties}</w:pPr><w:rPr>${runProperties}</w:rPr></w:style>`;

function stylesXml(language: Language): string {
  const lang = language === "en" ? "en-GB" : "el-GR";
  // The schema order of run properties: colour before size.
  const small = `<w:color w:val="${MUTED}"/><w:sz w:val="18"/><w:szCs w:val="18"/>`;
  return (
    `${XML_DECLARATION}<w:styles xmlns:w="${W_NS}"><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:cs="Calibri" w:eastAsia="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="${lang}" w:eastAsia="${lang}" w:bidi="ar-SA"/></w:rPr></w:rPrDefault>` +
    `<w:pPrDefault><w:pPr><w:spacing w:after="80" w:line="264" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>` +
    `<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>` +
    `<w:style w:type="character" w:styleId="PlaceholderText"><w:name w:val="Placeholder Text"/><w:rPr><w:color w:val="808080"/></w:rPr></w:style>` +
    STYLE_PARAGRAPH("Title", "Title", '<w:spacing w:before="240" w:after="200"/>', `<w:b/><w:color w:val="${ACCENT}"/><w:sz w:val="52"/><w:szCs w:val="52"/>`) +
    STYLE_PARAGRAPH("Heading1", "heading 1", `<w:keepNext/><w:pBdr><w:bottom w:val="single" w:sz="8" w:space="4" w:color="${ACCENT}"/></w:pBdr><w:spacing w:before="360" w:after="160"/><w:outlineLvl w:val="0"/>`, `<w:b/><w:color w:val="${ACCENT}"/><w:sz w:val="32"/><w:szCs w:val="32"/>`) +
    STYLE_PARAGRAPH("Heading2", "heading 2", '<w:keepNext/><w:spacing w:before="320" w:after="100"/><w:outlineLvl w:val="1"/>', `<w:b/><w:color w:val="${ACCENT}"/><w:sz w:val="26"/><w:szCs w:val="26"/>`) +
    STYLE_PARAGRAPH("Intro", "Intro", '<w:spacing w:before="60" w:after="160"/>') +
    STYLE_PARAGRAPH("Step", "Step", '<w:spacing w:before="60" w:after="100"/><w:ind w:left="510" w:hanging="510"/>') +
    STYLE_PARAGRAPH("Notice", "Notice", `<w:pBdr><w:left w:val="single" w:sz="24" w:space="8" w:color="${ACCENT}"/></w:pBdr><w:shd w:val="clear" w:color="auto" w:fill="EAF2F6"/><w:spacing w:before="240" w:after="160"/><w:ind w:left="170"/>`) +
    STYLE_PARAGRAPH("FieldLabel", "Field label", '<w:keepNext/><w:spacing w:before="220" w:after="20"/>', "<w:b/>") +
    STYLE_PARAGRAPH("FieldHelp", "Field help", '<w:keepNext/><w:spacing w:before="0" w:after="20"/>', small) +
    STYLE_PARAGRAPH("FieldExample", "Field example", '<w:keepNext/><w:spacing w:before="0" w:after="40"/>', `<w:i/>${small}`) +
    STYLE_PARAGRAPH("FieldCaption", "Field caption", '<w:keepNext/><w:spacing w:before="60" w:after="20"/>', small) +
    STYLE_PARAGRAPH("BoxText", "Box text", '<w:spacing w:before="20" w:after="20"/>') +
    STYLE_PARAGRAPH("Spacer", "Spacer", '<w:spacing w:before="0" w:after="0" w:line="120" w:lineRule="exact"/>', '<w:sz w:val="8"/><w:szCs w:val="8"/>') +
    STYLE_PARAGRAPH("Header", "header", `<w:pBdr><w:bottom w:val="single" w:sz="4" w:space="4" w:color="${BOX_BORDER}"/></w:pBdr><w:spacing w:after="0"/>`, small) +
    STYLE_PARAGRAPH("Footer", "footer", '<w:spacing w:after="0"/><w:jc w:val="center"/>', small) +
    `</w:styles>`
  );
}

/** Calibri with Arial as its stand-in where Calibri is missing (both cover Greek). */
const FONT_TABLE_XML = `${XML_DECLARATION}<w:fonts xmlns:w="${W_NS}"><w:font w:name="Calibri"><w:altName w:val="Arial"/><w:charset w:val="A1"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font><w:font w:name="Arial"><w:charset w:val="A1"/><w:family w:val="swiss"/><w:pitch w:val="variable"/></w:font></w:fonts>`;

const headerXml = (language: Language): string =>
  `${XML_DECLARATION}<w:hdr xmlns:w="${W_NS}">${paragraph(textRuns(WORDS.headerLine[language]), "Header")}</w:hdr>`;

const FIELD_RUN = (instruction: string): string => `<w:fldSimple w:instr=" ${instruction} "><w:r><w:t>1</w:t></w:r></w:fldSimple>`;

const footerXml = (language: Language): string =>
  `${XML_DECLARATION}<w:ftr xmlns:w="${W_NS}">${paragraph(`${textRuns(`${WORDS.pageWord[language]} `)}${FIELD_RUN("PAGE")}${textRuns(` ${WORDS.ofWord[language]} `)}${FIELD_RUN("NUMPAGES")}`, "Footer")}</w:ftr>`;

/** The name of a meta value as a document property: `_templateVersion` → `RestoriaTemplateVersion`. */
const propertyName = (key: string): string => `Restoria${key.replace(/^_/, "").replace(/^./, (letter) => letter.toUpperCase())}`;
const KEY_OF_PROPERTY = new Map<string, string>(HEADER_KEYS.map((key) => [propertyName(key), key]));

function customPropertiesXml(layout: QuickstartLayout): string {
  const properties = layout.headerRows
    .map((row, index) => `<property fmtid="${CUSTOM_PROPERTIES_FORMAT_ID}" pid="${FIRST_PROPERTY_ID + index}" name="${propertyName(row.key)}"><vt:lpwstr>${escapeXml(row.text)}</vt:lpwstr></property>`)
    .join("");
  return `${XML_DECLARATION}<Properties xmlns="${CUSTOM_PROPERTIES_NS}" xmlns:vt="${VT_NS}">${properties}</Properties>`;
}

async function write(layout: QuickstartLayout): Promise<Uint8Array> {
  const encoder = new TextEncoder();
  const language: Language = layout.header.labels === "en" ? "en" : "el";
  const control: Control = { next: FIRST_CONTROL_ID };
  const media: Media = { files: [], relationships: [], extensions: new Set(), drawings: 0 };
  const body: string[] = [firstPageXml(language)];
  let isFirstGroup = true;
  for (const group of layout.groups) {
    // The first group starts the second page, so page one is only the welcome.
    body.push(paragraph(textRuns(group.title), "Heading1", isFirstGroup ? "<w:pageBreakBefore/>" : ""));
    isFirstGroup = false;
    if (group.intro) body.push(paragraph(textRuns(group.intro), "Intro"));
    for (const part of group.sections) {
      // A group's own section repeats the group's title: only an item («Υπηρεσία 1») gets a heading.
      if (part.title && part.title !== group.title) body.push(paragraph(textRuns(part.title), "Heading2"));
      if (part.intro) body.push(paragraph(textRuns(part.intro), "Intro"));
      for (const row of part.rows) body.push(await fieldXml(row, language, control, media));
    }
  }
  const section = `<w:sectPr><w:headerReference w:type="default" r:id="rIdHeader"/><w:footerReference w:type="default" r:id="rIdFooter"/><w:pgSz w:w="${PAGE_WIDTH}" w:h="${PAGE_HEIGHT}"/><w:pgMar w:top="1417" w:right="${SIDE_MARGIN}" w:bottom="1134" w:left="${SIDE_MARGIN}" w:header="567" w:footer="567" w:gutter="0"/></w:sectPr>`;
  const document = `${XML_DECLARATION}<w:document xmlns:w="${W_NS}" xmlns:r="${REL_NS}" xmlns:wp="${WP_NS}" xmlns:a="${A_NS}" xmlns:pic="${PIC_NS}"><w:body>${body.join("")}${section}</w:body></w:document>`;
  const defaults = [...media.extensions].map((extension) => `<Default Extension="${extension}" ContentType="image/${extension}"/>`).join("");
  const wordType = (part: string, name: string): string => `<Override PartName="/word/${part}" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.${name}+xml"/>`;
  const contentTypes =
    `${XML_DECLARATION}<Types xmlns="${CONTENT_TYPES_NS}"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>${defaults}` +
    `${wordType("document.xml", "document.main")}${wordType("styles.xml", "styles")}${wordType("fontTable.xml", "fontTable")}${wordType("header1.xml", "header")}${wordType("footer1.xml", "footer")}` +
    `<Override PartName="/${CUSTOM_PROPERTIES_PART}" ContentType="application/vnd.openxmlformats-officedocument.custom-properties+xml"/></Types>`;
  return writeZip([
    { name: "[Content_Types].xml", data: encoder.encode(contentTypes) },
    {
      name: "_rels/.rels",
      data: encoder.encode(relationshipsXml([{ id: "rId1", type: "officeDocument", target: "word/document.xml" }, { id: "rId2", type: "custom-properties", target: CUSTOM_PROPERTIES_PART }])),
    },
    { name: "word/document.xml", data: encoder.encode(document) },
    { name: "word/styles.xml", data: encoder.encode(stylesXml(language)) },
    { name: "word/fontTable.xml", data: encoder.encode(FONT_TABLE_XML) },
    { name: "word/header1.xml", data: encoder.encode(headerXml(language)) },
    { name: "word/footer1.xml", data: encoder.encode(footerXml(language)) },
    {
      name: "word/_rels/document.xml.rels",
      data: encoder.encode(
        relationshipsXml([
          { id: "rIdStyles", type: "styles", target: "styles.xml" },
          { id: "rIdFonts", type: "fontTable", target: "fontTable.xml" },
          { id: "rIdHeader", type: "header", target: "header1.xml" },
          { id: "rIdFooter", type: "footer", target: "footer1.xml" },
          ...media.relationships,
        ]),
      ),
    },
    { name: CUSTOM_PROPERTIES_PART, data: encoder.encode(customPropertiesXml(layout)) },
    ...media.files,
  ]);
}

// ---------------------------------------------------------------------------------------------------------
// Reading

/** Parts of a paragraph that are properties or pictures, or text a reader must not take (tracked deletions). */
const SKIPPED_IN_TEXT = new Set(["tbl", "drawing", "pict", "sdtPr", "pPr", "rPr", "del", "moveFrom"]);

const OFF_VALUES = new Set(["0", "false", "off"]);

/** A content control still showing its placeholder ("Click here to enter text", the drop-down's "Choose an item"). */
function showsPlaceholder(control: ElementNode): boolean {
  const flag = kid(kid(control, "sdtPr"), "showingPlcHdr");
  return flag !== undefined && !OFF_VALUES.has(attr(flag, "val") ?? "");
}

/** The text of a node: runs' text, tabs, breaks; paragraphs joined by a line feed; deleted text never; a placeholder is empty. */
function wordText(node: ElementNode): string {
  let text = "";
  for (const child of kids(node)) {
    const name = localName(child.name);
    if (name === "sdt" && showsPlaceholder(child)) continue;
    if (name === "t") text += child.children.map((part) => (part.kind === "text" ? part.text : "")).join("");
    else if (name === "tab") text += "\t";
    else if (name === "br" || name === "cr") text += "\n";
    else if (name === "p") text += `${wordText(child)}\n`;
    else if (SKIPPED_IN_TEXT.has(name)) continue;
    else text += wordText(child);
  }
  return text;
}

function cellContent(cell: ElementNode): string {
  return wordText(cell).replace(/\n$/, "");
}

/**
 * The text of a box: a program that lost the placeholder flag (it keeps the words, and typing after them leaves them
 * in place) does not turn the placeholder words into a value.
 */
function boxContent(cell: ElementNode): string {
  let text = cellContent(cell);
  for (const placeholder of PLACEHOLDER_TEXTS) text = text.split(placeholder).join("");
  return text.trim();
}

/** The tag of the first content control in a cell, as `{ key, locale }` pieces, or `null`. */
function tagOf(cell: ElementNode): string | null {
  const control = descendant(cell, "sdt");
  const tag = control ? attr(kid(kid(control, "sdtPr"), "tag"), "val") : undefined;
  return tag ?? null;
}

type TableRows = { rows: GridRow[]; pictures: FoundPicture[]; heading: string | undefined };

/** `picturesBefore`: how many pictures the earlier tables gave; reading stops one past `maxPhotos` in all. */
function readTable(table: ElementNode, heading: string | undefined, relationships: ReturnType<OpenedPackage["relationshipsOf"]>, opened: OpenedPackage, problems: QuickstartProblem[], deadline: number, picturesBefore: number): TableRows {
  const rows: GridRow[] = [];
  const pictures: FoundPicture[] = [];
  let rowNumber = 0;
  const blips = { seen: 0 };
  for (const row of kids(table, "tr")) {
    rowNumber += 1;
    if (rowNumber > QUICKSTART_LIMITS.maxRows) throw tooManyRowsRefusal(FORMAT, rowNumber);
    if (rowNumber % DEADLINE_CHECK_EVERY_TABLE_ROWS === 0) checkDeadline(deadline, FORMAT);
    const cells = kids(row, "tc");
    if (cells.length > QUICKSTART_LIMITS.maxColumns) continue;
    const texts = cells.map(cellContent);
    // Rule of D7: the control's tag names the row first, then the key cell.
    const tagKeys = cells.map(tagOf).filter((tag): tag is string => tag !== null).map((tag) => tag.split("@")[0]);
    // (a one-cell row is a fill-in box, never a key cell: its text is the value)
    if (tagKeys.length > 0 && texts.length > 1) texts[0] = tagKeys[0];
    rows.push({ row: rowNumber, cells: texts });
    for (const cell of cells) collectPictures(cell, { row: rowNumber, heading, relationships, opened, problems, deadline, picturesBefore }, pictures, blips);
  }
  return { rows, pictures, heading };
}

type PictureContext = { row: number; heading: string | undefined; relationships: ReturnType<OpenedPackage["relationshipsOf"]>; opened: OpenedPackage; problems: QuickstartProblem[]; deadline: number; picturesBefore: number };

/** Adds the pictures of one cell to `pictures` (an unreadable one is a warning); `blips.seen` counts across cells for the deadline check. */
function collectPictures(cell: ElementNode, context: PictureContext, pictures: FoundPicture[], blips: { seen: number }): void {
  for (const blip of descendants(cell, "blip")) {
    if (blips.seen++ % DEADLINE_CHECK_EVERY_PICTURES === 0) checkDeadline(context.deadline, FORMAT);
    if (context.picturesBefore + pictures.length > QUICKSTART_LIMITS.maxPhotos) break;
    const location: QuickstartLocation = { format: FORMAT, row: context.row, ...(context.heading ? { heading: context.heading } : {}) };
    const relationship = context.relationships.get(attr(blip, "embed") ?? "");
    if (!relationship || relationship.external || !context.opened.zip.has(relationship.target)) {
      context.problems.push(warning("photo_unreadable", ui("Μια εικόνα του αρχείου δεν αντιστοιχεί σε πεδίο φωτογραφίας ή δεν διαβάζεται."), location));
      continue;
    }
    pictures.push({ row: context.row, bytes: context.opened.zip.read(relationship.target), location });
  }
}

/** The meta entries of the document properties (`RestoriaKind` → `_kind`), in the file's header order. */
function metaEntries(opened: OpenedPackage): RawEntry[] {
  if (!opened.zip.has(CUSTOM_PROPERTIES_PART)) return [];
  const found = new Map<string, string>();
  for (const property of kids(opened.readXml(CUSTOM_PROPERTIES_PART), "property")) {
    const key = KEY_OF_PROPERTY.get(attr(property, "name") ?? "");
    const value = kids(property)[0];
    if (key && value) found.set(key, value.children.map((part) => (part.kind === "text" ? part.text : "")).join(""));
  }
  return HEADER_KEYS.filter((key) => found.has(key)).map((key) => ({ key, locale: null, text: found.get(key) ?? "", location: { format: FORMAT, path: CUSTOM_PROPERTIES_PART } }));
}

const KEY_LIKE = /^_?[A-Za-z][A-Za-z0-9]*(\.[A-Za-z0-9]+)*$/;
/** How many «recognised by label» warnings are listed one by one (a hostile file could have thousands of boxes). */
const MAX_LABEL_WARNINGS = 20;

/** The state of the body walk that the fill-in boxes need. */
type BoxReading = {
  entries: RawEntry[];
  photos: RawPhoto[];
  /** The keys that had a Greek box and an English one. */
  withEnglish: Set<string>;
  boxNumber: number;
  labelWarnings: number;
  blipsSeen: number;
  /** The label paragraph above the box being read, and the language its caption announced. */
  label: string;
  nextLocale: SiteLocale;
};

function isBold(paragraphNode: ElementNode): boolean {
  const properties = kid(kid(paragraphNode, "r"), "rPr");
  const bold = kid(properties, "b");
  return bold !== undefined && !OFF_VALUES.has(attr(bold, "val") ?? "");
}

/** Notes a label or caption paragraph above a box (by its style, or its look when a program dropped the styles). */
function noteParagraph(node: ElementNode, state: BoxReading): void {
  const text = cellContent(node).trim();
  if (text === "") return;
  const style = attr(kid(kid(node, "pPr"), "pStyle"), "val") ?? "";
  if (ENGLISH_CAPTIONS.has(text)) state.nextLocale = "en";
  else if (GREEK_CAPTIONS.has(text)) state.nextLocale = "el";
  else if (style === "FieldLabel" || (!/^(Heading|heading|Title)/.test(style) && isBold(node))) {
    state.label = text.replace(REQUIRED_MARK, "").trim();
    state.nextLocale = "el";
  }
}

/** A table whose every row has one cell holds fill-in boxes, one per row (a program may have joined several tables into one). */
function isBoxTable(table: ElementNode): boolean {
  const rows = kids(table, "tr");
  return rows.length > 0 && rows.every((row) => kids(row, "tc").length === 1);
}

function readBox(row: ElementNode, state: BoxReading, heading: string | undefined, relationships: ReturnType<OpenedPackage["relationshipsOf"]>, opened: OpenedPackage, problems: QuickstartProblem[], deadline: number): void {
  state.boxNumber += 1;
  if (state.boxNumber > QUICKSTART_LIMITS.maxRows) throw tooManyRowsRefusal(FORMAT, state.boxNumber);
  if (state.boxNumber % DEADLINE_CHECK_EVERY_TABLE_ROWS === 0) checkDeadline(deadline, FORMAT);
  const cell = kid(row, "tc");
  if (!cell) return;
  const location: QuickstartLocation = { format: FORMAT, row: state.boxNumber, ...(heading ? { heading } : {}) };
  const text = boxContent(cell);
  const tag = tagOf(cell);
  const [tagKey, tagLocale] = tag ? tag.split("@") : [undefined, undefined];
  const locale: SiteLocale = tagLocale === "en" ? "en" : tagLocale === "el" ? "el" : state.nextLocale;
  const blips = descendants(cell, "blip");
  const wasLabelled = !(tagKey && KEY_LIKE.test(tagKey));
  state.nextLocale = "el";
  if (wasLabelled) {
    if (text === "" || state.label === "") return;
    if (state.labelWarnings++ < MAX_LABEL_WARNINGS) {
      problems.push(warning("label_match", ui("Η γραμμή «{label}» αναγνωρίστηκε από την ετικέτα της, όχι από το κλειδί.", { label: state.label.slice(0, 60) }), location));
    }
    state.entries.push({ key: "", locale, text, location, label: state.label });
    return;
  }
  const entry: RawEntry = { key: tagKey as string, locale, text, location };
  state.entries.push(entry);
  if (locale === "en") state.withEnglish.add(entry.key);
  for (const blip of blips) {
    if (state.blipsSeen++ % DEADLINE_CHECK_EVERY_PICTURES === 0) checkDeadline(deadline, FORMAT);
    if (state.photos.length > QUICKSTART_LIMITS.maxPhotos) break;
    const relationship = relationships.get(attr(blip, "embed") ?? "");
    if (!relationship || relationship.external || !opened.zip.has(relationship.target)) {
      problems.push(warning("photo_unreadable", ui("Μια εικόνα του αρχείου δεν αντιστοιχεί σε πεδίο φωτογραφίας ή δεν διαβάζεται."), location));
      continue;
    }
    const bytes = opened.zip.read(relationship.target);
    const mime = photoMime(bytes);
    if (!mime) {
      problems.push(warning("photo_unreadable", ui("Μια εικόνα του αρχείου δεν αντιστοιχεί σε πεδίο φωτογραφίας ή δεν διαβάζεται."), location));
      continue;
    }
    // The file name written in the box names the photo; an empty box is named by its field.
    const name = embeddedPhotoName(entry.text, entry.key, mime);
    if (entry.text === "") entry.text = name;
    state.photos.push({ name, bytes, forKey: entry.key, location });
  }
}

/** A field without an English box still reads as a Greek entry and an empty English one (the contract of the grid readers). */
function withEnglishEntries(state: BoxReading): RawEntry[] {
  const result: RawEntry[] = [];
  for (const entry of state.entries) {
    result.push(entry);
    if (entry.key !== "" && entry.locale === "el" && !state.withEnglish.has(entry.key) && !HEADER_KEYS.includes(entry.key as (typeof HEADER_KEYS)[number])) {
      result.push({ key: entry.key, locale: "en", text: "", location: entry.location });
    }
  }
  return result;
}

async function read(bytes: Uint8Array, context: ReadContext): Promise<{ entries: RawEntry[]; photos: RawPhoto[]; problems: QuickstartProblem[] }> {
  const opened = openPackage(bytes, FORMAT, context.deadline);
  requireMainPart(opened, FORMAT, "word/document.xml", "wordprocessingml.document.main");
  const problems = opened.problems;
  const relationships = opened.relationshipsOf("word/document.xml");
  const document = opened.readXml("word/document.xml");
  const meta = metaEntries(opened);
  const gridEntries: RawEntry[] = [];
  const gridPhotos: RawPhoto[] = [];
  const state: BoxReading = { entries: [], photos: [], withEnglish: new Set(), boxNumber: 0, labelWarnings: 0, blipsSeen: 0, label: "", nextLocale: "el" };
  let heading: string | undefined;
  let pictureTotal = 0;
  for (const child of kids(kid(document, "body"))) {
    checkDeadline(context.deadline, FORMAT);
    const name = localName(child.name);
    if (name === "p") {
      const style = attr(kid(kid(child, "pPr"), "pStyle"), "val") ?? "";
      if (/^(Heading|heading)/.test(style)) heading = cellContent(child).trim() || heading;
      else noteParagraph(child, state);
      continue;
    }
    if (name !== "tbl") continue;
    if (isBoxTable(child)) {
      const boxRows = kids(child, "tr");
      // The row cap is per table, as for the earlier layout.
      if (boxRows.length > QUICKSTART_LIMITS.maxRows) throw tooManyRowsRefusal(FORMAT, boxRows.length);
      for (const row of boxRows) readBox(row, state, heading, relationships, opened, problems, context.deadline);
      continue;
    }
    // A table of several cells is the earlier layout: key, label, Greek, English, …
    const table = readTable(child, heading, relationships, opened, problems, context.deadline, pictureTotal + state.photos.length);
    pictureTotal += table.pictures.length;
    const grid = readGrid(table.rows, FORMAT, undefined, problems, context.deadline);
    for (const entry of grid.entries) entry.location = { ...entry.location, ...(heading ? { heading } : {}) };
    gridEntries.push(...grid.entries);
    gridPhotos.push(...attachPictures(grid, table.pictures, problems, FORMAT, context.deadline));
  }
  return { entries: [...meta, ...gridEntries, ...withEnglishEntries(state)], photos: [...gridPhotos, ...state.photos], problems };
}

export const DOCX_CODEC: QuickstartCodec = { format: FORMAT, write, read };
