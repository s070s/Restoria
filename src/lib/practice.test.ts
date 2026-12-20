import assert from "node:assert/strict";
import { test } from "node:test";
import { builtReaders } from "./content";
import { nonEmptyCvGroups } from "./cv-groups";

const emptyCv = {
  education: [],
  experience: [],
  collaborations: [],
  memberships: [],
  publications: [],
};

/**
 * This repo's real `content/content.json` is the doctor example (a client repo holds its own doctor document), so the
 * built binding answers with the doctor's own name and specialty (`readers.test.ts` runs `getPractice()` over the
 * example too).
 */
test("getPractice() over the real content.json answers with the doctor's name and specialty", () => {
  const practice = builtReaders.getPractice("el");
  assert.ok(practice.doctorName.trim() !== "" && practice.specialty.trim() !== "", "the doctor's own name and specialty");
});

test("nonEmptyCvGroups: a fully empty cv hides every group", () => {
  assert.deepEqual(nonEmptyCvGroups(emptyCv), []);
});

test("nonEmptyCvGroups: only the filled-in groups are kept, in canonical order", () => {
  const entry = { title: "x", subtitle: null, period: null };
  const groups = nonEmptyCvGroups({
    ...emptyCv,
    publications: [entry],
    education: [entry],
  });
  assert.deepEqual(groups, ["education", "publications"]);
});

test("nonEmptyCvGroups: every group filled keeps all five, in canonical order", () => {
  const entry = { title: "x", subtitle: null, period: null };
  const groups = nonEmptyCvGroups({
    education: [entry],
    experience: [entry],
    collaborations: [entry],
    memberships: [entry],
    publications: [entry],
  });
  assert.deepEqual(groups, [
    "education",
    "experience",
    "collaborations",
    "memberships",
    "publications",
  ]);
});
