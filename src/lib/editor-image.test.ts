import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { EditorImage } from "../app/admin/editor-image";

test("EditorImage renders a plain img the way the editor's thumbnails and previews need it", () => {
  const html = renderToStaticMarkup(
    createElement(EditorImage, { src: "blob:http://localhost/x", alt: "", className: "media-thumb", width: 0, height: 0, loading: "lazy", decoding: "async" }),
  );
  assert.match(html, /^<img /);
  assert.match(html, /class="media-thumb"/);
  assert.match(html, /width="0"/);
  assert.match(html, /height="0"/);
  assert.match(html, /data-nimg="1"/);
  assert.match(html, /loading="lazy"/);
  assert.match(html, /decoding="async"/);
  assert.match(html, /style="color:transparent"/);
  assert.match(html, /src="blob:http:\/\/localhost\/x"/);
  assert.doesNotMatch(html, /srcSet|srcset/);
});
