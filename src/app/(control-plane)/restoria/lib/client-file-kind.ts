/**
 * What a file picked at «Επιλογή αρχείου…» of «Νέος πελάτης…» is (UXF-11, one file door): a quick-start file (the
 * import dialog reads it), a client file (the sheet reads it) or the legacy intake JSON the intake form's Worker used
 * to email (mapped to a client file here, so the sheet reads it the same way). Pure: no disk, no network.
 */
import { presetFileFromIntake, type IntakeRecord } from "../intake/demo-preset";
import { readPickedFileText } from "./client-preset";
import { isRecord } from "./is-record";
import { isQuickstartJsonText } from "./quickstart-copy";

type ClientFileReading =
  | { readonly kind: "quickstart" }
  /** `text` is the file as it was: the client reader checks it and names every problem. */
  | { readonly kind: "client"; readonly text: string }
  /**
   * `text` is the intake's facts written as a client file; `notes` is the form's own note (the old page kept it in the
   * record's «Σημειώσεις», e.g. restoria-ingest's «not sent by the doctor»), `""` for none. The intake's colours
   * (`themeTokens`) have no place in the sheet or a client file, so they are not carried.
   */
  | { readonly kind: "intake"; readonly text: string; readonly notes: string };

/** The legacy intake JSON: the form's vertical and its `seed`, and none of the client file's `presetVersion`. */
function isLegacyIntake(parsed: unknown): parsed is Record<string, unknown> {
  return isRecord(parsed) && !("presetVersion" in parsed) && typeof parsed.vertical === "string" && isRecord(parsed.seed);
}

/** `text` of a .json file, told by its contents; anything the two JSON kinds do not claim goes to the client reader. */
export function readClientFileText(text: string): ClientFileReading {
  if (isQuickstartJsonText(text)) return { kind: "quickstart" };
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return { kind: "client", text };
  }
  if (!isLegacyIntake(parsed)) return { kind: "client", text };
  // The record's folder is a site folder name; here none is known, so the sheet derives it from the office's name.
  // The mapping never throws and passes a value of another shape on for the client reader to name.
  const file = presetFileFromIntake({ slug: "", facts: parsed as unknown as IntakeRecord["facts"] });
  delete file.slug;
  const notes = typeof parsed.notes === "string" ? parsed.notes.trim() : "";
  return { kind: "intake", text: JSON.stringify(file), notes };
}

/**
 * Whether a picked file is for the sheet itself (a client file or the legacy intake JSON) and not for the quick-start
 * import dialog (every other format, and a quick-start .json). A file that cannot be read stays with the dialog, which
 * says so in its own sentence.
 */
export async function isClientSheetFile(file: { readonly name: string; text(): Promise<string> }): Promise<boolean> {
  if (!isClientJsonName(file.name)) return false;
  const text = await readPickedFileText(file);
  return text !== null && readClientFileText(text).kind !== "quickstart";
}

/** Only a .json is read as text by the sheet; every other quick-start format (Word, Excel, CSV, a .zip, …) goes to the import dialog. */
export function isClientJsonName(fileName: string): boolean {
  return fileName.toLowerCase().endsWith(".json");
}
