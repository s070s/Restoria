"use client";

import type { ComponentProps, RefObject } from "react";
import { ADMIN_TOKENS_CSS } from "@/lib/admin-palette";
import type { Content } from "@/lib/schema";
import { ADMIN_STYLES } from "./admin-styles";
import { OutlinePopoverBody, PageTabs, type PanelProps } from "./panels";
import type { PageCommandsHandle } from "./panels/page-tabs";
import { useNavigation } from "./shell/use-navigation";
import { KitStyles } from "./ui-kit/kit-styles";
import type { OpenDialog } from "./shell/shell-types";
import { SHELL_STYLES } from "./shell/shell-styles";
import { announcementIsOn, TaskBar } from "./shell/task-bar";
import { Toolbar } from "./shell/toolbar";

/** The frame's stylesheets: the tokens, the editor's, the kit's and the shell's. */
export function ShellStyleSheets() {
  return (
    <>
      <style href="restoria-admin-tokens" precedence="default">
        {ADMIN_TOKENS_CSS}
      </style>
      <style href="restoria-admin-editor" precedence="default">
        {ADMIN_STYLES}
      </style>
      <KitStyles />
      <style href="restoria-admin-shell" precedence="default">
        {SHELL_STYLES}
      </style>
    </>
  );
}

/** The task bar of the banner, with the announcement pill and the command search opening their places. */
export function ShellTaskBar({
  content,
  openSiteGroup,
  setDialog,
  ...taskBarProps
}: Omit<ComponentProps<typeof TaskBar>, "announcementOn" | "onOpenAnnouncement" | "onOpenPalette"> & {
  content: Content;
  openSiteGroup: ReturnType<typeof useNavigation>["openSiteGroup"];
  setDialog: (dialog: OpenDialog) => void;
}) {
  return (
    <TaskBar
      {...taskBarProps}
      announcementOn={announcementIsOn(content)}
      onOpenAnnouncement={() => openSiteGroup("announcement")}
      onOpenPalette={() => setDialog({ kind: "palette" })}
    />
  );
}

/** The toolbar row of the banner: the page tabs, the device switch, «Ενότητες» and «Ρυθμίσεις ιστότοπου». */
export function ShellToolbar({
  panelProps,
  pageCommands,
  ...toolbarProps
}: Omit<ComponentProps<typeof Toolbar>, "pageTabs" | "outline"> & {
  panelProps: PanelProps;
  pageCommands: RefObject<PageCommandsHandle | null>;
}) {
  return (
    <Toolbar
      {...toolbarProps}
      pageTabs={<PageTabs {...panelProps} handleRef={pageCommands} />}
      outline={(close) => <OutlinePopoverBody {...panelProps} onDone={close} />}
    />
  );
}
