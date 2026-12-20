"use client";

import dynamic from "next/dynamic";

/**
 * `DefinitionForm` in its own chunk (plan 36 task 5). The contact-form section sits in the section registry,
 * which every section-built page imports, so a static import put the form library (react-hook-form, zod and its
 * resolver, the Turnstile widget, toasts) into the first load of every such page, form or not. Through
 * `next/dynamic` the form is still server-rendered where it is shown, and its chunk is fetched only there.
 */
export const DefinitionForm = dynamic(() =>
  import("./definition-form").then((module) => module.DefinitionForm),
);
