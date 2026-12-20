import { join, resolve } from "node:path";

/**
 * `RESTORIA_DATA_DIR`, else `<cwd>/data`: the folder of this computer's editor state (the database, the logs). A
 * packaged copy keeps it outside the program folder. One rule for `control-plane/lib/db.ts` and `slow-log.ts`.
 */
export function controlPlaneDataDir(): string {
  return resolve(process.env.RESTORIA_DATA_DIR || join(process.cwd(), "data"));
}
