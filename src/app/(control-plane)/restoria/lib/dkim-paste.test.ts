import assert from "node:assert/strict";
import { test } from "node:test";
import { parseDkimPaste } from "./dkim-paste";

/* RS-AUTO-08-a: the DKIM paste parser. Pure; no outside call. */

const DOMAIN = "dr-dokimi.gr";
const KEY = "v=DKIM1;k=rsa;p=MIGfMA0GCSqGSIb3DQEBAQUAA4GNADCBiQKBgQC";

test("a TXT value split in quoted strings is joined without spaces and without quotes", () => {
  const { records, problems } = parseDkimPaste(`mail._domainkey 3600 IN TXT "v=DKIM1; k=rsa; " "p=MIGf" "MA0G"`, DOMAIN);
  assert.deepEqual(problems, []);
  assert.deepEqual(records, [{ type: "TXT", name: `mail._domainkey.${DOMAIN}`, content: "v=DKIM1; k=rsa; p=MIGfMA0G" }]);
});

test("a CNAME line, any case, tab separated, without ttl or IN; its target's dot goes", () => {
  const { records, problems } = parseDkimPaste(`s1._domainkey\tcname\ts1.domainkey.u123.wl.sendgrid.net.`, DOMAIN);
  assert.deepEqual(problems, []);
  assert.deepEqual(records, [{ type: "CNAME", name: `s1._domainkey.${DOMAIN}`, content: "s1.domainkey.u123.wl.sendgrid.net" }]);
});

test("relative, complete-with-domain and dotted names all become the same full name", () => {
  const text = [`k1._domainkey TXT ${KEY}`, `k2._domainkey.${DOMAIN} TXT ${KEY}`, `k3._domainkey.${DOMAIN}. TXT ${KEY}`, `K4._DomainKey TXT ${KEY}`].join("\n");
  const { records, problems } = parseDkimPaste(text, DOMAIN);
  assert.deepEqual(problems, []);
  assert.deepEqual(
    records.map((record) => record.name),
    [`k1._domainkey.${DOMAIN}`, `k2._domainkey.${DOMAIN}`, `k3._domainkey.${DOMAIN}`, `k4._domainkey.${DOMAIN}`],
  );
});

test("a bad line is named by its number and text; good lines still parse; blank lines count; repeats are kept once", () => {
  const text = [`k1._domainkey TXT ${KEY}`, "", "this is not a record", `www MX 10 mail.example.net`, `other._domainkey.example.com. TXT ${KEY}`, `k1._domainkey TXT ${KEY}`, `k5._domainkey TXT "unterminated`].join("\n");
  const { records, problems } = parseDkimPaste(text, DOMAIN);
  assert.equal(records.length, 1);
  assert.deepEqual(problems, [
    { line: 3, text: "this is not a record" },
    { line: 4, text: "www MX 10 mail.example.net" },
    { line: 5, text: `other._domainkey.example.com. TXT ${KEY}` },
    { line: 7, text: 'k5._domainkey TXT "unterminated' },
  ]);
});

test("a name without _domainkey is a problem; Windows line ends work", () => {
  const { records, problems } = parseDkimPaste(`selector TXT abc\r\nk1._domainkey CNAME target.example.net\r\n`, DOMAIN);
  assert.deepEqual(problems, [{ line: 1, text: "selector TXT abc" }]);
  assert.equal(records.length, 1);
});
