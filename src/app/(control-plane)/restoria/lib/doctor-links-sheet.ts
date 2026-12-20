/**
 * The Doctor's link sheet (RS-AUTO-05-e): one printed Greek page with the pages the Doctor uses for his site and what each
 * is for. Links only: it never asks for or mentions a password, a code or a key value. The site's own two links are left
 * out while the site has no public address yet. Greek only, because the Doctor reads Greek; the English entries exist
 * for the interface lint.
 *
 * Imported by client components: no server module (`control-plane-gate.test.ts`).
 */

export interface DoctorLinksSite {
  readonly displayName: string;
  /** The published address (`https://…`), or `null` before the first publish. */
  readonly address: string | null;
}

export interface DoctorLink {
  readonly title: string;
  readonly url: string;
  readonly purpose: string;
}

const CLOUDFLARE_DASHBOARD = "https://dash.cloudflare.com";
const CLOUDFLARE_TOKENS = "https://dash.cloudflare.com/profile/api-tokens";
const BREVO_APP = "https://app.brevo.com";

export const DOCTOR_SHEET_TITLE = "Οι σύνδεσμοί σας: {name}";
export const DOCTOR_SHEET_INTRO = "Οι σελίδες που χρησιμοποιείτε για τον ιστότοπό σας και τι κάνει η καθεμία.";

/** The rows of the sheet, in the order the Doctor needs them. */
export function doctorLinks(site: DoctorLinksSite): DoctorLink[] {
  const links: DoctorLink[] = [];
  const address = site.address?.replace(/\/+$/, "") ?? null;
  if (address) {
    links.push({ title: "Ο ιστότοπός σας", url: address, purpose: "Η δημοσιευμένη σελίδα του ιατρείου σας, όπως τη βλέπουν οι ασθενείς." });
    links.push({ title: "Διαχείριση κειμένων και φωτογραφιών", url: `${address}/admin`, purpose: "Εδώ αλλάζετε τα κείμενα και τις φωτογραφίες του ιστότοπού σας." });
  }
  links.push({ title: "Ο λογαριασμός σας στο Cloudflare", url: CLOUDFLARE_DASHBOARD, purpose: "Εκεί φιλοξενείται ο ιστότοπός σας· τον ανοίγετε όταν σας το ζητήσουμε." });
  links.push({ title: "Κλειδιά API του Cloudflare", url: CLOUDFLARE_TOKENS, purpose: "Για νέο κλειδί κατασκευής του ιστότοπου, μαζί μας." });
  links.push({ title: "Ο λογαριασμός σας στο Brevo", url: BREVO_APP, purpose: "Το newsletter του ιστότοπου· μπείτε μία φορά κάθε τέσσερις μήνες για να μείνει ενεργός." });
  return links;
}

function escapeHtml(text: string): string {
  return text.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");
}

const PRINT_STYLES =
  "@page{size:A4;margin:16mm}body{font-family:system-ui,Segoe UI,Arial,sans-serif;font-size:12pt;line-height:1.45;color:#000}" +
  "h1{font-size:18pt;margin:0 0 8pt}dl{margin:12pt 0 0}dt{font-weight:600;margin-top:10pt}dd{margin:2pt 0 0}" +
  ".url{font-family:Consolas,monospace;font-weight:600;word-break:break-all}";

/** The printable page, in Greek. Plain HTML with no script. */
export function doctorLinksSheetHtml(site: DoctorLinksSite): string {
  const title = DOCTOR_SHEET_TITLE.replace("{name}", site.displayName);
  const rows = doctorLinks(site)
    .map((link) => `<dt>${escapeHtml(link.title)}</dt><dd class="url">${escapeHtml(link.url)}</dd><dd>${escapeHtml(link.purpose)}</dd>`)
    .join("");
  return `<!doctype html><html lang="el"><head><meta charset="utf-8"><title>${escapeHtml(title)}</title><style>${PRINT_STYLES}</style></head><body><h1>${escapeHtml(title)}</h1><p>${escapeHtml(DOCTOR_SHEET_INTRO)}</p><dl>${rows}</dl></body></html>`;
}
