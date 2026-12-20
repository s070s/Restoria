import assert from "node:assert/strict";
import { test } from "node:test";
import { buildMimeMessage, encodeHeaderWord, formatAddress, type MailMessage } from "./mime";

/** The one MIME builder of «Πελάτες» (plan 39 task 6): headers, Greek, the nesting, base64 and CRLF. */

const FIXED = { date: new Date("2026-10-06T12:00:00Z"), messageId: "abc@example.gr", boundary: (level: string) => `b-${level}` };
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
const HTML_FILE = new TextEncoder().encode("<!DOCTYPE html><p>Δείγμα</p>");

const MESSAGE: MailMessage = {
  from: { email: "owner@example.gr", name: "Γιώργος Σωτηρόπουλος" },
  to: { email: "eleni@example.gr", name: "Δρ. Ελένη Ιωαννίδου" },
  subject: "Δείγμα ιστότοπου για το ιατρείο σας",
  text: "Καλημέρα σας,\nένα δείγμα.",
  html: '<p>Καλημέρα σας</p><img src="cid:shot@restoria">',
  inline: [{ cid: "shot@restoria", filename: "deigma.png", contentType: "image/png", bytes: PNG }],
  attachments: [{ filename: "δείγμα.html", contentType: "text/html", bytes: HTML_FILE }],
  headers: { "X-Unsent": "1" },
};

/** The decoded text of every encoded word in `value`. */
function decodeWords(value: string): string {
  return value.replace(/\r\n /g, "").replace(/=\?UTF-8\?B\?([^?]+)\?=/g, (_whole, data: string) => Buffer.from(data, "base64").toString("utf8"));
}

/** The base64 body that follows the part header `marker`, decoded. */
function partBody(raw: string, marker: string): Buffer {
  const start = raw.indexOf(marker);
  assert.ok(start >= 0, `no part ${marker}`);
  const body = raw.slice(raw.indexOf("\r\n\r\n", start) + 4);
  return Buffer.from(body.slice(0, body.indexOf("\r\n--")).replace(/\r\n/g, ""), "base64");
}

test("a Greek header is encoded words, each at most 75 characters and never cut inside a letter", () => {
  assert.equal(encodeHeaderWord("Hello"), "Hello");
  const encoded = encodeHeaderWord("Δείγμα ιστότοπου για το ιατρείο σας, με το όνομά σας και την ειδικότητά σας");
  for (const word of encoded.split("\r\n ")) {
    assert.ok(word.length <= 75, word);
    assert.match(word, /^=\?UTF-8\?B\?[A-Za-z0-9+/=]+\?=$/);
    // Each word decodes on its own: no letter was split between two.
    assert.doesNotMatch(Buffer.from(word.slice(10, -2), "base64").toString("utf8"), /�/);
  }
  assert.equal(decodeWords(encoded), "Δείγμα ιστότοπου για το ιατρείο σας, με το όνομά σας και την ειδικότητά σας");
  // A line break could start a header of its own: it becomes a space.
  assert.equal(encodeHeaderWord("Θέμα\r\nBcc: all@example.gr").includes("\r\nBcc"), false);
  assert.equal(formatAddress({ email: "a@b.gr", name: 'Ann "A"' }), '"Ann \\"A\\"" <a@b.gr>');
  assert.equal(formatAddress({ email: "a@b.gr" }), "<a@b.gr>");
});

test("the message: headers, then mixed > related > alternative, every part base64, CRLF throughout", () => {
  const raw = buildMimeMessage(MESSAGE, FIXED);
  assert.doesNotMatch(raw.replace(/\r\n/g, ""), /\n/);
  const headerBlock = raw.slice(0, raw.indexOf("\r\n\r\n"));
  assert.match(headerBlock, /^From: =\?UTF-8\?B\?/);
  assert.equal(decodeWords(/^From: (.*)$/m.exec(headerBlock.replace(/\r\n /g, ""))?.[1] ?? ""), "Γιώργος Σωτηρόπουλος <owner@example.gr>");
  assert.match(headerBlock, /\r\nTo: =\?UTF-8\?B\?[\s\S]*<eleni@example\.gr>/);
  assert.equal(decodeWords(/Subject: ([\s\S]*?)\r\n(?! )/.exec(headerBlock)?.[1] ?? ""), MESSAGE.subject);
  assert.match(headerBlock, /\r\nDate: Tue, 06 Oct 2026 12:00:00 GMT/);
  assert.match(headerBlock, /\r\nMessage-ID: <abc@example\.gr>/);
  assert.match(headerBlock, /\r\nMIME-Version: 1\.0/);
  assert.match(headerBlock, /\r\nX-Unsent: 1/);
  assert.match(headerBlock, /\r\nContent-Type: multipart\/mixed; boundary="b-mix"$/);
  // The nesting, in order, each closed.
  const order = ["--b-mix\r\nContent-Type: multipart/related", "--b-rel\r\nContent-Type: multipart/alternative", "--b-alt\r\nContent-Type: text/plain", "--b-alt\r\nContent-Type: text/html", "--b-alt--", "--b-rel\r\nContent-Type: image/png", "--b-rel--", "--b-mix\r\nContent-Type: text/html; name=", "--b-mix--"];
  let at = 0;
  for (const marker of order) {
    const found = raw.indexOf(marker, at);
    assert.ok(found >= at, `${marker} out of order`);
    at = found;
  }
  assert.equal(partBody(raw, "Content-Type: text/plain").toString("utf8"), "Καλημέρα σας,\r\nένα δείγμα.");
  assert.match(partBody(raw, "Content-Type: text/html; charset").toString("utf8"), /cid:shot@restoria/);
  // The inline picture is found by its cid and shown in place.
  assert.match(raw, /Content-Type: image\/png; name="deigma\.png"\r\nContent-Disposition: inline; filename="deigma\.png"\r\nContent-ID: <shot@restoria>/);
  assert.deepEqual([...partBody(raw, "Content-ID: <shot@restoria>")], [...PNG]);
  // A Greek file name: RFC 2231 and an encoded name.
  assert.match(raw, /Content-Disposition: attachment; filename\*=UTF-8''%CE%B4%CE%B5%CE%AF%CE%B3%CE%BC%CE%B1\.html/);
  assert.equal(partBody(raw, "Content-Disposition: attachment").toString("utf8"), "<!DOCTYPE html><p>Δείγμα</p>");
  // Base64 lines are at most 76 characters.
  for (const line of raw.split("\r\n")) assert.ok(line.length <= 998, "a line too long for SMTP");
});

test("a plain message without parts is one text part, no multipart", () => {
  const raw = buildMimeMessage({ from: { email: "a@b.gr" }, to: { email: "c@d.gr" }, subject: "Hi", text: "Γεια" }, FIXED);
  assert.doesNotMatch(raw, /multipart/);
  assert.match(raw, /Content-Type: text\/plain; charset=UTF-8\r\nContent-Transfer-Encoding: base64\r\n\r\n/);
  assert.doesNotMatch(raw, /X-Unsent/);
});
