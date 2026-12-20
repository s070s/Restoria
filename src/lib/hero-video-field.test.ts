import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { HeroVideoField, withVideo, withoutVideo } from "@/app/admin/hero-video-field";
import { MediaProvider } from "@/app/admin/media-context";
import { editorHtml } from "@/lib/test-fixtures/spec-harness";

const PHOTO = "content/media/doctor/portrait.png";
const WEBM = "content/media/video/a.webm";
const MOV = "content/media/video/a.mov";
const MP4 = "content/media/video/b.mp4";
const NOTES = {
  apple: "Σε iPhone και Safari θα φαίνεται η φωτογραφία: λείπει το αρχείο .mov.",
  others: "Σε Chrome, Edge και Firefox θα φαίνεται η φωτογραφία: λείπει το αρχείο .webm.",
  flat: "Βίντεο με επίπεδο φόντο: οι άκρες του σβήνουν απαλά μέσα στο χρώμα.",
};

function field(value: unknown, photo: string | null = PHOTO): string {
  const committed = [WEBM, MOV, MP4, PHOTO].map((path) => ({ path, url: `/${path}` }));
  const upload = async () => ({ written: 0, failure: null });
  const child = createElement(HeroVideoField, { photo, value, onChange: () => undefined });
  return editorHtml(createElement(MediaProvider, { committed, upload } as unknown as ComponentProps<typeof MediaProvider>, child));
}

const notesIn = (html: string) => Object.values(NOTES).filter((note) => html.includes(note));
const options = (html: string) => [...html.matchAll(/<option value="([^"]*)"/g)].map((match) => match[1]);

test("a chosen file is named with its remove button, and one line says where the photo shows instead", () => {
  const html = field([WEBM]);
  assert.match(html, />a\.webm</);
  assert.match(html, /<button type="button" class="button-ghost" aria-label="Αφαίρεση βίντεο a\.webm">/);
  assert.deepEqual(notesIn(html), [NOTES.apple]);
  assert.deepEqual(notesIn(field([MOV])), [NOTES.others]);
  assert.deepEqual(notesIn(field([MP4])), [NOTES.flat]);
  assert.deepEqual(notesIn(field([WEBM, MOV])), []);
});

test("with room left the other videos are offered, and an upload of the three types", () => {
  const html = field([WEBM]);
  assert.deepEqual(options(html), ["", MOV, MP4]);
  assert.match(html, /Ανέβασμα βίντεο/);
  assert.match(html, /<input type="file" accept="video\/webm,video\/mp4,video\/quicktime" hidden=""/);
  for (const junk of [undefined, "a.webm", { path: WEBM }]) assert.deepEqual(options(field(junk)), ["", MOV, WEBM, MP4].sort(), String(junk));
});

test("two files leave no room: nothing more is offered", () => {
  const html = field([WEBM, MOV]);
  assert.doesNotMatch(html, /<select|<input|Ανέβασμα βίντεο/);
});

test("a video that finds both places taken is not added, so the upload can say so", () => {
  assert.deepEqual(withVideo([WEBM], MOV), [WEBM, MOV]);
  assert.equal(withVideo([WEBM, MOV], MP4), null);
});

test("with no photo the field asks for it first and offers no video", () => {
  const html = field(undefined, null);
  assert.match(html, /Διαλέξτε πρώτα τη φωτογραφία: το βίντεο παίζει πάνω της\./);
  assert.doesNotMatch(html, /<select|<input|Ανέβασμα βίντεο/);
});

test("removing a file writes the rest; the last one removes the prop", () => {
  assert.deepEqual(withoutVideo([WEBM, MOV], WEBM), [MOV]);
  assert.equal(withoutVideo([WEBM], WEBM), undefined);
});

test("no access key and no underlined letter", () => {
  assert.doesNotMatch(field([WEBM]), /accesskey|<u>|_<\/button>/i);
});
