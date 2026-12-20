import assert from "node:assert/strict";
import { test } from "node:test";
import { isValidEmail } from "@/lib/newsletter";
import { DOMAIN_PATTERN, EMAIL_PATTERN, isDomainName } from "@/lib/value-formats";
import { parseClientPreset } from "./client-preset";
import { cleanClient, clientProblems } from "./client-rules";
import { asciiHostname, OWNER_EMAIL } from "./deploy-settings";

/** Plan 62 H4: the control plane's forms read the same format rules as the schema (`src/lib/value-formats.ts`). */

test("e-mail: the newsletter form and the owner, colleague and mail rules read the shared pattern", () => {
  assert.equal(OWNER_EMAIL, EMAIL_PATTERN);
  for (const sample of ["info@iatreio.gr", "a@b.c", "x y@z.gr", "ελληνικά@example.gr", "a@b.gr "]) {
    assert.equal(isValidEmail(sample), EMAIL_PATTERN.test(sample), sample);
    assert.equal(OWNER_EMAIL.test(sample), EMAIL_PATTERN.test(sample), sample);
  }
});

test("phone: the «Πελάτες» record and the client file use the shared rule (and keep their own length limits)", () => {
  const record = (phone: string) => clientProblems(cleanClient({ name: "Α", phone })).phone;
  assert.equal(record("2310 000000"), undefined);
  assert.equal(record("2310.000.000"), undefined, "a dotted number, as the client file already took it");
  assert.ok(record("call me"));
  // Changed for UXF3-C14-N (C1-02): the record's limit is the sheet's own, 40 characters.
  assert.equal(record("2310 000000 / 2310 111111 / 6944"), undefined, "32 characters, as the sheet takes them");
  assert.ok(record("1".repeat(41)), "longer than 40 characters");
  const file = (phone: string) => parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { name: "Δρ. Α Β", specialty: "Ουρολόγος" }, contact: { phone } });
  assert.ok(file("2310 000000").ok);
  assert.ok(!file("2310 abc").ok);
});

test("web address: the client file's links read the same rule", () => {
  const link = (url: string) => parseClientPreset({ presetVersion: 1, vertical: "doctor", doctor: { name: "Δρ. Α Β", specialty: "Ουρολόγος" }, links: { google: url } });
  assert.ok(link("https://g.page/iatreio").ok);
  assert.ok(!link("g.page/iatreio").ok);
});

test("domain: the deploy settings' host name rule is the shared one (a Greek name becomes its ASCII form first)", () => {
  assert.equal(asciiHostname("Γιατρός.ελ"), "xn--mxads7afk1d.xn--qxam");
  assert.equal(asciiHostname("Dr-A.gr"), "dr-a.gr");
  assert.equal(asciiHostname("dr-a.gr/x"), null);
  assert.equal(DOMAIN_PATTERN.test("a.bc"), true);
  assert.equal(isDomainName("iatreio.gr"), true);
});
