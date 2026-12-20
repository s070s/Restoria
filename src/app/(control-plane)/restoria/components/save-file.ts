/** Hand a text file to the browser as a download, with no page change (an email draft, a handover pack). */

/** How long the browser keeps a download's file address before it is freed. */
const DOWNLOAD_URL_LIFETIME_MS = 60_000;

export function saveFile(file: { name: string; text: string }, type: string): void {
  const url = URL.createObjectURL(new Blob([file.text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = file.name;
  link.click();
  window.setTimeout(() => URL.revokeObjectURL(url), DOWNLOAD_URL_LIFETIME_MS);
}
