/**
 * Bytes to text for the text formats (RS-QUICKSTART-FILE, plan §4.2): a UTF-8 or UTF-16 byte-order mark decides; with
 * none, valid UTF-8 is UTF-8, and anything else is read as Windows-1253 (Greek) with a warning. A NUL byte in a file
 * that is not UTF-16 means it is not a text file at all.
 */
import type { UiLanguage } from "@/lib/ui-text";
import { refusal, say, warning } from "./quickstart-model";
import { QUICKSTART_LIMITS, type QuickstartFormat, type QuickstartProblem } from "./quickstart-types";

type DecodedText = { text: string; problems: QuickstartProblem[]; refused: boolean };

const UTF8_BOM = [0xef, 0xbb, 0xbf] as const;

/** The byte count a refusal quotes, in the unit a person reads. */
export function sizeWords(bytes: number): string {
  const mebibytes = bytes / (1024 * 1024);
  return mebibytes >= 1 ? `${Math.round(mebibytes)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function decodeUtf16(bytes: Uint8Array, littleEndian: boolean): string {
  return new TextDecoder(littleEndian ? "utf-16le" : "utf-16be").decode(bytes.subarray(2));
}

/** `bytes` as text; a refusal when it is too large or binary. */
export function decodeText(bytes: Uint8Array, format: QuickstartFormat, language: UiLanguage): DecodedText {
  const location = { format };
  if (bytes.length > QUICKSTART_LIMITS.maxTextBytes) {
    const problem = refusal(language, "too_large", say(language, "Το αρχείο είναι μεγαλύτερο από {size}.", { size: sizeWords(QUICKSTART_LIMITS.maxTextBytes) }), { location });
    return { text: "", problems: [problem], refused: true };
  }
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return { text: decodeUtf16(bytes, true), problems: [], refused: false };
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return { text: decodeUtf16(bytes, false), problems: [], refused: false };
  if (bytes.includes(0)) {
    const problem = refusal(language, "binary_text", say(language, "Το αρχείο δεν είναι αρχείο κειμένου."), { location });
    return { text: "", problems: [problem], refused: true };
  }
  const hasBom = UTF8_BOM.every((byte, index) => bytes[index] === byte);
  const body = hasBom ? bytes.subarray(UTF8_BOM.length) : bytes;
  try {
    return { text: new TextDecoder("utf-8", { fatal: true }).decode(body), problems: [], refused: false };
  } catch {
    const problem = warning(language, "encoding_guessed", say(language, "Η κωδικοποίηση του αρχείου δεν ήταν UTF-8· διαβάστηκε ως ελληνική (Windows-1253)."), { location });
    return { text: new TextDecoder("windows-1253").decode(body), problems: [problem], refused: false };
  }
}
