/**
 * `<ResponsiveImage>`'s markup (plan 30 p30-04): an avif and a webp `<source>` with the pipeline's variants, and the
 * untouched original as a plain `<img>` with no `srcset` of its own, because no same-format jpg/png variant is generated.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement, type ComponentProps } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { ResponsiveImage } from "@/components/shared/responsive-image";

const count = (text: string, pattern: RegExp) => (text.match(pattern) ?? []).length;
const render = (props: Partial<ComponentProps<typeof ResponsiveImage>> = {}) =>
  renderToStaticMarkup(
    createElement(ResponsiveImage, {
      src: "content/media/gallery/a.jpg",
      url: "/media/gallery/a.jpg",
      alt: "A",
      width: 1200,
      height: 800,
      ...props,
    }),
  );

test("a known width: an avif source, a webp source, and the original as the plain img", () => {
  const out = render({ sizes: "50vw" });
  assert.equal(count(out, /<picture[\s>]/g), 1);
  assert.ok(
    out.includes(
      '<source type="image/avif" srcSet="/media-optimized/gallery/a-400.avif 400w, /media-optimized/gallery/a-800.avif 800w, /media-optimized/gallery/a-1200.avif 1200w" sizes="50vw"/>',
    ),
  );
  assert.ok(
    out.includes(
      '<source type="image/webp" srcSet="/media-optimized/gallery/a-400.webp 400w, /media-optimized/gallery/a-800.webp 800w, /media-optimized/gallery/a-1200.webp 1200w" sizes="50vw"/>',
    ),
  );
  assert.ok(out.indexOf('type="image/avif"') < out.indexOf('type="image/webp"'), "avif is listed first");
  assert.ok(out.includes('<img src="/media/gallery/a.jpg" alt="A" width="1200" height="800"'));
});

test("the img has no srcset and no sizes, and nothing names a same-format variant", () => {
  const out = render();
  const image = /<img [^>]*>/.exec(out)?.[0] ?? "";
  assert.ok(image.startsWith("<img "), out);
  assert.ok(!/srcSet=|sizes=/i.test(image), image);
  assert.ok(!/media-optimized\/[^"\s]*\.(jpe?g|png)/i.test(out), "only .avif and .webp variants are named");
});

test("a .jpeg or upper-case source names the variants the script writes", () => {
  const out = render({ src: "content/media/gallery/B.JPEG", url: "/media/gallery/B.JPEG" });
  assert.ok(out.includes("/media-optimized/gallery/B-800.webp 800w"));
  assert.ok(out.includes("/media-optimized/gallery/B-800.avif 800w"));
});

test("priority and fill land on the img, never on the sources", () => {
  const out = render({ priority: true, fill: true });
  const image = /<img [^>]*>/.exec(out)?.[0] ?? "";
  assert.ok(image.includes('loading="eager"') && image.includes('fetchPriority="high"'), image);
  assert.ok(image.includes("position:absolute") && !image.includes("width=\"1200\""), "fill: absolutely positioned, no intrinsic size attributes");
  assert.equal(count(out, /<source [^>]*(loading|fetchPriority)=/g), 0);
});

test("a plain img, no picture, when there is nothing to size variants against or they would show the wrong picture", () => {
  const unsized = render({ width: null, height: null });
  const svg = render({ src: "content/media/logo.svg", url: "/media/logo.svg" });
  const stagedPreview = render({ url: "blob:preview/staged" });
  for (const out of [unsized, svg, stagedPreview]) {
    assert.equal(count(out, /<picture[\s>]/g), 0, out);
    assert.equal(count(out, /<img /g), 1, out);
    assert.ok(!out.includes("srcSet"), out);
  }
  assert.ok(stagedPreview.includes('src="blob:preview/staged"'));
});

test("no url, no image", () => {
  assert.equal(render({ url: null }), "");
});
