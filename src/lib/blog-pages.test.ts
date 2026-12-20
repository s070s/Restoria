import assert from "node:assert/strict";
import { test } from "node:test";
import { createTranslator, NextIntlClientProvider } from "next-intl";
import { createElement, type ComponentProps, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { renderTaxonomyArchive, taxonomyArchiveMetadata } from "@/app/[locale]/blog/taxonomy-archive";
import { PostGrid } from "@/components/blog/post-grid";
import type { BlogIndexEntry } from "@/lib/schema";
import { loadLazyComponents } from "@/lib/test-fixtures/lazy-components";
import el from "@/messages/el.json";
import en from "@/messages/en.json";

process.env.TZ = "Europe/Athens";
await loadLazyComponents();

type BlogTranslator = NonNullable<Parameters<typeof renderTaxonomyArchive>[4]>;
type MetaBlogTranslator = NonNullable<Parameters<typeof taxonomyArchiveMetadata>[3]>;

const POST: BlogIndexEntry = { slug: "first", title: { el: "Πρώτο", en: "First" }, excerpt: { el: "α", en: "a" }, coverImage: null, tags: [], categories: [], status: "published", publishedAt: "2026-01-02", updatedAt: "2026-01-02" };

const INTL = { locale: "el", messages: el, timeZone: "Europe/Athens" } as unknown as ComponentProps<typeof NextIntlClientProvider>;
const inIntl = (node: ReactNode) => renderToStaticMarkup(createElement(NextIntlClientProvider, INTL, node));
const grid = (covers: ComponentProps<typeof PostGrid>["covers"]) => inIntl(createElement(PostGrid, { posts: [POST], covers, locale: "el", emptyMessage: "-", readMoreLabel: "+" }));

test("AUD-04-e-003: a post card without a cover draws no empty cover box", () => {
  const html = grid({});
  assert.ok(!html.includes("aspect-16/10"), "no cover box");
  assert.ok(!html.includes("bg-accent"), "no stand-in box");
});

test("AUD-04-e-003: a post card with a cover draws one box with the image", () => {
  const html = grid({ first: { url: "/c.jpg", width: 800, height: 500 } });
  assert.equal(html.split("aspect-16/10").length - 1, 1);
  assert.match(html, /<img/);
});

test("AUD-04-e-002: the archive page links back to the blog list", async () => {
  const html = inIntl(await renderTaxonomyArchive("tag", "x", "el", [], createTranslator({ locale: "el", messages: el, namespace: "blog" }) as unknown as BlogTranslator));
  assert.match(html, /href="(\/el)?\/blog"/);
  assert.ok(html.includes("Όλα τα άρθρα"));
  assert.equal(el.blog.allPosts, "Όλα τα άρθρα");
});

test("AUD-14-a-001: a category and two tags each describe themselves, never as the blog list does", async () => {
  for (const [locale, messages] of [["el", el], ["en", en]] as const) {
    const translator = createTranslator({ locale, messages, namespace: "meta.blog" }) as unknown as MetaBlogTranslator;
    const archives = [["category", "News"], ["tag", "Care"], ["tag", "News"]] as const;
    const descriptions = await Promise.all(archives.map(async ([kind, name]) => (await taxonomyArchiveMetadata(kind, name, locale, translator)).description));
    assert.equal(new Set(descriptions).size, 3, `${locale}: three different descriptions`);
    descriptions.forEach((description, index) => {
      assert.ok(description?.includes(archives[index][1]), `${locale}: the description holds the name`);
      assert.notEqual(description, messages.meta.blog.description, `${locale}: not the blog list's description`);
    });
  }
});

test("AUD-14-a-001: el and en meta.blog have the same keys", () => {
  assert.deepEqual(Object.keys(el.meta.blog).sort(), Object.keys(en.meta.blog).sort());
});
