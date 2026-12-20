import { ADMIN_COLORS as P } from "@/lib/admin-palette";

/** Read by screen readers, not shown: the badge's «Δημοσίευση:» and a dialog's live region while it is empty. */
const VISUALLY_HIDDEN_RULE =
  ".cp-visually-hidden { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }";

export const BADGE_STYLES = `
${VISUALLY_HIDDEN_RULE}
/* The pill itself is the kit's \`StatusPill\`; this paragraph only places it. */
.cp-publish-badge { align-self: flex-start; margin: 0.15rem 0 0; }
`;

export const PUBLISH_DIALOG_STYLES = `
${VISUALLY_HIDDEN_RULE}
.cp-done-title { display: flex; align-items: center; gap: 8px; margin: 0 0 0.75rem; font-weight: 700; color: ${P.ok}; }
.cp-done-steps { margin: 0.5rem 0; }
.cp-working { display: flex; align-items: center; gap: 8px; }
.cp-link-button { display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; }
.cp-banner-steps { margin: 0.4rem 0 0; font-size: var(--rs-text-sm); }
/* An upgrade's page differences: each view's picture before and after side by side, one column on a narrow screen. */
.cp-differences { max-height: 55vh; overflow: auto; margin: 0 0 0.75rem; }
.cp-difference h3 { margin: 0.75rem 0 0.35rem; font-size: 0.9rem; overflow-wrap: anywhere; }
.cp-difference-pair { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0.75rem; align-items: start; }
.cp-difference-pair figure { margin: 0; }
.cp-difference-pair figcaption { margin-bottom: 0.25rem; font-size: 0.8rem; color: ${P.muted}; }
.cp-difference-pair img { display: block; max-width: 100%; height: auto; border: 1px solid ${P.hairline}; }
@media (max-width: 640px) { .cp-difference-pair { grid-template-columns: minmax(0, 1fr); } }
.cp-done-steps > summary { cursor: pointer; color: ${P.muted}; }
.cp-publish-notice { margin: 0 0 0.75rem; padding: 0.5rem 0.75rem; border-radius: 8px; background: ${P.surfaceAlt}; font-size: 0.9rem; }
.cp-sentences { margin: 0 0 0.75rem; padding-left: 1.2rem; font-size: 0.9rem; }
.cp-sentences li { margin: 0.15rem 0; overflow-wrap: anywhere; }
.cp-bulk-lines { max-height: 40vh; overflow: auto; margin: 0 0 0.75rem; }
.cp-bulk-lines .cp-sentences { margin: 0; }
.cp-steps { list-style: none; margin: 0 0 0.75rem; padding: 0; display: grid; gap: 0.4rem; }
.cp-step { display: grid; grid-template-columns: 1fr auto; gap: 0.15rem 0.75rem; padding: 0.45rem 0.6rem; border: 1px solid ${P.hairline}; border-radius: 8px; font-size: 0.9rem; }
.cp-step-title { font-weight: 600; overflow-wrap: anywhere; }
.cp-step-state { font-size: 0.8rem; color: ${P.muted}; white-space: nowrap; }
.cp-step-will_create .cp-step-state, .cp-step-running .cp-step-state { color: ${P.accentInk}; font-weight: 600; }
.cp-step-needs_you { border-color: ${P.warnInk}; background: ${P.warnBg}; }
.cp-step-needs_you .cp-step-state { color: ${P.warnInk}; font-weight: 600; }
.cp-step-failed { border-color: ${P.danger}; background: ${P.dangerBg}; }
.cp-step-failed .cp-step-state { color: ${P.danger}; font-weight: 600; }
.cp-step-done .cp-step-state { color: ${P.ok}; font-weight: 600; }
.cp-step-detail, .cp-step-manual { grid-column: 1 / -1; color: ${P.muted}; overflow-wrap: anywhere; }
.cp-step-manual { color: ${P.ink}; }
/* A detail of several lines (an upgrade's «N commits πίσω» and its \`git diff --stat\`) keeps them apart. */
.cp-step-detail { white-space: pre-line; }
.cp-step a, .cp-sentences a, .cp-field-links a { color: ${P.accentInk}; }
.cp-field-links a { display: inline-flex; align-items: center; min-height: 44px; }
/* «Μετάβαση» as a button, inside an editor: it opens the field in place and looks like the link it replaces. */
.cp-go { min-height: 44px; display: inline-flex; align-items: center; padding: 0 0.5rem; background: none; border: 0; color: ${P.accentInk}; font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer; white-space: nowrap; }
.cp-field-links { margin: 0 0 0.75rem; padding-left: 1.2rem; font-size: 0.9rem; max-height: 40vh; overflow: auto; }
.cp-field-links li { margin: 0.2rem 0; overflow-wrap: anywhere; }
.cp-audit { margin: 0 0 0.75rem; padding: 0; list-style: none; max-height: 50vh; overflow: auto; font-size: 0.9rem; }
.cp-audit li { padding: 0.2rem 0; border-bottom: 1px solid ${P.hairline}; overflow-wrap: anywhere; }
.cp-audit summary { cursor: pointer; font-size: 0.8rem; }
/* Only the raw call behind the Details toggle is in the log font; the Owner's sentence is not (UXF-23). */
.cp-audit details [lang="en"] { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 0.8rem; }
.cp-audit-failed { color: ${P.danger}; }
.cp-choices { min-width: 0; margin: 0 0 0.9rem; padding: 0; border: 0; }
.cp-choices legend { padding: 0; margin: 0 0 0.3rem; font-weight: 600; font-size: 0.875rem; }
.cp-choice { display: flex; align-items: flex-start; gap: 0.5rem; min-height: 32px; padding: 0.2rem 0; cursor: pointer; }
.cp-choice input { flex: none; width: 18px; height: 18px; margin: 0.15rem 0 0; accent-color: ${P.ink}; }
.cp-form-alert { margin: 0 0 0.75rem; }
.cp-test-choice { margin: 0 0 0.75rem; }
.cp-test-choice .admin-dialog-hint { margin: 0 0 0 1.6rem; }
.admin-dialog-button[aria-disabled="true"] { opacity: 0.55; cursor: progress; }
.cp-words { margin: 0 0 0.75rem; display: grid; gap: 0.5rem; }
.cp-words-row dd { margin: 0.1rem 0 0; font-size: 0.9rem; }
.cp-words-link { margin: 0.75rem 0 0; }
/* A sentence about the footer's buttons, on its own line above them (the footer wraps): seen beside the button it explains. */
.cp-footer-hint { flex-basis: 100%; text-align: end; }
/* The status's closed «Τεχνικά στοιχεία»: commits and revisions for a technician (UXF2-B5-B). */
.cp-status-technical { margin: 0 0 0.75rem; }
.cp-status-technical summary { cursor: pointer; min-height: 24px; padding-block: 0.15rem; box-sizing: border-box; font-size: 0.9rem; }
/* The Doctor's key field, folded away while no step asks for it (UXF2-B5-F). */
.cp-doctor-key-fold { margin: 0 0 0.75rem; }
.cp-doctor-key-fold summary { cursor: pointer; min-height: 24px; padding-block: 0.15rem; box-sizing: border-box; }
@media (pointer: coarse) {
  .cp-choice { min-height: 44px; }
  .cp-status-technical summary { min-height: 44px; padding-block: 0.6rem; }
  .cp-doctor-key-fold summary { min-height: 44px; padding-block: 0.6rem; }
}
`;
