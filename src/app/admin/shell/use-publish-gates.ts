"use client";

import { useDeferredValue, useMemo } from "react";
import { validateThemeContrast } from "@/lib/contrast";
import { calBookingProblem } from "@/lib/cal-booking-page";
import { describeContrastWarning } from "@/lib/publish-status";
import { ratingProblem } from "@/lib/rating-check";
import { redirectProblem } from "@/lib/redirect-check";
import { manualSaveAnnouncement } from "@/lib/save-policy";
import type { Content } from "@/lib/schema";
import { resolveSectionBackground, resolveTintAmount } from "@/lib/section-look";
import { translationReviewProblem } from "@/lib/translation-review";
import { ui } from "@/lib/ui-text";
import type { SiteCommands } from "../host";
import type { PersistenceController } from "../use-persistence";

interface PublishGatesOptions {
  readOnly: boolean;
  commands: SiteCommands | undefined;
  content: Content;
  controller: PersistenceController<Content>;
  announce: (text: string) => void;
}

/**
 * What holds publishing back (THEME-14), and «Αποθήκευση». A local site publishes through the control plane's File
 * items (`SiteMenuItem.publishes`), which run the same checks on the server and refuse too; the editor knows the
 * problems before, says them in its notices and holds those items back (`siteItemDisabled`).
 */
export function usePublishGates({ readOnly, commands, content: liveContent, controller, announce }: PublishGatesOptions) {
  // The checks walk the whole document: on a deferred copy, so a keystroke is drawn first and the walks follow when
  // the editor is idle (as `useSiteMedia` does, EDITOR2-09). The publish plan shows the contrast, rating and redirect
  // problems as warnings (`CHECK_SEVERITY`), not refusals, so this held-back button is their only stop; an unread
  // machine translation is a stop in the plan too.
  const content = useDeferredValue(liveContent);
  const contrastFailures = useMemo(
    () => {
      const band = resolveSectionBackground(content.theme);
      return validateThemeContrast(content.theme.tokens, band?.colors, resolveTintAmount(band));
    },
    [content.theme],
  );
  const ratingIssue = ratingProblem(content.rating);
  // A machine translation nobody has read yet is never published (p27-04): the walk runs when the document changes.
  const translationIssue = useMemo(() => translationReviewProblem(content), [content]);
  // A redirect that starts at a live page makes the build refuse (`redirect-check.ts`): known here, before any build.
  const redirectIssue = useMemo(() => redirectProblem(content), [content]);
  // Cal.com is set up but no page holds its booking section, so the hero's online button is left out (a notice only).
  const calBookingIssue = useMemo(() => calBookingProblem(content), [content]);
  // Contrast only warns (a notice, as in the publish list): it is not a reason to hold publishing back (UXF3-A).
  const contrastWarning = describeContrastWarning(contrastFailures.length);
  const publishBlocked = ratingIssue !== null || redirectIssue !== null || translationIssue !== null;
  // The notices of the blocking problems say that publishing is refused only where something here publishes.
  const sayPublishRefused = (commands?.publishing ?? []).some((item) => item.publishes === true);
  // The first blocking problem as one sentence: the publish button's description (EDITOR2-12), the same words as its notice.
  const firstProblem = (ratingIssue ? ui(ratingIssue) : null) ?? translationIssue ?? (redirectIssue ? ui(redirectIssue) : null);
  const publishBlockedReason = firstProblem !== null ? ui("Η δημοσίευση δεν επιτρέπεται: {reason}", { reason: firstProblem }) : null;

  async function handleSave() {
    if (readOnly) return;
    const stateBefore = controller.saveState();
    const saved = await controller.save("manual");
    // A save that left a refused field out went out, but the editor is not clean: its alert says what waits, not «Αποθηκεύτηκε».
    // After unsaved changes the status line says it already; the announcement is for a save with nothing pending (B7-21).
    const sentence = saved ? manualSaveAnnouncement(stateBefore, controller.saveState()) : null;
    if (sentence !== null) announce(ui(sentence));
  }

  return { ratingIssue, translationIssue, redirectIssue, calBookingIssue, contrastWarning, publishBlocked, publishBlockedReason, sayPublishRefused, handleSave };
}
