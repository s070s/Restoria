import assert from "node:assert/strict";
import { test } from "node:test";
import { FIELD_SPECS } from "@/lib/field-specs";
import type { FieldSpec } from "@/lib/field-spec";
import { listRowProblems, newListRow } from "@/lib/list-row-checks";
import { mapVideoCaptions, mapVideoPosters, mapVideoSources, videoCaptionProblem, videoPosterProblem, videoSourceProblem } from "@/lib/intro-video";

type ListSpec = Extract<FieldSpec, { kind: "list" }>;

/** The intro video's list of one name, as the editor draws it. */
function introVideoList(name: string): ListSpec {
  const field = FIELD_SPECS["intro-video"].fields.find((candidate) => candidate.name === name);
  assert.ok(field && field.kind === "list", `intro-video has a list «${name}»`);
  return field;
}

// The same resolver the registry hands the mappers: a site-root path or a media path resolves, nothing else does.
const toUrl = (path: unknown): string | null => (typeof path === "string" && path.length > 0 ? path : null);

test("video file rows: the warning says why the row would be dropped (SECTA-05)", () => {
  const good = { src: "/images/video/intro-720.mp4", width: 1280 };
  assert.equal(videoSourceProblem(good), null);
  assert.equal(videoSourceProblem({ src: "content/media/intro.webm", type: "", width: 640 }), null);
  assert.equal(videoSourceProblem({ src: "/images/video/intro.mov", type: "video/quicktime", width: 1280 }), null);

  assert.match(videoSourceProblem({ src: "", width: 1280 }) ?? "", /διαδρομή/);
  assert.match(videoSourceProblem({ src: "https://cdn.example/x.mp4", width: 1280 }) ?? "", /αρχίζει με \//);
  assert.match(videoSourceProblem({ src: "video/x.mov", type: "video/mp4", width: 1280 }) ?? "", /αρχίζει με \//);
  assert.match(videoSourceProblem({ src: "/images/video/intro.mov", width: 1280 }) ?? "", /Τύπο αρχείου/);
  assert.match(videoSourceProblem({ src: "/images/video/intro.mp4" }) ?? "", /πλάτος/);
  assert.match(videoSourceProblem({ src: "/images/video/intro.mp4", width: 0 }) ?? "", /πλάτος/);
  assert.match(videoSourceProblem(null) ?? "", /διαδρομή/);
});

test("the row test and the mapper agree: a row with no warning is kept, a row with one is dropped", () => {
  const rows = [
    { src: "/images/video/a.mp4", width: 640 },
    { src: "https://cdn.example/x.mp4", width: 640 },
    { src: "/images/video/b.mov", width: 640 },
    { src: "/images/video/c.mp4", width: 0 },
    { src: "", width: 640 },
    { src: "content/media/d.webm", width: 1280 },
  ];
  const kept = mapVideoSources(rows, toUrl).map((source) => source.src);
  for (const row of rows) {
    assert.equal(videoSourceProblem(row) === null, kept.includes(row.src), row.src);
  }
  const posters = [{ src: "/images/video/p.webp", width: 640 }, { src: "p.webp", width: 640 }, { src: "/images/video/q.webp" }];
  const keptPosters = mapVideoPosters(posters, toUrl).map((poster) => poster.src);
  for (const row of posters) assert.equal(videoPosterProblem(row) === null, keptPosters.includes(row.src), row.src);
  const captions = [{ locale: "el", src: "/images/video/intro.el.vtt" }, { locale: "en", src: "intro.en.vtt" }, { locale: "en", src: "" }];
  const keptCaptions = mapVideoCaptions(captions, toUrl).map((caption) => caption.src);
  for (const row of captions) assert.equal(videoCaptionProblem(row) === null, keptCaptions.includes(row.src), row.src);
});

test("listRowProblems: one entry per row, from the list's own row test", () => {
  const sources = introVideoList("sources");
  const problems = listRowProblems(sources, [{ src: "/images/video/a.mp4", width: 1280 }, { src: "https://x.example/a.mp4", width: 1280 }]);
  assert.equal(problems.length, 2);
  assert.equal(problems[0], null);
  assert.ok(problems[1]);
  // A list with no test has no problems; so does an empty one.
  assert.deepEqual(listRowProblems({ ...sources, rowCheck: undefined }, [{ src: "x" }]), [null]);
  assert.deepEqual(listRowProblems(sources, []), []);
});

test("captions: a new row starts on the first language not yet used, and a repeated language is warned about (SECTA-06)", () => {
  const captions = introVideoList("captions");
  assert.deepEqual(captions.uniqueChoice?.field, "locale");

  assert.equal(newListRow(captions, []).locale, "el", "the first file is Greek");
  assert.equal(newListRow(captions, [{ locale: "el", src: "/images/video/intro.el.vtt" }]).locale, "en", "the second is English");
  assert.equal(newListRow(captions, [{ locale: "en", src: "/a.vtt" }]).locale, "el", "a free language is taken whichever it is");
  const both = [{ locale: "el", src: "/a.vtt" }, { locale: "en", src: "/b.vtt" }];
  assert.equal(newListRow(captions, both).locale, "el", "every language taken: the default stays, and the row warns");
  assert.equal(newListRow(captions, []).src, "", "the rest of the new row is the spec's");

  const repeated = listRowProblems(captions, [{ locale: "el", src: "/a.vtt" }, { locale: "el", src: "/b.vtt" }]);
  assert.equal(repeated[0], null);
  assert.equal(repeated[1], captions.uniqueChoice?.warning);
  // A repeated language is told first; a bad path says its own thing on a row of its own.
  const badPath = listRowProblems(captions, [{ locale: "el", src: "intro.vtt" }]);
  assert.match(badPath[0] ?? "", /αρχίζει με \//);
});

test("a list without a unique choice copies its newItem unchanged", () => {
  const sources = introVideoList("sources");
  const row = newListRow(sources, [{ src: "/a.mp4", width: 1 }]);
  assert.deepEqual(row, sources.newItem);
  assert.notEqual(row, sources.newItem, "a copy, so editing the row never edits the spec");
});
