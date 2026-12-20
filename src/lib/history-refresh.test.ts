import assert from "node:assert/strict";
import { test } from "node:test";
import { historyNeedsRefresh } from "@/app/admin/history-panel";
import { sourceText } from "@/lib/test-fixtures/spec-harness";
import { ENGLISH } from "@/lib/ui-text/english";

/**
 * «Ιστορικό εκδόσεων…» (audit 37, A-5): a save that lands while the dialog is open moves the generation on; the
 * list then refreshes by itself and stays on screen meanwhile, instead of vanishing behind «Φόρτωση ιστορικού».
 */

test("a list fetched under an older generation is fetched again, once, when no fetch is running", () => {
  assert.equal(historyNeedsRefresh(5, 6, false), true, "an autosave landed after the list was fetched");
  assert.equal(historyNeedsRefresh(5, 6, true), false, "a fetch is running already");
  assert.equal(historyNeedsRefresh(6, 6, false), false, "the list is current");
  assert.equal(historyNeedsRefresh(null, 6, false), false, "nothing loaded yet: the first load is the mount's");
});

test("UXF2-B8-D B8-30: the empty list says when the first version comes; its English entry follows", () => {
  const empty = "Δεν υπάρχουν ακόμη αποθηκευμένες εκδόσεις. Η πρώτη εμφανίζεται εδώ μόλις αποθηκεύσετε.";
  assert.ok(sourceText("src/app/admin/history-panel.tsx").includes(`text="${empty}"`), "the panel draws it");
  assert.equal(ENGLISH[empty], "There are no saved versions yet. The first one appears here as soon as you save.");
});

test("RS-UI-E04-d: the empty history is the kit's empty state, with its title", () => {
  assert.ok(sourceText("src/app/admin/history-panel.tsx").includes('<EmptyState title="Καμία έκδοση ακόμη" text="Δεν υπάρχουν ακόμη αποθηκευμένες εκδόσεις. Η πρώτη εμφανίζεται εδώ μόλις αποθηκεύσετε." />'));
  assert.equal(ENGLISH["Καμία έκδοση ακόμη"], "No versions yet");
});
