"use client";

import dynamic from "next/dynamic";

/**
 * The phone tab bar (`site.header.mobileMenu: "tabs"`) in its own chunk (plan 42 audit item 7). `SiteShell` imports it
 * statically, so every page of every site fetched its code, though only the sites that chose the tab bar draw it. Through
 * `next/dynamic` it is still server-rendered exactly as before, and only a page that draws it fetches the code.
 */
export const MobileTabBar = dynamic(() => import("./mobile-tab-bar").then((module) => module.MobileTabBar));
