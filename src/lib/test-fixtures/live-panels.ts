import { createElement, Fragment, type ReactNode } from "react";
import type { PreviewDevice } from "@/app/admin/live-preview";
import { OutlinePopoverBody } from "@/app/admin/panels/outline-popover";
import { PageTabs } from "@/app/admin/panels/page-tabs";
import type { PanelProps } from "@/app/admin/panels/panel-props";
import { SectionInspector } from "@/app/admin/panels/section-inspector";
import type { FocusRequest } from "@/app/admin/tab-pages";
import type { Content } from "@/lib/schema";
import { sectionKey } from "@/lib/section-keys";

/** What the live panels of the editor frame take, for page `slug` of `content` with the section at raw index `selectedIndex` selected. */
export interface LivePanelsProps {
  content: Content;
  slug?: string;
  /** Raw index of the selected section on the page, −1 for none. */
  selectedIndex?: number;
  selectedField?: string;
  focusRequest?: FocusRequest | null;
  advanced?: boolean;
  device?: PreviewDevice;
  onPage?: (slug: string) => void;
  onEditBlock?: (blockId: string) => void;
}

/**
 * The page tabs, the «Ενότητες» popover body and the inspector side by side, as the editor frame draws them (the
 * old Σελίδες tab is no longer mounted): what the tests read the page list, the outline and a section's settings
 * in. The inspector shows page settings only through its store, which a static render never reads, so those are
 * rendered with `PageSettings` itself.
 */
export function livePanels(props: LivePanelsProps): ReactNode {
  const { content, slug = "home", selectedIndex = -1, selectedField, focusRequest = null, advanced = false, device = "desktop", onPage = () => undefined, onEditBlock = () => undefined } = props;
  const noop = () => undefined;
  const activePage = content.pages.find((page) => page.slug === slug) ?? null;
  const entry = selectedIndex >= 0 && activePage ? activePage.sections[selectedIndex] : null;
  const panel = {
    panes: { focusRequest, onFocusHandled: noop, effectiveDevice: device },
    pages: {
      activePage,
      choosePage: onPage,
      selectedIndex,
      selection: entry ? { key: sectionKey(entry), field: selectedField, nonce: 1 } : null,
      select: noop,
    },
    siteMedia: {},
    content,
    locale: "el",
    advanced,
    setAdvanced: noop,
    activeBlockId: null,
    setActiveBlockId: noop,
    openBlock: onEditBlock,
  } as unknown as PanelProps;
  return createElement(Fragment, null, createElement(PageTabs, panel), createElement(OutlinePopoverBody, { ...panel, onDone: noop }), createElement(SectionInspector, panel));
}
