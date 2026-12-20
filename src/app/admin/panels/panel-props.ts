import type { Content } from "@/lib/schema";
import type { Locale } from "@/lib/types";
import type { usePageSelection } from "../shell/use-page-selection";
import type { usePanes } from "../shell/use-panes";
import type { useSiteMedia } from "../shell/use-site-media";

/**
 * What every panel of the editor frame takes (plan 62 Phase 5, PHASE5 §3.8): the layout state, the page and the
 * selection, the site's media, the document, and the frame's few switches. The shell builds it once per render and
 * hands the same object to the inspector, the settings sheet, the page tabs and the outline popover.
 */
export interface PanelProps {
  panes: ReturnType<typeof usePanes>;
  pages: ReturnType<typeof usePageSelection>;
  siteMedia: ReturnType<typeof useSiteMedia>;
  content: Content;
  locale: Locale;
  /** The «Για προχωρημένους» switch (the JSON view in the Help menu), kept per browser by the frame. */
  advanced: boolean;
  setAdvanced: (on: boolean) => void;
  /** The block chosen in the «Κοινές ενότητες» card. */
  activeBlockId: string | null;
  setActiveBlockId: (id: string | null) => void;
  /** A synced placement's «Άνοιγμα κοινής ενότητας»: the «Κοινές ενότητες» card on that block. */
  openBlock: (id: string) => void;
}
