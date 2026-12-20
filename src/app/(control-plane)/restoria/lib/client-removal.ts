/**
 * «Διαγραφή» of one client, in the order that keeps a failure retryable (CP-SITES-14): his files first (the sample
 * folder, then the client file of his site), the row last. A file another program holds then answers its error while the
 * client is still in the list, so the button can be pressed again; deleting the row first answered the disk error for a
 * client who was already gone, and a retry said «not found». His linked site and his sample site stay.
 */
import type { DatabaseSync } from "node:sqlite";
import { removeKeptClientFiles } from "./client-files";
import { deleteClient, readClientDetail } from "./clients";
import { getControlPlaneDb } from "./db";
import { removeClientSamples } from "./prospect-sample";

/** What is removed besides the row; a test hands in steps that fail. */
interface RemovalSteps {
  readonly removeSamples: (clientId: number) => void;
  readonly removeFiles: (db: DatabaseSync, clientId: number) => void;
}

const REAL_STEPS: RemovalSteps = { removeSamples: removeClientSamples, removeFiles: removeKeptClientFiles };

/** Removes client `clientId` with his files; throws `SiteError` 404 for a client that is not there, before any file is touched. */
export function removeClient(clientId: number, steps: RemovalSteps = REAL_STEPS, given?: DatabaseSync): void {
  const db = given ?? getControlPlaneDb();
  readClientDetail(clientId, db);
  steps.removeSamples(clientId);
  steps.removeFiles(db, clientId);
  deleteClient(clientId, db);
}
