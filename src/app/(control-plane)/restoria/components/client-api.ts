/**
 * The browser side of «Πελάτες» (plan 39 task 6): one small function per request of the clients screen, each
 * answering the value or the Greek sentence to show (`requestJson`, the dashboard's one request helper). Imports
 * only types from the server modules: this module ships to the browser.
 */
import { hasAnyAccount, type ClientAccounts } from "../lib/client-accounts";
import type { ClientDetail } from "../lib/clients";
import type { Client, ClientFields, ClientNextStep, ClientTask } from "../lib/client-rules";
import type { EmailTemplateId } from "../lib/clients-copy";
import type { MailAction, MailResult } from "../lib/client-mail";
import type { ClientEmailLog } from "../lib/client-rules";
import type { MailSettingsInput, MailSettingsStatus } from "../lib/mail-settings-rules";
import type { CleanupCandidate, CleanupResult } from "../lib/prospect-cleanup";
import type { SampleFile, SampleResult } from "../lib/prospect-sample";
import { requestJson, type ApiResultWithBody } from "./site-api";

/** One client as his panel shows him: his record, tasks, email log and sample files. */
export interface ClientPageData extends ClientDetail {
  readonly files: SampleFile[];
}

const CLIENTS_PATH = "/restoria/api/clients";

const clientPath = (id: number) => `${CLIENTS_PATH}/${id}`;
const hasClient = (body: Record<string, unknown>) => typeof body.client === "object" && body.client !== null;
const hasTasks = (body: Record<string, unknown>) => Array.isArray(body.tasks);

function detailOf(body: Record<string, unknown>): ClientPageData {
  const files = Array.isArray(body.files) ? (body.files as SampleFile[]) : [];
  return { client: body.client as Client, tasks: body.tasks as ClientTask[], emails: body.emails as ClientDetail["emails"], files };
}

/** One client with his tasks and email log. */
export function clientRequest(id: number): Promise<ApiResultWithBody<ClientPageData>> {
  return requestJson(clientPath(id), { method: "GET" }, detailOf, hasClient);
}

/** «Αποθήκευση» of a new client. */
export function createClientRequest(client: ClientFields): Promise<ApiResultWithBody<ClientPageData>> {
  return requestJson(CLIENTS_PATH, { method: "POST", body: { client } }, detailOf, hasClient);
}

/** «Αποθήκευση» of a client's fields. */
export function saveClientRequest(id: number, client: ClientFields, clientFile?: string | null): Promise<ApiResultWithBody<ClientPageData>> {
  return requestJson(clientPath(id), { method: "PATCH", body: { client, ...(clientFile ? { clientFile } : {}) } }, detailOf, hasClient);
}

/** «Διαγραφή» of a client (his tasks, email log and sample files too; never a site). */
export function deleteClientRequest(id: number): Promise<ApiResultWithBody<true>> {
  return requestJson(clientPath(id), { method: "DELETE" }, () => true as const);
}

const CLEANUP_PATH = `${CLIENTS_PATH}/cleanup`;

/** «Εκκαθάριση…»: the old prospects it may delete now. */
export function cleanupCandidatesRequest(): Promise<ApiResultWithBody<CleanupCandidate[]>> {
  return requestJson(CLEANUP_PATH, { method: "GET" }, (body) => body.candidates as CleanupCandidate[], (body) => Array.isArray(body.candidates));
}

/** «Διαγραφή» in «Εκκαθάριση…»: the clients the dialog listed. */
export function cleanupRequest(ids: readonly number[]): Promise<ApiResultWithBody<CleanupResult>> {
  return requestJson(CLEANUP_PATH, { method: "POST", body: { ids } }, (body) => body as unknown as CleanupResult, (body) => Array.isArray(body.deletedIds));
}

/**
 * After «Δημιουργία ιστότοπου»: the record's «Ιστότοπος» becomes the new site (read first, so no other field changes).
 * `accounts`: the «Λογαριασμοί» typed in «Νέος πελάτης…», which replace the record's when any is written.
 */
export async function linkClientSiteRequest(id: number, siteSlug: string, accounts?: ClientAccounts, clientFile?: string | null): Promise<ApiResultWithBody<ClientPageData>> {
  const current = await clientRequest(id);
  if (!current.ok) return current;
  const { name, status, specialtyId, city, email, phone, notes } = current.value.client;
  const keptAccounts = accounts && hasAnyAccount(accounts) ? accounts : current.value.client.accounts;
  return saveClientRequest(id, { name, status, specialtyId, city, email, phone, notes, siteSlug, accounts: keptAccounts }, clientFile);
}

/** After «Νέος πελάτης…» made a site: its client's record, made or (the same site, e-mail or name) linked. */
export function linkOrCreateClientRequest(client: ClientFields, clientFile?: string | null): Promise<ApiResultWithBody<ClientPageData>> {
  return requestJson(`${CLIENTS_PATH}/for-site`, { method: "POST", body: { client, ...(clientFile ? { clientFile } : {}) } }, detailOf, hasClient);
}

/** A tasks answer: the client's tasks and his «next step» after the change (the list row's, UXF2-B12-A). */
export interface TasksAnswer {
  readonly tasks: ClientTask[];
  readonly nextStep: ClientNextStep | null;
}

function tasksAnswerOf(body: Record<string, unknown>): TasksAnswer {
  return { tasks: body.tasks as ClientTask[], nextStep: (body.nextStep ?? null) as ClientNextStep | null };
}

/** «Προσθήκη» of an own task. */
export function addTaskRequest(id: number, task: { title: string; dueDate: string }): Promise<ApiResultWithBody<TasksAnswer>> {
  return requestJson(`${clientPath(id)}/tasks`, { method: "POST", body: task }, tasksAnswerOf, hasTasks);
}

/** Tick or untick a task. */
export function setTaskDoneRequest(id: number, taskId: number, done: boolean): Promise<ApiResultWithBody<TasksAnswer>> {
  return requestJson(`${clientPath(id)}/tasks`, { method: "PATCH", body: { taskId, done } }, tasksAnswerOf, hasTasks);
}

/** «Αφαίρεση» of an own task. */
export function removeTaskRequest(id: number, taskId: number): Promise<ApiResultWithBody<TasksAnswer>> {
  return requestJson(`${clientPath(id)}/tasks?task=${taskId}`, { method: "DELETE" }, tasksAnswerOf, hasTasks);
}

/** «Δείγμα ιστότοπου»: make (or make again) the client's draft site and its files; `seed` keeps that look. */
export function makeSampleRequest(id: number, seed?: number): Promise<ApiResultWithBody<SampleResult>> {
  const body = seed === undefined ? {} : { seed };
  return requestJson(`${clientPath(id)}/sample`, { method: "POST", body }, (answer) => answer as unknown as SampleResult, hasClient);
}

/** Where «Άνοιγμα» opens a sample file. */
export function sampleFileUrl(id: number, name: string): string {
  return `${clientPath(id)}/files/${encodeURIComponent(name)}`;
}

/** What an email action answers (`MailResult`), and the client's email log now. */
export interface MailAnswer extends MailResult {
  readonly emails: ClientEmailLog[];
}

/** «Άνοιγμα email» (`draft`), «Αποθήκευση ως αρχείο (.eml)» (`download`), «Αποστολή» (`send`), or the text to copy (`preview`). */
export function mailRequest(id: number, action: MailAction, template: EmailTemplateId): Promise<ApiResultWithBody<MailAnswer>> {
  return requestJson(`${clientPath(id)}/email`, { method: "POST", body: { action, template } }, (body) => body as unknown as MailAnswer, (body) => typeof body.preview === "object");
}

/** «Ρυθμίσεις email» as stored (never the password), and whether the email package is installed. */
export type MailSettingsAnswer = MailSettingsStatus & { readonly mailerInstalled: boolean };

const MAIL_SETTINGS_PATH = "/restoria/api/mail-settings";
const hasStatus = (body: Record<string, unknown>) => typeof body.passwordSet === "boolean";

export function mailSettingsRequest(): Promise<ApiResultWithBody<MailSettingsAnswer>> {
  return requestJson(MAIL_SETTINGS_PATH, { method: "GET" }, (body) => body as unknown as MailSettingsAnswer, hasStatus);
}

/** What «Δοκιμή σύνδεσης» answers: whether the mailbox let us in, and the sentence to show. */
export interface MailTestAnswer {
  readonly works: boolean;
  readonly message: string;
}

/** Log in with the form's values (and the stored password when the box is empty); nothing is saved or sent. */
export function testMailConnectionRequest(input: MailSettingsInput): Promise<ApiResultWithBody<MailTestAnswer>> {
  return requestJson(
    MAIL_SETTINGS_PATH,
    { method: "POST", body: { ...input, action: "test" } },
    (body) => ({ works: body.works === true, message: String(body.message) }),
    (body) => typeof body.works === "boolean" && typeof body.message === "string",
  );
}

export function saveMailSettingsRequest(input: MailSettingsInput): Promise<ApiResultWithBody<MailSettingsAnswer>> {
  return requestJson(MAIL_SETTINGS_PATH, { method: "POST", body: input }, (body) => body as unknown as MailSettingsAnswer, hasStatus);
}
