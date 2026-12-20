import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps, type ReactElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { NextIntlClientProvider } from "next-intl";
import doctorExample from "../../content/examples/doctor.content.json";
import { Footer } from "@/components/layout/footer";
import { ContactDetails } from "@/components/sections/contact-details";
import { Services } from "@/components/sections/services";
import {
  SERVICE_IMAGE_CLASS,
  SERVICE_IMAGE_LINKED_CLASS,
  SERVICE_IMAGE_WRAP_CLASS,
  SERVICE_REVEAL_STAGGER,
} from "@/lib/parts/recipes";
import { SectionHeading } from "@/components/shared/section-heading";
import { createReaders } from "@/lib/readers";
import { parseContent } from "@/lib/schema";
import messages from "../messages/el.json";

/*
 * The dr-deigmatias fork's heading, footer and service-card changes, ported into the engine (plan 34, DESIGN §10
 * P1): an empty title promotes the kicker to the heading (same accent uppercase text at the title's size and
 * level, not the small `.kicker` label), the footer's brand line sits above the wordmark, and the services
 * reveal stagger is 40 ms, with the 4:3 photo-card classes landed for wave D.
 */

const intl = { locale: "el", messages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const html = (element: ReactElement) => renderToStaticMarkup(createElement(NextIntlClientProvider, intl, element));
const readers = createReaders(parseContent(doctorExample), { generatedMediaDimensions: {}, mediaIndex: {}, assertSample: false });

test("SectionHeading: a kicker and a title draw the small label and the heading", () => {
  const out = html(createElement(SectionHeading, { kicker: "Υπηρεσίες", title: "Τι προσφέρουμε" }));
  assert.ok(out.includes('<p class="kicker">Υπηρεσίες</p>'), out);
  assert.ok(/<h2 class="mt-4 text-4xl leading-tight text-balance md:text-5xl">Τι προσφέρουμε<\/h2>/.test(out), out);
});

test("SectionHeading: no title promotes the kicker to the heading, at the title's size and level", () => {
  for (const as of ["h1", "h2"] as const) {
    const out = html(createElement(SectionHeading, { kicker: "Υπηρεσίες", as }));
    assert.ok(out.includes(`<${as} class="text-4xl leading-tight text-balance text-gold case-titles md:text-5xl">Υπηρεσίες</${as}>`), out);
    assert.ok(!out.includes('class="kicker"'), "no separate small label");
  }
});

test("SectionHeading: a title without a kicker has no empty label; neither draws no heading", () => {
  const titleOnly = html(createElement(SectionHeading, { title: "Τι προσφέρουμε", kicker: "" }));
  assert.ok(!titleOnly.includes('class="kicker"') && titleOnly.includes(">Τι προσφέρουμε</h2>"), titleOnly);
  const neither = html(createElement(SectionHeading, { subtitle: "Μόνο υπότιτλος" }));
  assert.ok(!/<h[1-6][\s>]/.test(neither) && neither.includes("Μόνο υπότιτλος"), neither);
});

test("ContactDetails: no title promotes the kicker to the heading, like SectionHeading", () => {
  const contact = readers.getContactFacts();
  const promoted = html(createElement(ContactDetails, { kicker: "Επικοινωνία", contact, as: "h1" }));
  assert.ok(promoted.includes('<h1 class="text-4xl break-words text-gold case-titles md:text-5xl">Επικοινωνία</h1>'), promoted);
  assert.ok(!promoted.includes('class="kicker"'));
  const both = html(createElement(ContactDetails, { kicker: "Επικοινωνία", title: "Κλείστε ραντεβού", contact, as: "h1" }));
  assert.ok(both.includes('<p class="kicker">Επικοινωνία</p>') && both.includes(">Κλείστε ραντεβού</h1>"), both);
});

test("Services: without a title of its own the kicker (or its fallback) is the heading", () => {
  const services = [{ slug: "a", name: "Α", description: "Περιγραφή.", duration: null, iconSrc: null, href: null }];
  const out = html(createElement(Services, { services, as: "h2" }));
  assert.ok(/<h2 class="[^"]*text-gold case-titles[^"]*">Υπηρεσίες<\/h2>/.test(out), out);
  assert.ok(!out.includes(messages.services.title), "no title fallback");
});

test("Services: a 40 ms reveal stagger, and the fork's 4:3 photo-card classes for wave D", () => {
  assert.equal(SERVICE_REVEAL_STAGGER, 0.04);
  assert.equal(SERVICE_IMAGE_WRAP_CLASS, "relative aspect-4/3 w-full overflow-hidden bg-gold/10");
  assert.equal(SERVICE_IMAGE_CLASS, "size-full object-cover");
  assert.ok(SERVICE_IMAGE_LINKED_CLASS.startsWith(SERVICE_IMAGE_CLASS), "the linked photo is the still photo plus the response");
  for (const token of SERVICE_IMAGE_LINKED_CLASS.split(" ")) {
    if (/(^|:)-?(translate|scale)-/.test(token)) assert.ok(token.startsWith("motion-safe:"), `${token} moves under reduced motion`);
  }
  assert.ok(SERVICE_IMAGE_LINKED_CLASS.includes("motion-safe:group-hover:scale-105") && SERVICE_IMAGE_LINKED_CLASS.includes("motion-reduce:transition-none"));
});

test("Footer: the brand line sits above the wordmark, styled like the other columns' labels", () => {
  const footer = (brandLine: string) =>
    html(
      createElement(Footer, {
        brand: { wordmark: "ΙΑΤΡΕΙΟ", name: "Ιατρείο", brandLine },
        blurb: "",
        newsletter: null,
        showLocation: false,
        legalIdentity: null,
        contact: readers.getContactFacts(),
        legalLinks: [],
        locale: "el",
      }),
    );
  const out = footer("Ουρολόγος");
  const line = out.indexOf('<p class="text-[0.8125rem] font-medium tracking-[0.25em] text-gold case-labels">Ουρολόγος</p>');
  const wordmark = out.indexOf('<p class="font-display text-2xl tracking-wide mt-4">ΙΑΤΡΕΙΟ</p>');
  assert.ok(line >= 0 && wordmark > line, out);
  const plain = footer("");
  assert.ok(plain.includes('<p class="font-display text-2xl tracking-wide">ΙΑΤΡΕΙΟ</p>'), "no brand line: no gap above the wordmark");
});
