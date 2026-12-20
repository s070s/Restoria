import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ClientSiteSheet } from "../components/client-dialog";
import { ColleaguesSection } from "../components/colleagues-section";
import { MailSettingsPanel } from "../components/mail-settings-panel";
import { SettingsDialog } from "../components/publish-settings-dialog";
import { isProblemShown, withLeftField } from "../components/shown-fields";
import {
  clientFileFromForm,
  clientFormProblems,
  EMPTY_CLIENT_FORM,
  hoursFromWeek,
  type ClientFormValues,
} from "./client-form";
import { HOURS_SCHEDULES } from "@/lib/hours-edit";
import { parseClientPreset } from "./client-preset";
import { cleanClient, clientProblem, clientProblems } from "./client-rules";
import { colleagueProblems, colleaguesProblem } from "./colleague-rules";
import { cleanMailSettings, mailSettingsProblem, mailSettingsProblems } from "./mail-settings-rules";
import {
  settingsFormFieldProblems,
  settingsProblemsByField,
} from "./publish-copy";

/**
 * Plan 62 H4: inline errors in every control-plane form. The rules give every problem at once (by field), so each
 * field can show its own when it is left; nothing is red before that. The first problem stays what it was.
 */

const SITE = { displayName: "Ιατρείο Πέτρου", slug: "dr-petrou" };
const NAMED: Partial<ClientFormValues> = { nameEl: "Δρ. Α Β", specialtyId: "Urologic" };
const form = (values: Partial<ClientFormValues>): ClientFormValues => ({ ...EMPTY_CLIENT_FORM, ...NAMED, ...values });

test("which problems are shown: a field once it was left, every field after a submit, none before", () => {
  const none = new Set<string>();
  assert.equal(isProblemShown(none, false, "email"), false);
  const left = withLeftField(none, "email");
  assert.equal(isProblemShown(left, false, "email"), true);
  assert.equal(isProblemShown(left, false, "phone"), false, "only the field that was left");
  assert.equal(isProblemShown(none, true, "phone"), true, "after a submit all of them");
  assert.equal(withLeftField(left, "email"), left, "leaving a field twice changes nothing (no new render)");
});

test("«Πελάτες»: every wrong field is listed, the first one is what the route reports", () => {
  const client = cleanClient({ name: "", email: "eleni@", phone: "call me", city: "Πάτρα" });
  assert.deepEqual(Object.keys(clientProblems(client)), ["name", "email", "phone"]);
  assert.equal(clientProblem(client)?.field, "name");
  assert.deepEqual(clientProblems(cleanClient({ name: "Ελένη", email: "eleni@example.com", phone: "2310 000000" })), {});
});

test("mail settings: every wrong field is listed, in the order shown", () => {
  const input = cleanMailSettings({ host: "not a host", port: "99999", user: "owner", senderName: "", password: "" });
  assert.deepEqual(Object.keys(mailSettingsProblems(input)), ["host", "port", "user"]);
  assert.equal(mailSettingsProblem(input)?.field, "host");
  assert.deepEqual(mailSettingsProblems(cleanMailSettings({ host: "smtp.gmail.com", port: "465", user: "me@gmail.com" })), {});
});

test("colleagues: every wrong field of every row is listed; an address already above is told apart from a wrong one", () => {
  const rows = [
    { name: "Μαρία", email: "maria@example.com", githubLogin: "maria-p" },
    { name: "", email: "maria@example.com", githubLogin: "-bad" },
    { name: "Νίκος", email: "nikos@", githubLogin: "nikos" },
  ];
  const problems = colleagueProblems(rows).map((problem) => `${problem.index}-${problem.field}`);
  assert.deepEqual(problems, ["1-name", "1-email", "1-githubLogin", "2-email"]);
  assert.equal(colleaguesProblem(rows)?.field, "name");
  assert.deepEqual(colleagueProblems([rows[0]]), []);
});

test("publish settings: every wrong field is listed (a field named twice keeps its first sentence)", () => {
  const form = settingsFormFieldProblems({ token: "", githubOrg: "", githubLogin: "me" }, false);
  assert.deepEqual(form.map((problem) => problem.field), ["cloudflareApiToken", "githubOrg"]);
  assert.equal(settingsFormFieldProblems({ token: "", githubOrg: "", githubLogin: "me" }, false)[0]?.field, "cloudflareApiToken");
  assert.deepEqual(settingsFormFieldProblems({ token: "", githubOrg: "org", githubLogin: "me" }, true), [], "a stored key is kept by an empty field");
  const byField = settingsProblemsByField([...form, { field: "githubOrg", message: "δεύτερη" }]);
  assert.deepEqual([...byField.keys()], ["cloudflareApiToken", "githubOrg"]);
  assert.equal(byField.get("githubOrg"), form[1].message, "the first sentence of a field stays");
});

test("none of the forms shows a problem before a field is left or the form is sent", () => {
  // The class names also sit in the forms' style sheets, so only an element carrying one counts.
  const shownLine = (markup: string, className: string) => new RegExp(`class="[^"]*${className}`).test(markup);
  const dialog = renderToStaticMarkup(createElement(ClientSiteSheet, { open: true, sites: [], onCancel: () => {}, onCreated: () => {} }));
  assert.ok(!shownLine(dialog, "admin-dialog-error"), "«Νέος πελάτης…» opens without a red line, though the name is required");
  assert.ok(!shownLine(dialog, "cp-client-warning"));
  assert.ok(!shownLine(renderToStaticMarkup(createElement(MailSettingsPanel, { onClose: () => {} })), "cp-clients-error"));
  assert.ok(!shownLine(renderToStaticMarkup(createElement(ColleaguesSection, {})), "admin-dialog-error"));
  assert.ok(!shownLine(renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} })), "admin-dialog-error"));
  assert.ok(!shownLine(renderToStaticMarkup(createElement(SettingsDialog, { onClose: () => {} })), "kit-banner"));
});

test("«Ωράριο» of «Νέος πελάτης…»: a week per day goes into the client file; closed days are empty lists; «Αργότερα» leaves it out", () => {
  const week = hoursFromWeek(HOURS_SCHEDULES[1].week);
  assert.deepEqual(week.map((day) => day.open), [true, true, true, true, true, false, false]);
  const file = clientFileFromForm(form({ hours: week }), SITE) as { hours: Record<string, string[]> };
  assert.deepEqual(file.hours.monday, ["09:00-14:00", "17:00-21:00"]);
  assert.deepEqual(file.hours.saturday, []);
  const read = parseClientPreset(file);
  assert.ok(read.ok);
  assert.equal(read.preset.hours?.friday.length, 2);
  assert.equal(read.preset.hours?.sunday.length, 0);
  assert.equal(clientFileFromForm(form({ hours: null }), SITE).hours, undefined, "«Αργότερα»: the example's hours stay and are listed");
  // A day changed by hand: Wednesday closed, Saturday a morning.
  const edited = week.map((day) =>
    day.day === "wednesday" ? { ...day, open: false } : day.day === "saturday" ? { ...day, open: true, ranges: [{ open: "10:00", close: "13:00" }] } : day,
  );
  const hours = (clientFileFromForm(form({ hours: edited }), SITE) as { hours: Record<string, string[]> }).hours;
  assert.deepEqual([hours.wednesday, hours.saturday], [[], ["10:00-13:00"]]);
  assert.deepEqual(hoursFromWeek({}).map((day) => day.ranges.length), [0, 0, 0, 0, 0, 0, 0]);
});

test("«Ωράριο» problems: a cleared time names the day under the hours; a good week is no problem", () => {
  assert.equal(clientFormProblems(form({ hours: hoursFromWeek(HOURS_SCHEDULES[0].week) }), SITE).hours, undefined);
  const broken = hoursFromWeek(HOURS_SCHEDULES[0].week).map((day) => (day.day === "tuesday" ? { ...day, ranges: [{ open: "09:00", close: "" }] } : day));
  const problems = clientFormProblems(form({ hours: broken }), SITE);
  assert.match(problems.hours ?? "", /^Τρίτη: γράψτε ώρα/);
  assert.equal(problems.nameEl, undefined, "the reader's sentence about the same stretch does not land on another field");
});

test("ΑΦΜ and ΓΕΜΗ stay warnings in «Νέος πελάτης…»: the file keeps what was typed and is accepted", () => {
  const typed = form({ vatNumber: "12345", gemi: "ΓΕΜΗ-1" });
  assert.deepEqual(clientFormProblems(typed, SITE), {});
  const file = clientFileFromForm(typed, SITE) as { legal: { vatNumber: string; gemi: string } };
  assert.deepEqual([file.legal.vatNumber, file.legal.gemi], ["12345", "ΓΕΜΗ-1"]);
  assert.ok(parseClientPreset(file).ok);
});
