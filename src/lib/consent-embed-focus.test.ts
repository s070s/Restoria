import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ConsentEmbed, focusEmbeddedFrame } from "@/components/shared/consent-embed";

/**
 * Audit E-12: pressing «load map / video» removes the button and puts the frame in its place, so focus must move
 * to that frame instead of falling to the top of the page. The placeholder's server HTML stays as it was.
 */

test("consent embed: focus moves to the frame that replaced the button", () => {
  let focused = 0;
  let asked = "";
  const container = {
    querySelector(selector: "iframe") {
      asked = selector;
      return { focus: () => void focused++ };
    },
  };
  focusEmbeddedFrame(container);
  assert.equal(asked, "iframe");
  assert.equal(focused, 1);
});

test("consent embed: no wrapper or no frame is not an error", () => {
  assert.doesNotThrow(() => focusEmbeddedFrame(null));
  assert.doesNotThrow(() => focusEmbeddedFrame({ querySelector: () => null }));
});

test("consent embed: the server HTML is still the placeholder with its button, and no frame", () => {
  const frame = createElement("iframe", { src: "https://www.google.com/maps/embed?pb=x", title: "Χάρτης" });
  const placeholder = { label: "Χάρτης", description: "Φόρτωση από Google.", buttonLabel: "Φόρτωση χάρτη", className: "h-64", children: frame };
  const markup = renderToStaticMarkup(createElement(ConsentEmbed, placeholder));
  assert.ok(markup.startsWith('<div class="flex w-full flex-col items-center justify-center gap-3 bg-muted/30 px-6 text-center h-64">'), markup);
  assert.ok(markup.includes(">Φόρτωση χάρτη</button>"), markup);
  assert.ok(!markup.includes("<iframe"), "nothing reaches the third party before the visitor asks");
});
