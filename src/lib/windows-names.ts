/**
 * One file or folder name that Windows can hold (SEC-002). Git for Windows refuses to check out a path with a
 * device name (`aux.png`, `con`, `com1.jpg` — whatever the extension, any case) or a name ending in a dot or a
 * space (`a./x.png`): the Owner's editor could then no longer clone, reset, upgrade or publish that site. The
 * Worker's staged media and the local editor's media upload (`src/worker/staged-media.ts`) refuse such a path;
 * a new upload's name gets a suffix instead (`src/lib/staged-media-paths.ts`).
 */

/**
 * Windows device names: the part of a name before its first dot must not be one of these. The Win32 file-naming rules
 * (Microsoft Learn, "Naming Files, Paths, and Namespaces") reserve COM0-COM9 and LPT0-LPT9, and the superscript digits
 * ¹ ² ³ count as digits there too (`COM¹`).
 */
const WINDOWS_DEVICE_NAME_RE = /^(con|prn|aux|nul|com[0-9¹²³]|lpt[0-9¹²³])$/i;

/** Whether `name` (one path segment, no slashes) is safe to check out on Windows. */
export function isWindowsSafeName(name: string): boolean {
  if (name.endsWith(".") || name.endsWith(" ")) return false;
  const beforeFirstDot = name.split(".")[0];
  // Windows also ignores trailing spaces before the extension: `aux .png` is the device too.
  return !WINDOWS_DEVICE_NAME_RE.test(beforeFirstDot.trimEnd());
}

/** Characters Windows refuses in a file name (the two path separators included: a name is one segment). */
const WINDOWS_FORBIDDEN_CHARACTERS = '<>:"/\\|?*';

/** First character code that is not a control character. */
const FIRST_PRINTABLE_CODE = 32;

/** Whether `name` can be one file name on Windows: a safe name (above) with no forbidden or control character. */
export function isWindowsSafeFileName(name: string): boolean {
  if (!isWindowsSafeName(name)) return false;
  // A loop, not a control-character regex, which the `no-control-regex` lint rule flags.
  for (const character of name) {
    if (WINDOWS_FORBIDDEN_CHARACTERS.includes(character)) return false;
    if (character.charCodeAt(0) < FIRST_PRINTABLE_CODE) return false;
  }
  return true;
}
