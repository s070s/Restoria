"use client";

import { useEffect, useId, useRef, useState } from "react";
import { HERO_BLURS, resolveHeroBlur, type HeroBlur } from "@/lib/doctor-hero";
import { ui } from "@/lib/ui-text";
import { MediaPathField } from "./field-kit";
import { useBlurPhoto } from "./media-context";

/**
 * The top section's photo with its blur (DRK1112, RS-HERO-BLUR-BG): the picker for the photo and, under it, how blurred
 * it is behind the text. The editor's server makes the blurred copy once and the section draws that copy
 * (`background`); the photo it came from (`sourceField`) and the strength (`levelField`) are kept next to it, so the
 * strength can change, or the sharp photo come back, without picking the photo again. The three props are written
 * together, never one without the others.
 *
 * Picking a photo while a blur is on blurs the new photo the same way; if the copy cannot be made the photo is used
 * as it is, with the reason shown, so a pick is never lost.
 */

/** The strengths as the owner reads them. */
const BLUR_LABELS: Record<HeroBlur, string> = {
  none: "Καθόλου",
  soft: "Απαλό",
  strong: "Έντονο",
};

/** `props` with the three props of the photo written together; the two helpers are dropped when the photo is plain (`level` none, or no source). */
export function withPhoto(props: Record<string, unknown>, keys: { field: string; sourceField: string; levelField: string }, photo: string | null, source: string | null, level: HeroBlur) {
  const next: Record<string, unknown> = { ...props, [keys.field]: photo };
  if (source === null || level === "none") {
    delete next[keys.sourceField];
    delete next[keys.levelField];
  } else {
    next[keys.sourceField] = source;
    next[keys.levelField] = level;
  }
  return next;
}

/** The photo the owner chose, as the picker shows it: the source while a blur is on, else the stored photo; `null` when there is none. */
export function shownPhoto(props: Record<string, unknown>, keys: { field: string; sourceField: string; levelField: string }): string | null {
  const source = props[keys.sourceField];
  if (resolveHeroBlur(props[keys.levelField]) !== "none" && typeof source === "string" && source !== "") return source;
  const stored = props[keys.field];
  return typeof stored === "string" && stored !== "" ? stored : null;
}

export function HeroBackgroundField({
  path,
  field,
  blur,
  value: stored,
  onChange,
  bag,
  onBag,
}: {
  /** `sections.doctor-hero.background`, the label and hint of the photo. */
  path: string;
  /** The section prop that holds the photo the site draws. */
  field: string;
  blur: { sourceField: string; levelField: string };
  /** The photo the site draws (the blurred copy, while a blur is on), and the writer of that one prop, as any image field has. */
  value: string | null;
  onChange: (next: string | null) => void;
  /** The section’s whole `props` bag: the three props are written into it together. */
  bag: Record<string, unknown>;
  onBag: (next: Record<string, unknown>) => void;
}) {
  const makeBlur = useBlurPhoto();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  // Only the answer of the latest request is used: a quicker second choice must not be overwritten by a slower first one.
  const latest = useRef(0);
  // The bag as it is now: the answer comes after a moment, and a field edited meanwhile must not be written back as it was.
  const current = useRef(bag);
  useEffect(() => {
    current.current = bag;
  });
  // A request still running when the field goes away must not write into a section that is no longer this one's.
  useEffect(
    () => () => {
      latest.current += 1;
    },
    [],
  );

  const keys = { field, ...blur };
  const storedSource = typeof bag[blur.sourceField] === "string" && bag[blur.sourceField] !== "" ? (bag[blur.sourceField] as string) : null;
  const level = resolveHeroBlur(bag[blur.levelField]);
  // The picker shows the photo the owner chose, never the blurred copy made from it.
  const photo = level !== "none" && storedSource !== null ? storedSource : stored;

  /** Draws `source` at `strength`: writes the sharp photo for `none`, else asks the server for the copy first. */
  async function apply(source: string | null, strength: HeroBlur) {
    const request = ++latest.current;
    setProblem(null);
    if (source === null || strength === "none") {
      setBusy(false);
      onBag(withPhoto(current.current, keys, source, null, "none"));
      return;
    }
    if (makeBlur === null) {
      onBag(withPhoto(current.current, keys, source, null, "none"));
      return;
    }
    setBusy(true);
    // The photo the section shows now: if it is another one when the answer comes (picked, cleared or undone meanwhile), the answer is for a photo that is gone.
    const shownAtStart = shownPhoto(current.current, keys);
    const result = await makeBlur(source, strength);
    if (request !== latest.current) return;
    setBusy(false);
    if (shownPhoto(current.current, keys) !== shownAtStart) return;
    if ("failure" in result) {
      setProblem(result.failure);
      onBag(withPhoto(current.current, keys, source, null, "none"));
      return;
    }
    onBag(withPhoto(current.current, keys, result.path, source, strength));
  }

  /** A photo picked or cleared: a sharp one goes in as any image field writes it, a clear takes the blur props with it, a blurred pick makes its copy. */
  function pickPhoto(next: string | null) {
    if (next === null) {
      latest.current += 1;
      setBusy(false);
      setProblem(null);
      onBag(withPhoto(current.current, keys, null, null, "none"));
    } else if (level === "none") {
      // A blur still being made belongs to the photo this pick replaces.
      latest.current += 1;
      setBusy(false);
      onChange(next);
    } else void apply(next, level);
  }

  const blurId = `${id}-blur`;
  const hintId = `${id}-hint`;
  const canBlur = makeBlur !== null && photo !== null;
  const hintCase: HintCase = makeBlur === null ? "unavailable" : photo === null ? "no-photo" : "ready";
  return (
    <>
      <MediaPathField path={path} value={photo} onChange={pickPhoto} />
      <div className="field" role="radiogroup" aria-labelledby={blurId} aria-describedby={hintId} aria-busy={busy}>
        <span id={blurId} className="field-label">
          {ui("Θόλωμα φωτογραφίας")}
        </span>
        <HeroBackgroundFieldHint hintId={hintId} hintCase={hintCase} />
        <HeroBackgroundFieldOptions blurId={blurId} level={level} disabled={!canBlur || busy} onPick={(option) => void apply(photo, option)} />
        <HeroBackgroundFieldStatus busy={busy} problem={problem} />
      </div>
    </>
  );
}

/** Which sentence the hint says: no blur on this site, no photo yet, or what the blur does. */
type HintCase = "unavailable" | "no-photo" | "ready";

/** The line under the label that says what the blur does, or why it cannot be used now. */
function HeroBackgroundFieldHint({ hintId, hintCase }: { hintId: string; hintCase: HintCase }) {
  return (
    <p id={hintId} className="field-desc">
      {hintCase === "unavailable"
        ? ui("Το θόλωμα δεν είναι διαθέσιμο σε αυτόν τον ιστότοπο.")
        : hintCase === "no-photo"
          ? ui("Διαλέξτε πρώτα μια φωτογραφία.")
          : ui("Φτιάχνει ένα θολό αντίγραφο της φωτογραφίας, ώστε το κείμενο να διαβάζεται πάνω της. Η αρχική φωτογραφία μένει στα «Πολυμέσα».")}
    </p>
  );
}

/** The three strengths as radio buttons: the current one checked. */
function HeroBackgroundFieldOptions({
  blurId,
  level,
  disabled,
  onPick,
}: {
  blurId: string;
  level: HeroBlur;
  disabled: boolean;
  onPick: (option: HeroBlur) => void;
}) {
  return (
    <>
      {HERO_BLURS.map((option) => (
        <label key={option} className="field-toggle">
          <input type="radio" name={blurId} value={option} checked={option === level} disabled={disabled} onChange={() => onPick(option)} />
          <span>{ui(BLUR_LABELS[option])}</span>
        </label>
      ))}
    </>
  );
}

/** The two status lines: «Φτιάχνεται…» while the copy is made, the reason when it could not be. */
function HeroBackgroundFieldStatus({ busy, problem }: { busy: boolean; problem: string | null }) {
  return (
    <>
      <p className="field-desc" role="status">
        {busy ? ui("Φτιάχνεται το θολό αντίγραφο…") : null}
      </p>
      {problem ? (
        <p className="save-status save-status-warn" role="status">
          {ui("Το θολό αντίγραφο δεν φτιάχτηκε: {reason}", { reason: problem })}
        </p>
      ) : null}
    </>
  );
}
