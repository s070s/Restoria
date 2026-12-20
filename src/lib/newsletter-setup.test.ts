import assert from "node:assert/strict";
import { test } from "node:test";
import doctorExample from "../../content/examples/doctor.content.json";
import {
  isNewsletterShown,
  listIdNumber,
  newsletterCheckSentence,
  newsletterSetupGaps,
  newsletterSetupSentence,
  RETURN_PAGE_DEFAULT_LABEL,
  returnPageChoices,
} from "./newsletter-setup";
import { parseContent, type Content } from "./schema";

/** The example doctor site (no newsletter anywhere), changed by `change` before it is parsed. */
function site(change: (raw: Record<string, unknown> & typeof doctorExample) => void = () => {}): Content {
  const raw = structuredClone(doctorExample) as Record<string, unknown> & typeof doctorExample;
  change(raw);
  return parseContent(raw);
}

const NEWSLETTER_SECTION = { type: "newsletter", props: {} };

function withFooterNewsletter(enabled: boolean) {
  return (raw: Record<string, unknown>) => {
    const siteBlock = (raw.site ?? {}) as Record<string, unknown>;
    const footer = (siteBlock.footer ?? {}) as Record<string, unknown>;
    raw.site = { ...siteBlock, footer: { ...footer, newsletter: { enabled, title: { el: "", en: "" }, body: { el: "", en: "" } } } };
  };
}

function setBrevo(content: Content, brevo: Partial<Content["integrations"]["brevo"]>): Content {
  return { ...content, integrations: { ...content.integrations, brevo: { ...content.integrations.brevo, ...brevo } } };
}

test("a site that shows no newsletter form is never warned, whatever its Brevo set-up", () => {
  const content = site();
  assert.equal(isNewsletterShown(content), false);
  assert.deepEqual(newsletterSetupGaps(content), []);
  assert.equal(newsletterSetupSentence(newsletterSetupGaps(content)), null);
  assert.deepEqual(newsletterSetupGaps(site(withFooterNewsletter(false))), [], "a footer column switched off");
});

test("the footer column switched on shows the form, and the missing list and template are named", () => {
  const content = site(withFooterNewsletter(true));
  assert.equal(isNewsletterShown(content), true);
  assert.deepEqual(newsletterSetupGaps(content), ["list", "template"]);
  assert.deepEqual(newsletterSetupGaps(setBrevo(content, { listId: 12 })), ["template"]);
  assert.deepEqual(newsletterSetupGaps(setBrevo(content, { listId: "12", doiTemplateId: 3 })), []);
  assert.deepEqual(newsletterSetupGaps(setBrevo(content, { listId: 0, doiTemplateId: 3 })), ["list"], "0 is no list, as the Worker reads it");
  const noDomain = { ...setBrevo(content, { listId: 12, doiTemplateId: 3 }), identity: { ...content.identity, domain: null } };
  assert.deepEqual(newsletterSetupGaps(noDomain), ["domain"]);
});

test("a newsletter section counts on a served page, inline or through a shared block, but not hidden or on a page switched off", () => {
  const onAbout = site((raw) => {
    raw.pages.find((page) => page.slug === "about")!.sections.push(NEWSLETTER_SECTION as never);
  });
  assert.equal(isNewsletterShown(onAbout), true);

  const hidden = site((raw) => {
    raw.pages.find((page) => page.slug === "about")!.sections.push({ ...NEWSLETTER_SECTION, hidden: true } as never);
  });
  assert.equal(isNewsletterShown(hidden), false);

  const pageOff = site((raw) => {
    const about = raw.pages.find((page) => page.slug === "about")! as Record<string, unknown> & { sections: unknown[] };
    about.sections.push(NEWSLETTER_SECTION);
    about.enabled = false;
  });
  assert.equal(isNewsletterShown(pageOff), false);

  const shared = site((raw) => {
    raw.blocks = { signup: NEWSLETTER_SECTION } as never;
    raw.pages.find((page) => page.slug === "home")!.sections.push({ $ref: "signup", mode: "synced" } as never);
  });
  assert.equal(isNewsletterShown(shared), true);
});

test("the editor's and the publish check's sentences name every missing field, in plain Greek", () => {
  assert.equal(newsletterSetupSentence([]), null);
  assert.equal(newsletterCheckSentence([]), null);
  const one = newsletterSetupSentence(["template"])!;
  assert.match(one, /δεν έχει οριστεί «Πρότυπο email»\./);
  assert.match(one, /«Κλειδί Brevo…»/);
  const all = newsletterCheckSentence(["list", "template", "domain"])!;
  assert.match(all, /δεν έχουν οριστεί «Λίστα παραληπτών ενημερωτικού», «Πρότυπο email» και «Τομέας»/);
  assert.match(all, /«Φόρμες» → «Newsletter»/);
});

test("returnPageChoices: the home page first (stored as nothing), then every other served page by its tab name", () => {
  const content = site();
  const choices = returnPageChoices(content, null);
  assert.deepEqual(choices[0], { value: "", label: RETURN_PAGE_DEFAULT_LABEL });
  assert.ok(!choices.some((choice) => choice.value === "home"));
  assert.deepEqual(
    choices.find((choice) => choice.value === "services"),
    { value: "services", label: "Όλες οι υπηρεσίες" },
  );
});

test("returnPageChoices keeps a stored page the site no longer serves, marked, so the dropdown shows what is stored", () => {
  const choices = returnPageChoices(site(), "old-offers");
  const stale = choices.find((choice) => choice.value === "old-offers");
  assert.ok(stale);
  assert.match(stale.label, /δεν εμφανίζεται πια/);
  assert.equal(returnPageChoices(site(), "services").filter((choice) => choice.value === "services").length, 1);
});

test("listIdNumber: a number or a numeric text as a number, anything else as empty", () => {
  assert.equal(listIdNumber(12), 12);
  assert.equal(listIdNumber("12"), 12);
  assert.equal(listIdNumber(" "), null);
  assert.equal(listIdNumber("abc"), null);
  assert.equal(listIdNumber(null), null);
});
