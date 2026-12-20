import loadableModule from "next/dist/shared/lib/loadable.shared-runtime";

/** The registry `next/dynamic` records its components in. A CommonJS module: loaded from an ES module its
 *  `default` export may arrive wrapped once more, depending on the loader. */
type LoadableRegistry = { preloadAll: () => Promise<unknown> };
const wrapped = loadableModule as unknown as LoadableRegistry & { default?: LoadableRegistry };
const loadable: LoadableRegistry = typeof wrapped.preloadAll === "function" ? wrapped : wrapped.default!;

/**
 * Loads every `next/dynamic` component the test file has imported, so `renderToStaticMarkup` draws them.
 *
 * A few client components sit in their own chunk (`NewsletterForm`, `DefinitionForm` through
 * `definition-form-lazy.tsx`; plan 36 task 5). The site's build waits for them before it
 * writes the HTML, but a test renders synchronously, and outside Next `next/dynamic` draws nothing until the
 * component's module has loaded. Call this once at the top of a test file that renders one of them, after its
 * imports: `await loadLazyComponents();`.
 */
export async function loadLazyComponents(): Promise<void> {
  await loadable.preloadAll();
}
