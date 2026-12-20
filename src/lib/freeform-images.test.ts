import assert from "node:assert/strict";
import { test } from "node:test";
import { NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { FreeformSection, type MediaDimensionsFn } from "@/components/sections/freeform";
import elMessages from "@/messages/el.json";

/**
 * Audit E-11: a freeform section's image and gallery pictures load lazily, decode off the main thread and, when
 * the picture's size is known, carry it so the page does not jump as they arrive. The classes (the drawn look)
 * stay exactly what they were.
 */

const mediaUrl = (path: unknown) => (typeof path === "string" && path ? `/media/${path.replace(/^content\/media\//, "")}` : null);
const SIZES: Record<string, { width: number; height: number }> = { "content/media/known.jpg": { width: 1600, height: 900 } };
const mediaDimensions: MediaDimensionsFn = (path) => (typeof path === "string" ? (SIZES[path] ?? null) : null);

function render(elements: unknown[], withDimensions = true): string {
  const intl = { locale: "el", messages: elMessages, timeZone: "Europe/Athens", onError() {} } as unknown as ComponentProps<
    typeof NextIntlClientProvider
  >;
  const section = createElement(FreeformSection, {
    props: { elements },
    mediaUrl,
    mediaDimensions: withDimensions ? mediaDimensions : undefined,
  });
  return renderToStaticMarkup(createElement(NextIntlClientProvider, intl, section));
}

const imagesIn = (markup: string): string[] => markup.match(/<img [^>]*>/g) ?? [];
/** The first picture's tag, or "" when there is none (so a missing picture fails the checks below). */
const firstImage = (markup: string): string => imagesIn(markup)[0] ?? "";

test("freeform image: lazy, async and sized when its size is known", () => {
  const image = firstImage(render([{ id: "a", type: "image", props: { src: "content/media/known.jpg", alt: "Ιατρείο" } }]));
  assert.ok(image.includes('loading="lazy"'), image);
  assert.ok(image.includes('decoding="async"'), image);
  assert.ok(image.includes('width="1600"') && image.includes('height="900"'), image);
  assert.ok(image.includes('class="w-full rounded-lg object-cover"'), "the drawn look is unchanged");
});

test("freeform gallery: every tile lazy and async; only a known size is written", () => {
  const images = imagesIn(render([{ id: "g", type: "gallery", props: { images: ["content/media/known.jpg", "content/media/other.jpg"] } }]));
  assert.equal(images.length, 2);
  for (const image of images) {
    assert.ok(image.includes('loading="lazy"') && image.includes('decoding="async"'), image);
    assert.ok(image.includes('class="aspect-square w-full rounded-md object-cover"'), image);
  }
  assert.ok((images[0] ?? "").includes('width="1600"'), "the known picture is sized");
  assert.ok(!(images[1] ?? "").includes("width="), "an unknown size writes no width or height");
});

test("freeform image: without a size reader the picture still loads lazily", () => {
  const image = firstImage(render([{ id: "a", type: "image", props: { src: "content/media/known.jpg" } }], false));
  assert.ok(image.includes('loading="lazy"') && !image.includes("width="), image);
});

test("freeform gallery: a {src, alt} picture gets its description; an old plain path still draws, alt empty (FREE-6)", () => {
  const images = imagesIn(
    render([
      {
        id: "g",
        type: "gallery",
        props: { images: [{ src: "content/media/known.jpg", alt: "Η αίθουσα αναμονής" }, "content/media/other.jpg", { src: null, alt: "χωρίς αρχείο" }] },
      },
    ]),
  );
  assert.equal(images.length, 2, "a row without a file draws nothing");
  assert.ok((images[0] ?? "").includes('alt="Η αίθουσα αναμονής"'), images[0]);
  assert.ok((images[1] ?? "").includes('alt=""') && (images[1] ?? "").includes("/media/other.jpg"), images[1]);
});
