import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import type { DomainRow } from "../components/domain-api";
import { DomainsPanel, loadDomainRows, unlessBusy, type DomainsApi } from "../components/domains-section";

/**
 * «Τομείς» (RS-AUDIT-COMPONENTS, CP2-02 and CP2-03): the rows are read again when the dashboard reads its lists, and the
 * keyboard focus is never dropped. The drawn panel and the loader are drawn and run here; the effect that calls the loader
 * with the dashboard's counter and the focus move itself need a browser (see the report).
 */

const NOW = Date.parse("2026-10-07T12:00:00.000Z");

const row = (domain: string, extra: Partial<DomainRow> = {}): DomainRow =>
  ({ domain, siteName: `Ιατρείο ${domain}`, record: null, lastCheck: null, needsCheck: false, ...extra }) as DomainRow;

/** The requests, answering from `state.rows` as it is when each is asked, like the server. */
function fakeApi(state: { rows: DomainRow[]; checked?: DomainRow[] }): DomainsApi & { asked: string[] } {
  const asked: string[] = [];
  return {
    asked,
    fetch: async () => {
      asked.push("fetch");
      return { ok: true, value: state.rows };
    },
    check: async (onlyStale: boolean) => {
      asked.push(`check:${onlyStale}`);
      return { ok: true, value: state.checked ?? state.rows };
    },
  } as unknown as DomainsApi & { asked: string[] };
}

function shownBy(): { shown: DomainRow[][]; problems: string[]; show: Parameters<typeof loadDomainRows>[2] } {
  const shown: DomainRow[][] = [];
  const problems: string[] = [];
  return { shown, problems, show: { rows: (rows) => shown.push([...rows]), problem: (message) => problems.push(message) } };
}

test("CP2-02: loading again (what a new dashboard version does) shows the domain connected since, and drops the one of a trashed site", async () => {
  const state = { rows: [row("a.gr"), row("b.gr")] };
  const api = fakeApi(state);
  const out = shownBy();
  await loadDomainRows(api, () => true, out.show);
  assert.deepEqual(out.shown.at(-1)?.map((entry) => entry.domain), ["a.gr", "b.gr"]);

  state.rows = [row("a.gr"), row("c.gr")]; // «Σύνδεση τομέα…» finished for c.gr, b.gr's site was trashed
  await loadDomainRows(api, () => true, out.show);
  assert.deepEqual(out.shown.at(-1)?.map((entry) => entry.domain), ["a.gr", "c.gr"]);
  assert.deepEqual(api.asked, ["fetch", "fetch"]);
});

test("CP2-02: a load that a later one replaced shows nothing, and a stale domain is checked once", async () => {
  const state = { rows: [row("a.gr", { needsCheck: true })], checked: [row("a.gr", { needsCheck: false, lastCheck: "ok" } as Partial<DomainRow>)] };
  const api = fakeApi(state);
  const current = shownBy();
  await loadDomainRows(api, () => true, current.show);
  assert.deepEqual(api.asked, ["fetch", "check:true"]);
  assert.equal(current.shown.length, 2, "the rows, then the checked rows");

  const replaced = shownBy();
  await loadDomainRows(api, () => false, replaced.show);
  assert.deepEqual([replaced.shown, replaced.problems], [[], []]);
});

test("CP2-02: a refused read is said, not shown as rows", async () => {
  const out = shownBy();
  const api = { fetch: async () => ({ ok: false, message: "Δεν φορτώθηκε." }), check: async () => ({ ok: true, value: [] }) } as unknown as DomainsApi;
  await loadDomainRows(api, () => true, out.show);
  assert.deepEqual([out.shown, out.problems], [[], ["Δεν φορτώθηκε."]]);
});

test("CP2-02: the loader shows the rows of a later load that worked after the error of an earlier one, so the caller can clear that error", async () => {
  let attempt = 0;
  const api = {
    fetch: async () => (++attempt === 1 ? { ok: false, message: "Δεν φορτώθηκε." } : { ok: true, value: [row("a.gr")] }),
    check: async () => ({ ok: true, value: [] }),
  } as unknown as DomainsApi;
  // The section's own callbacks: rows replace the list and clear the problem.
  let rows: readonly DomainRow[] | null = null;
  let problem: string | null = null;
  const show: Parameters<typeof loadDomainRows>[2] = {
    rows: (next) => {
      rows = next;
      problem = null;
    },
    problem: (message) => {
      problem = message;
    },
  };
  await loadDomainRows(api, () => true, show);
  assert.equal(problem, "Δεν φορτώθηκε.");
  await loadDomainRows(api, () => true, show);
  assert.deepEqual([rows, problem], [[row("a.gr")], null]);
});

const panel = (props: Partial<Parameters<typeof DomainsPanel>[0]> = {}) =>
  renderToStaticMarkup(
    createElement(DomainsPanel, {
      headingId: "h",
      rows: [row("a.gr"), row("b.gr")],
      now: NOW,
      busy: false,
      status: null,
      problem: null,
      draft: null,
      onCheck: () => undefined,
      onStartDraft: () => undefined,
      onDraftChange: () => undefined,
      onSave: () => undefined,
      onCancel: () => undefined,
      ...props,
    }),
  );

test("CP2-03: «Έλεγχος τώρα» stays focusable while it runs (aria-disabled, never disabled) and does nothing then", () => {
  const idle = panel();
  assert.doesNotMatch(idle, /aria-disabled/);
  const busy = panel({ busy: true });
  assert.match(busy, /<button type="button" class="cp-button cp-button-small" aria-disabled="true">/);
  assert.doesNotMatch(busy, /\sdisabled(=|>)/);

  let checks = 0;
  unlessBusy(true, () => (checks += 1))();
  assert.equal(checks, 0, "a click while it runs is ignored");
  unlessBusy(false, () => (checks += 1))();
  assert.equal(checks, 1, "and works when it is idle");
});

test("CP2-03: every row's «Αλλαγή» can be found by its domain, so the focus can return to it; the row being changed shows its form instead", () => {
  const plain = panel();
  for (const domain of ["a.gr", "b.gr"]) assert.match(plain, new RegExp(`data-change-domain="${domain.replace(".", "\\.")}"`));
  const editing = panel({ draft: { domain: "a.gr", expires: "2027-01-01", autoRenew: "unknown" } as never });
  assert.doesNotMatch(editing, /data-change-domain="a\.gr"/, "the form replaces the button of the row being changed");
  assert.match(editing, /data-change-domain="b\.gr"/);
  assert.match(editing, /<form class="cp-domain-form"/);
  assert.match(editing, /<input id="[^"]*" type="date" lang="el" class="field-size-s" required="" autofocus="" aria-describedby="[^"]*-date" value="2027-01-01"/, "the date input takes the focus when the form opens");
  assert.match(editing, /<p id="[^"]*-date" class="field-desc" data-greek-date="">1 Ιανουαρίου 2027<\/p>/, "the chosen day is written in Greek under the box (UXF-35)");
});
