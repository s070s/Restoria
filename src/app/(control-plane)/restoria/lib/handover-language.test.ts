/**
 * «Οδηγός παράδοσης…» in both interface languages (plan 41 live test): the editor's own text follows the interface
 * language, whole, while a message meant for the Doctor is always Greek (his language), whole.
 */
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { ENGLISH } from "@/lib/ui-text/english";
import { setUiLanguage } from "@/lib/ui-text";
import { handoverSteps, type HandoverFacts, type HandoverMessage } from "./handover";

const NEW_SITE: HandoverFacts = {
  provisioned: false,
  accountId: null,
  url: null,
  test: false,
  attachedDomain: null,
  plannedDomain: null,
  fromPreset: true,
  unfilled: ["rating", "pages"],
  noindex: true,
  legalDetails: false,
  legalMissing: ["Επωνυμία", "ΔΟΥ", "Έδρα"],
};

const PUBLISHED: HandoverFacts = {
  ...NEW_SITE,
  provisioned: true,
  accountId: "c37183c7ff194115979e93e5b6228d1b",
  url: "https://dr-a.dr-a.workers.dev",
  plannedDomain: "dr-a.gr",
};

/** Lower-case Greek letters: an English sentence may name «ΑΦΜ» or «ΟΔΗΓΟΣ ΔΙΑΧΕΙΡΙΣΗΣ», never Greek prose. */
const GREEK_PROSE = /[ά-ώΐΰ]/;
/** Greek letters of any case. */
const GREEK = /[Ͱ-Ͽ]/;
/** A catalogue phrase of at least this many words is English prose, not a Cloudflare button name. */
const PHRASE_WORDS = 3;

/** The catalogue's English texts that are a phrase with no Greek in it. */
const ENGLISH_PHRASES = Object.values(ENGLISH).filter((english) => !GREEK.test(english) && english.trim().split(/\s+/).length >= PHRASE_WORDS);

function messagesOf(facts: HandoverFacts): HandoverMessage[] {
  return handoverSteps(facts).flatMap((step) => [step.message, step.laterMessage].filter((message): message is HandoverMessage => message !== undefined));
}

const GREEK_MESSAGES = [...messagesOf(NEW_SITE), ...messagesOf(PUBLISHED)];

before(async () => {
  await setUiLanguage("en");
});

after(async () => {
  await setUiLanguage("el");
});

test("in English the editor's own step texts are English, whole", () => {
  for (const facts of [NEW_SITE, PUBLISHED]) {
    for (const step of handoverSteps(facts, "online")) {
      assert.doesNotMatch(step.title, GREEK_PROSE, step.id);
      assert.doesNotMatch(step.detail, GREEK_PROSE, `${step.id}: ${step.detail}`);
    }
  }
});

test("a message for the Doctor stays the same Greek text whatever the editor's language", () => {
  const englishMessages = [...messagesOf(NEW_SITE), ...messagesOf(PUBLISHED)].map((message) => message.text);
  assert.ok(englishMessages.length >= 4, "the account and domain messages");
  assert.deepEqual(englishMessages, GREEK_MESSAGES.map((message) => message.text));
});

test("no Greek message for the Doctor contains an English phrase from the catalogue", () => {
  assert.ok(ENGLISH_PHRASES.length > 100, "the catalogue was read");
  for (const message of messagesOf(NEW_SITE).concat(messagesOf(PUBLISHED))) {
    assert.match(message.text, GREEK_PROSE, "the message is Greek");
    for (const phrase of ENGLISH_PHRASES) assert.ok(!message.text.includes(phrase), `«${phrase}» inside: ${message.text}`);
  }
});
