import assert from "node:assert/strict";
import { test } from "node:test";
import { resolveDoctorBookingCta } from "@/lib/doctor-cta";

test("DoctorAnytime-only: one primary button to the profile", () => {
  const cta = resolveDoctorBookingCta(false, true);
  assert.equal(cta.showCalcom, false);
  assert.equal(cta.showDoctorAnytime, true);
  assert.equal(cta.doctorAnytimeVariant, "default");
});

test("Cal.com-only: one primary button to the on-site booking section", () => {
  const cta = resolveDoctorBookingCta(true, false);
  assert.equal(cta.showCalcom, true);
  assert.equal(cta.showDoctorAnytime, false);
});

test("both set: on-site primary, DoctorAnytime secondary", () => {
  const cta = resolveDoctorBookingCta(true, true);
  assert.equal(cta.showCalcom, true);
  assert.equal(cta.showDoctorAnytime, true);
  assert.equal(cta.doctorAnytimeVariant, "outline");
});

test("neither set: no CTA at all", () => {
  const cta = resolveDoctorBookingCta(false, false);
  assert.equal(cta.showCalcom, false);
  assert.equal(cta.showDoctorAnytime, false);
});
