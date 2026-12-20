"use client";

import { useEffect, useId, useRef, useState } from "react";
import { youtubeVideoId } from "@/lib/video-list";
import { ui } from "@/lib/ui-text";
import { useYoutubeThumb } from "./media-context";

/** Whether the row's address `url` (as it is now) is still the one of the video `askedId` was read from. */
export function stillAsksFor(url: unknown, askedId: string | null): boolean {
  return youtubeVideoId(typeof url === "string" ? url.trim() : "") === askedId;
}

/** What the button does, or why it cannot, said under it. */
function YoutubeThumbButtonHint({ hintId, unavailable, busy, done }: { hintId: string; unavailable: boolean; busy: boolean; done: boolean }) {
  return (
    <p id={hintId} className="field-desc" role="status">
      {unavailable
        ? ui("Η εικόνα από το YouTube δεν είναι διαθέσιμη σε αυτόν τον ιστότοπο.")
        : busy
          ? ui("Φορτώνεται η εικόνα…")
          : done
            ? ui("Η εικόνα αποθηκεύτηκε στα Πολυμέσα και μπήκε ως εικόνα κάρτας.")
            : ui("Αντιγράφει την εικόνα του βίντεο στα Πολυμέσα του ιστότοπου και τη βάζει ως εικόνα κάρτας. Ο ιστότοπος δεν επικοινωνεί με το YouTube πριν από το κλικ.")}
    </p>
  );
}

/** Why the last try failed; nothing while there is no problem. */
function YoutubeThumbButtonProblem({ problem }: { problem: string | null }) {
  return problem ? (
    <p className="save-status save-status-warn" role="status">
      {problem}
    </p>
  ) : null;
}

/**
 * «Εικόνα από το YouTube» (RS-VIDEO-THUMB), drawn under a video row's YouTube address: the editor's server fetches the
 * video's still, keeps it in the site's media as `youtube-<id>.jpg` (`POST <base>/api/media/youtube-thumb`) and this row's
 * card image is set to that file. The published site still loads nothing from YouTube before play: the image it draws
 * is the site's own copy. The row's address is read here only to tell «not a YouTube link» at once; the server reads it again.
 */
export function YoutubeThumbButton({
  url,
  posterField,
  bag,
  onBag,
}: {
  /** What the row's address field holds. */
  url: unknown;
  /** The row prop that holds the card image. */
  posterField: string;
  /** The row's whole bag: the card image is written into it. */
  bag: Record<string, unknown>;
  onBag: (next: Record<string, unknown>) => void;
}) {
  const fetchThumb = useYoutubeThumb();
  const id = useId();
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  // The bag as it is now: the answer comes after a moment, and a field edited meanwhile must not be written back as it was.
  const current = useRef(bag);
  useEffect(() => {
    current.current = bag;
  });
  // The row's writer and address as they are now: the ones captured at the click are from an older render, and writing through them would put back what was edited meanwhile.
  const latestOnBag = useRef(onBag);
  const latestUrl = useRef(url);
  useEffect(() => {
    latestOnBag.current = onBag;
    latestUrl.current = url;
  });
  // The answer of a request still running when the row goes away is dropped.
  const mounted = useRef(true);
  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const link = typeof url === "string" ? url.trim() : "";
  const hintId = `${id}-hint`;

  async function fetchImage() {
    setDone(false);
    if (fetchThumb === null) return;
    if (youtubeVideoId(link) === null) {
      setProblem(ui("Αυτός δεν είναι σύνδεσμος βίντεο YouTube. Επικολλήστε τη διεύθυνση του βίντεο, π.χ. https://www.youtube.com/watch?v=…"));
      return;
    }
    setProblem(null);
    setBusy(true);
    const askedId = youtubeVideoId(link);
    const result = await fetchThumb(link);
    if (!mounted.current) return;
    setBusy(false);
    // The row's address changed while the still was coming: it is the still of a video the row no longer has.
    if (!stillAsksFor(latestUrl.current, askedId)) return;
    if ("failure" in result) {
      setProblem(result.failure);
      return;
    }
    latestOnBag.current({ ...current.current, [posterField]: result.path });
    setDone(true);
  }

  return (
    <div className="field" aria-busy={busy}>
      <button type="button" className="button-ghost" disabled={fetchThumb === null || busy} aria-describedby={hintId} onClick={() => void fetchImage()}>
        {ui("Εικόνα από το YouTube")}
      </button>
      <YoutubeThumbButtonHint hintId={hintId} unavailable={fetchThumb === null} busy={busy} done={done} />
      <YoutubeThumbButtonProblem problem={problem} />
    </div>
  );
}
