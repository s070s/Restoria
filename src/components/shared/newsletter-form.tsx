"use client";

import dynamic from "next/dynamic";

/**
 * The newsletter form, in its own chunk (plan 36 task 5). The footer and the newsletter section import it, so
 * a static import put the form's toasts into the first load of every page, of every site, newsletter or not
 * (its address check is a plain pattern, `isValidEmail`: zod stays out of the browser, todo p30-02). Through
 * `next/dynamic` it is still server-rendered where it is shown, and its chunk is fetched only by pages that
 * show it.
 */
export const NewsletterForm = dynamic(() =>
  import("./newsletter-form-fields").then((module) => module.NewsletterFormFields),
);
