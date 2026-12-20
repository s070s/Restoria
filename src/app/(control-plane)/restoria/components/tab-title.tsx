"use client";

import { useEffect } from "react";
import { useUiLanguage } from "@/lib/ui-text/use-ui-language";
import { tabTitle, type TabScreen } from "../lib/dashboard-copy";

/**
 * Keeps the tab's title in the interface language while the page is open: the page's metadata is read once per
 * request, so a language change made here (the dashboard's menu, the editor's settings) would leave the old one.
 * Draws nothing.
 */
export function TabTitle({ screen, name }: { screen: TabScreen; name?: string }) {
  useUiLanguage();
  const title = tabTitle(screen, name);
  useEffect(() => {
    document.title = title;
  }, [title]);
  return null;
}
