import assert from "node:assert/strict";
import { test } from "node:test";
import { fieldSizeClass, fieldSizeFor } from "../app/admin/field-size";

test("each kind of control has its default size", () => {
  assert.equal(fieldSizeFor("anything", "number"), "xs");
  assert.equal(fieldSizeFor("anything", "date"), "s");
  assert.equal(fieldSizeFor("anything", "tel"), "s");
  assert.equal(fieldSizeFor("anything", "email"), "m");
  assert.equal(fieldSizeFor("anything", "url"), "l");
  assert.equal(fieldSizeFor("anything", "text"), "m");
  assert.equal(fieldSizeFor("anything", "multiline"), "full");
});

test("a field name picks its own size, with or without a language ending", () => {
  assert.equal(fieldSizeFor("pages.seo.title.el", "text"), "l");
  assert.equal(fieldSizeFor("practice.services.name.en", "text"), "m");
  assert.equal(fieldSizeFor("contact.address.zip", "text"), "xs");
  assert.equal(fieldSizeFor("identity.legal.vatNumber", "text"), "s");
  assert.equal(fieldSizeFor("sections.doctor-hero.title", "text"), "l");
  assert.equal(fieldSizeFor("contact.address.full", "text"), "l");
});

test("running text stays full width whatever its name", () => {
  assert.equal(fieldSizeFor("practice.services.name.el", "multiline"), "full");
  assert.equal(fieldSizeFor("pages.seo.title.el", "rich"), "full");
});

test("a dropdown fits its longest option instead of a size", () => {
  assert.equal(fieldSizeClass("anything", "select"), "field-size-fit");
  assert.equal(fieldSizeClass("anything", "number"), "field-size-xs");
});
