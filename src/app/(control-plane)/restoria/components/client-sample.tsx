"use client";

import { useId, useState } from "react";
import { ui } from "@/lib/ui-text";
import { NewTabNote, withNewTabNote } from "./new-tab-note";
import {
  EDIT_SAMPLE_LABEL,
  fileSizeLabel,
  OPEN_LABEL,
  SAME_LOOK_LABEL,
  SAMPLE_AGAIN_BUTTON,
  SAMPLE_BUTTON,
  SAMPLE_DONE,
  SAMPLE_HINT,
  SAMPLE_RUNNING,
  SAMPLE_TITLE,
  sampleLine,
  VIEW_SAMPLE_LABEL,
} from "../lib/clients-copy";
import type { DetailPatch } from "../lib/client-selection";
import { siteEditorPath } from "../lib/dashboard-copy";
import { clientRequest, makeSampleRequest, sampleFileUrl, type ClientPageData } from "./client-api";

/**
 * «Δείγμα ιστότοπου» of one client (plan 39 task 6): the button that makes (or makes again) his draft site and its
 * files, the look's variation number, and each file with «Άνοιγμα» (a new tab). The desktop screenshot is shown too.
 */
export function ClientSample({ detail, onChanged }: { detail: ClientPageData; onChanged: (clientId: number, patch: DetailPatch) => void }) {
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  /** «Ίδια παραλλαγή εμφάνισης»: «Νέο δείγμα» keeps the look number it has now. */
  const [sameLook, setSameLook] = useState(false);
  const { client } = detail;
  // While a new sample is made the previous files are being replaced: none is offered meanwhile.
  const files = busy ? [] : detail.files;
  const desktop = files.find((file) => file.name === "desktop.png");

  async function make() {
    if (busy) return;
    setBusy(true);
    setProblem(null);
    setStatus(SAMPLE_RUNNING);
    const keptSeed = sameLook && client.sampleSeed !== null ? client.sampleSeed : undefined;
    const result = await makeSampleRequest(client.id, keptSeed);
    setBusy(false);
    if (!result.ok) {
      setStatus("");
      setProblem(result.message);
      // The previous files may already be gone: list what is there now.
      const fresh = await clientRequest(client.id);
      if (fresh.ok) onChanged(client.id, fresh.value);
      return;
    }
    setStatus(SAMPLE_DONE);
    setProblem(result.value.problem);
    onChanged(client.id, { client: result.value.client, files: result.value.files });
  }

  return (
    <section aria-labelledby={`${id}-heading`}>
      <h4 id={`${id}-heading`}>{ui(SAMPLE_TITLE)}</h4>
      <p id={`${id}-hint`} className="cp-clients-hint">
        {ui(SAMPLE_HINT)}
      </p>
      {client.sampleSlug ? <p className="cp-muted">{ui(sampleLine(client.sampleSeed, client.sampleSlug))}</p> : null}
      <ClientSampleActions id={id} busy={busy} client={client} sameLook={sameLook} onSameLookChange={setSameLook} onMake={() => void make()} />
      <p role="status" className="cp-muted">
        {ui(status)}
      </p>
      {problem ? (
        <p className="cp-clients-error" role="alert">
          {ui(problem)}
        </p>
      ) : null}
      <ClientSampleFiles clientId={client.id} files={files} />
      <ClientSampleShot clientId={client.id} desktop={desktop} />
    </section>
  );
}

/** The buttons: make the sample (again), keep its look number, and open it in the editor or its view. */
function ClientSampleActions({
  id,
  busy,
  client,
  sameLook,
  onSameLookChange,
  onMake,
}: {
  id: string;
  busy: boolean;
  client: ClientPageData["client"];
  sameLook: boolean;
  onSameLookChange: (sameLook: boolean) => void;
  onMake: () => void;
}) {
  return (
    <div className="cp-dash-actions">
      <button type="button" className="cp-button" aria-describedby={`${id}-hint`} aria-disabled={busy || undefined} onClick={onMake}>
        {ui(client.sampleSlug ? SAMPLE_AGAIN_BUTTON : SAMPLE_BUTTON)}
      </button>
      {client.sampleSeed !== null ? (
        <label className="cp-clients-check">
          <input type="checkbox" checked={sameLook} onChange={(event) => onSameLookChange(event.target.checked)} />
          {ui(SAME_LOOK_LABEL)}
        </label>
      ) : null}
      {client.sampleSlug ? (
        <>
          <a className="cp-button" href={siteEditorPath(client.sampleSlug)}>
            {ui(EDIT_SAMPLE_LABEL)}
          </a>
          <a className="cp-button" href={`${siteEditorPath(client.sampleSlug)}/view`} target="_blank" rel="noreferrer">
            {ui(VIEW_SAMPLE_LABEL)}
            <NewTabNote />
          </a>
        </>
      ) : null}
    </div>
  );
}

/** Each file of the sample, with «Άνοιγμα» (a new tab). */
function ClientSampleFiles({ clientId, files }: { clientId: number; files: ClientPageData["files"] }) {
  if (files.length === 0) return null;
  return (
    <ul className="cp-clients-files">
      {files.map((file) => (
        <li key={file.name}>
          <span>
            {ui(file.label)} · {fileSizeLabel(file.bytes)}
          </span>
          <a className="cp-button" href={sampleFileUrl(clientId, file.name)} target="_blank" rel="noreferrer" aria-label={withNewTabNote(`${ui(OPEN_LABEL)}: ${ui(file.label)}`)}>
            {ui(OPEN_LABEL)}
            <NewTabNote />
          </a>
        </li>
      ))}
    </ul>
  );
}

/** The desktop screenshot, when the sample has one. */
function ClientSampleShot({ clientId, desktop }: { clientId: number; desktop: ClientPageData["files"][number] | undefined }) {
  if (!desktop) return null;
  return (
    // eslint-disable-next-line @next/next/no-img-element -- a local file of this editor, shown as it is
    <img className="cp-clients-shot" src={`${sampleFileUrl(clientId, desktop.name)}?v=${encodeURIComponent(desktop.madeAt)}`} alt="" width={683} height={450} />
  );
}
