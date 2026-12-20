import { readdirSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";

/** The editor frame's own files: `editor-shell.tsx` and the hooks and parts it is composed of (`shell/`). */
const SHELL_FILE = "src/app/admin/editor-shell.tsx";
const SHELL_FOLDER = "src/app/admin/shell";

/**
 * The editor frame's source as one text, with LF line ends (plan 45, E6): the frame was split into `shell/*`, so a
 * test that pins how the frame does something reads all of its files, wherever the code now lives.
 */
export function editorShellSource(): string {
  const root = process.cwd();
  const folder = resolve(root, SHELL_FOLDER);
  const parts = readdirSync(folder)
    .filter((name) => /\.tsx?$/.test(name) && !/\.test\.tsx?$/.test(name))
    .sort()
    .map((name) => join(folder, name));
  return [resolve(root, SHELL_FILE), ...parts].map((file) => readFileSync(file, "utf8").replace(/\r\n/g, "\n")).join("\n");
}
