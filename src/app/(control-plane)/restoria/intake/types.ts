/**
 * Shared types for the intake-import surface (plan 06 §3.1, todos/p06-05:
 * "operator-owned intake-form site, Worker, and Restoria import").
 *
 * ── Why `seed: SeedIntake`, not a second identity/contact/presence shape ──
 * `../provisioning/content-seed.ts` already defines `SeedIntake` — the exact
 * identity/contact/presence facts `buildSeededContent` overlays onto a
 * template preset (p06-07). That module's own docblock draws a deliberate
 * line: the template preset supplies page composition, `practice` and theme
 * *shape*; intake supplies identity/contact/presence *facts*
 * (`content-seed.test.ts` asserts `practice` comes through an overlay
 * untouched). This module reuses `SeedIntake` verbatim for that
 * portion of the intake payload — never a parallel identity/contact/presence
 * type — so a `PipelineEntry`'s `facts.seed` is, byte for byte, already the
 * argument `buildSeededContent` expects.
 *
 * `items` (services) and `photos` intentionally sit OUTSIDE
 * `SeedIntake`: they are not identity/contact/presence facts, and
 * `practice` is template shape the intake step must not touch
 * (see above) — p06-05's own scope is "collect + validate + store", not
 * "seed the practice", so these travel as plain reference data on
 * `IntakeFacts` for a human (or a later todo) to use, not as a `SeedIntake`
 * extension.
 */
import type { Vertical } from "@/lib/schema";
import type { SeedIntake } from "../provisioning/content-seed";

/** The verticals an intake can be for: the engine's supported ones (`SUPPORTED_VERTICALS`). */
export type { Vertical };

/** One service the prospective client listed. Deliberately plain strings, not `Localized` — these never flow
 *  through `ContentSchema` in this todo (see this file's docblock); a later
 *  provisioning/editing step is what turns them into real practice
 *  entries, and can translate/structure them then. */
interface IntakeItem {
  readonly name: string;
  readonly price?: string;
  readonly description?: string;
}

/** One photo the intake form collected. The bytes travel as an email
 *  attachment (see the intake-form repo's own `src/worker/email.ts`); this
 *  is just the reference the operator sees inside the payload, matched to
 *  the attachment by `filename`. */
interface IntakePhoto {
  readonly filename: string;
  readonly caption?: string;
}

/** The full structured payload an intake submission produces — what the
 *  intake-form Worker emails the operator, and what «Από αρχείο…» reads
 *  (`../lib/client-file-kind.ts`; the old import page and its `payload.ts` are gone, UXF-11). Field set matches todos/p06-05's own list:
 *  business name/hours/contact (`seed`), services (`items`),
 *  photos (`photos`), and the per-vertical `presence` platform links
 *  (`seed.presence`). */
export interface IntakeFacts {
  readonly vertical: Vertical;
  readonly seed: SeedIntake;
  readonly items: readonly IntakeItem[];
  readonly photos: readonly IntakePhoto[];
  /** ISO timestamp the intake-form Worker stamped the submission with. */
  readonly submittedAt: string;
  /** Freeform operator/prospect notes, if the form collected any. */
  readonly notes?: string;
}

/** p06-12's own dashboard stage names (never built). This module only defines and stores the value. */
const PIPELINE_STAGES = ["Intake pending", "Ready to build"] as const;
export type PipelineStage = (typeof PIPELINE_STAGES)[number];

/** One row of the control-plane's minimal pipeline state (`./pipeline-store.
 *  ts`), keyed by the operator-assigned client slug. */
export interface PipelineEntry {
  readonly slug: string;
  readonly vertical: Vertical;
  readonly stage: PipelineStage;
  readonly facts: IntakeFacts;
  /** Empty once `stage` is "Ready to build" — populated (and `stage` left at
   *  "Intake pending") when `../provisioning/content-seed.ts`'s own
   *  `buildSeededContent` rejected `facts.seed`, or a p06-05-specific check
   *  failed (the old import's `validate.ts`, removed with UXF-11). */
  readonly validationErrors: readonly string[];
  /** A plan-02 discovery record id/URL the operator typed in, purely for
   *  their own cross-reference — plan-02 doesn't exist yet (soft dependency,
   *  todos/p06-05's own scope note), so this is never looked up or
   *  validated against anything, just stored. */
  readonly discoveryRef: string | null;
  /** The demo site made from this record («Δείγμα ιστότοπου από την εγγραφή», RS-FOLLOW-INTAKE-DEMO), `null` until
   *  one is made. A re-import of the same slug keeps it, so one record never makes two sites. */
  readonly siteSlug: string | null;
  readonly createdAt: string;
  readonly updatedAt: string;
}
