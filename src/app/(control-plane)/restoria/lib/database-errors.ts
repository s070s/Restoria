/**
 * What an error from the client database (`control-plane.db`, `node:sqlite`) is and what the Owner is told (audit 17,
 * AUD-17-d-001): without it a damaged file answered the bare `io_error` (the editor's disk sentence) or an unnamed
 * server error page. Pure: the routes, the «Πελάτες» page and the tests read it; the caller passes the sentence through `ui()`.
 */

/** The `code` `node:sqlite` gives every SQLite error. */
const SQLITE_ERROR_CODE = "ERR_SQLITE_ERROR";
/** SQLite's primary result codes for a file that is not a database (26, `SQLITE_NOTADB`) or is malformed (11, `SQLITE_CORRUPT`). */
const DAMAGED_PRIMARY_CODES: readonly number[] = [11, 26];
/** The extended result code keeps the primary one in its low byte. */
const PRIMARY_CODE_MASK = 0xff;

export const DATABASE_DAMAGED_SENTENCE =
  "Η λίστα πελατών (το αρχείο control-plane.db) δεν διαβάζεται· μπορεί να έχει χαλάσει. Η επεξεργασία των ιστότοπων συνεχίζει κανονικά. Κλείστε τον επεξεργαστή και επαναφέρετε τη λίστα από το ημερήσιο αντίγραφο ασφαλείας (npm run client-restore).";
export const DATABASE_UNAVAILABLE_SENTENCE =
  "Η λίστα πελατών (το αρχείο control-plane.db) δεν μπόρεσε να διαβαστεί ή να γραφτεί. Η επεξεργασία των ιστότοπων συνεχίζει κανονικά. Δοκιμάστε ξανά σε λίγο· αν επαναληφθεί, βεβαιωθείτε ότι ο φάκελος δεδομένων δεν είναι ανοιχτός σε άλλο πρόγραμμα.";

/** An error `node:sqlite` threw. */
export function isDatabaseError(err: unknown): boolean {
  return err instanceof Error && (err as { code?: unknown }).code === SQLITE_ERROR_CODE;
}

/** The Greek sentence for a database error: the damaged-file one for a primary code 11 or 26, else the unavailable one. */
export function databaseErrorSentence(err: unknown): string {
  const errcode = err instanceof Error ? (err as { errcode?: unknown }).errcode : undefined;
  const primary = typeof errcode === "number" ? errcode & PRIMARY_CODE_MASK : null;
  return primary !== null && DAMAGED_PRIMARY_CODES.includes(primary) ? DATABASE_DAMAGED_SENTENCE : DATABASE_UNAVAILABLE_SENTENCE;
}
