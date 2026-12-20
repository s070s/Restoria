import assert from "node:assert/strict";
import { test } from "node:test";
import { dynamicParams, generateMetadata, generateStaticParams } from "@/app/[locale]/services/[service]/page";
import { builtReaders } from "@/lib/content";
import { SERVICE_PLACEHOLDER_SLUG, SERVICE_SLUG_PATTERN } from "@/lib/service-pages";

/**
 * The `/services/[service]` route, driven by the instance's OWN document (`builtReaders`): a document without services has no
 * service pages and must export exactly one throwaway placeholder (`output: "export"` rejects an empty list; the build's
 * prune step deletes it, see service-routes.test.ts); a doctor document exports one param per `practice.services[]`
 * entry. The async page component itself needs a request context, so it is exercised by the live check in the todo.
 */
const slugs = builtReaders.getServicePages("el").map((service) => service.slug);
const skipWhenPages = slugs.length > 0 && "this document has service pages (needs a document without them)";
const skipWhenNone = slugs.length === 0 && "this document has no service pages (needs the doctor example, or a doctor site with at least one service)";
const meta = (locale: string, service: string) =>
  generateMetadata({ params: Promise.resolve({ locale, service }), searchParams: Promise.resolve({}) } as Parameters<typeof generateMetadata>[0]);

test("dynamicParams is false: output:'export' refuses a route that can render slugs it did not list", () => {
  assert.equal(dynamicParams, false);
});

test("no service pages: one placeholder param, and nothing renders for it", { skip: skipWhenPages }, async () => {
  assert.deepEqual(generateStaticParams(), [{ service: SERVICE_PLACEHOLDER_SLUG }]);
  assert.deepEqual(await meta("el", SERVICE_PLACEHOLDER_SLUG), {}, "the placeholder has no metadata (its page calls notFound())");
  assert.deepEqual(await meta("en", "cystoscopy"), {});
});

test("service pages: one param per service, list order, each a URL-safe slug", { skip: skipWhenNone }, () => {
  assert.deepEqual(generateStaticParams(), slugs.map((service) => ({ service })));
  for (const slug of slugs) assert.match(slug, SERVICE_SLUG_PATTERN);
  assert.ok(!slugs.includes(SERVICE_PLACEHOLDER_SLUG));
});

test("service pages: title, description and the self-canonical + hreflang set, in both locales; no page-level openGraph", { skip: skipWhenNone }, async () => {
  for (const locale of ["el", "en"] as const) {
    for (const slug of slugs) {
      const m = await meta(locale, slug);
      assert.ok(typeof m.title === "string" && m.title.length > 0, `${locale}/${slug} title`);
      assert.ok(typeof m.description === "string" && m.description.length > 0, `${locale}/${slug} description`);
      assert.ok(m.description.length <= 160, `${locale}/${slug} description stays within a search snippet`);
      assert.equal(m.alternates?.canonical, `/${locale}/services/${slug}`);
      assert.deepEqual(m.alternates?.languages, {
        el: `/el/services/${slug}`,
        en: `/en/services/${slug}`,
        "x-default": `/el/services/${slug}`,
      });
      assert.ok(!("openGraph" in m), "a page-level openGraph would replace the layout's whole object (og:url, og:image ...)");
    }
  }
  assert.deepEqual(await meta("el", "no-such-service"), {});
  assert.deepEqual(await meta("el", SERVICE_PLACEHOLDER_SLUG), {});
});
