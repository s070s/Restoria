/**
 * The codecs by format and how a file's format is found (RS-QUICKSTART-FILE, plan §4.2): by its extension, checked
 * against its first bytes, so a `.docx` that is really a PDF is refused naming both.
 */
import type { UiLanguage } from "@/lib/ui-text";
import { csvCodec, tsvCodec } from "./quickstart-delimited";
import { currentLanguage, refusal, say } from "./quickstart-model";
import { jsonCodec } from "./quickstart-nested";
import { OFFICE_CODECS } from "./quickstart-office";
import { mdCodec, txtCodec } from "./quickstart-plain";
import { tomlCodec } from "./quickstart-toml";
import { xmlCodec } from "./quickstart-xml";
import { yamlCodec } from "./quickstart-yaml";
import {
  FORMAT_EXTENSIONS,
  MACRO_EXTENSIONS,
  QUICKSTART_FORMATS,
  QuickstartRefusal,
  type QuickstartCodec,
  type QuickstartFormat,
} from "./quickstart-types";

const TEXT_CODECS: Partial<Record<QuickstartFormat, QuickstartCodec>> = {
  csv: csvCodec,
  tsv: tsvCodec,
  txt: txtCodec,
  md: mdCodec,
  json: jsonCodec,
  yaml: yamlCodec,
  toml: tomlCodec,
  xml: xmlCodec,
};

/** Every codec there is now: the text codecs and the ones `OFFICE_CODECS` holds. */
export function codecFor(format: QuickstartFormat): QuickstartCodec | undefined {
  return TEXT_CODECS[format] ?? OFFICE_CODECS[format as keyof typeof OFFICE_CODECS];
}

type Signature = "zip" | "pdf" | "ole" | "text";

const SIGNATURE_OF: Readonly<Record<QuickstartFormat, Signature>> = {
  docx: "zip", odt: "zip", xlsx: "zip", ods: "zip", xls: "ole", pdf: "pdf",
  csv: "text", tsv: "text", txt: "text", md: "text", json: "text", yaml: "text", toml: "text", xml: "text",
};

const startsWith = (bytes: Uint8Array, prefix: readonly number[]): boolean => prefix.every((byte, index) => bytes[index] === byte);

/** What the first bytes say a file is. */
export function signatureOf(bytes: Uint8Array): Signature {
  if (startsWith(bytes, [0x50, 0x4b, 0x03, 0x04])) return "zip";
  if (startsWith(bytes, [0x25, 0x50, 0x44, 0x46, 0x2d])) return "pdf";
  if (startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0])) return "ole";
  return "text";
}

/** What a file's first bytes say it is, as Greek text (the editor's language comes from `say`); the format names stay as they are. */
const SIGNATURE_NAME: Readonly<Record<Signature, string>> = { zip: "zip (docx, odt, xlsx, ods)", pdf: "PDF", ole: "Excel 97 (xls)", text: "απλό κείμενο" };

/** A file of no bytes, or only spaces, tabs, CR and LF. */
function isBlank(bytes: Uint8Array): boolean {
  return bytes.every((byte) => byte === 0x20 || byte === 0x09 || byte === 0x0d || byte === 0x0a);
}

export function extensionOf(fileName: string): string {
  const dot = fileName.lastIndexOf(".");
  return dot === -1 ? "" : fileName.slice(dot).toLowerCase();
}

/**
 * The format of a data file. Throws `QuickstartRefusal`: `empty_file` for a file with nothing in it, `macro` for a macro-enabled office file, `unknown_format` for
 * an extension that is none of the 14, `wrong_format` when the first bytes are not what the extension promises.
 */
export function detectFormat(fileName: string, bytes: Uint8Array, language: UiLanguage = currentLanguage()): QuickstartFormat {
  const extension = extensionOf(fileName);
  if (isBlank(bytes)) {
    throw new QuickstartRefusal([refusal(language, "empty_file", say(language, "Το αρχείο «{name}» είναι κενό.", { name: fileName }))]);
  }
  if ((MACRO_EXTENSIONS as readonly string[]).includes(extension)) {
    throw new QuickstartRefusal([refusal(language, "macro", say(language, "Το αρχείο περιέχει μακροεντολές και δεν ανοίγει."))]);
  }
  const format = QUICKSTART_FORMATS.find((candidate) => FORMAT_EXTENSIONS[candidate].includes(extension));
  if (!format) {
    throw new QuickstartRefusal([refusal(language, "unknown_format", say(language, "Η κατάληξη «{extension}» δεν είναι μία από τις μορφές του αρχείου γρήγορης έναρξης.", { extension: extension || "—" }))]);
  }
  const found = signatureOf(bytes);
  if (found !== SIGNATURE_OF[format]) {
    const message = say(language, "Το αρχείο έχει κατάληξη {extension} αλλά το περιεχόμενό του είναι {found}.", { extension, found: say(language, SIGNATURE_NAME[found]) });
    throw new QuickstartRefusal([refusal(language, "wrong_format", message, { location: { format } })]);
  }
  return format;
}
