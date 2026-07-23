/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowseTabState, TabId } from "../../../../shared/types.js";
import { Tabs, TabsContent } from "../ui/tabs.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { WorkspaceTabStrip } from "./WorkspaceTabStrip.js";
import type { WorkspaceTabStripProps } from "./workspaceTopBarTypes.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceTabStrip", () => {
  it("composes controlled tabs with independent close and new-tab actions", async () => {
    const activeTab = tab("tab-one", "logs", "archive/");
    const inactiveTab = tab("tab-two", "backups");
    const onActivateTab = vi.fn<(tab: BrowseTabState) => void>();
    const onCloseTab = vi.fn<(tab: BrowseTabState) => void>();
    const onCloseTabAuxClick = vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>();
    const onNewTab = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <Tabs
          defaultValue={activeTab.id}
          onValueChange={(value) => {
            const nextTab = [activeTab, inactiveTab].find((item) => item.id === value);
            if (nextTab) {
              onActivateTab(nextTab);
            }
          }}
        >
          <WorkspaceTabStrip
            tabs={[activeTab, inactiveTab]}
            onCloseTab={onCloseTab}
            onCloseTabAuxClick={onCloseTabAuxClick}
            onNewTab={onNewTab}
          />
          <TabsContent keepMounted value={activeTab.id}>
            Logs workspace
          </TabsContent>
          <TabsContent keepMounted value={inactiveTab.id}>
            Backups workspace
          </TabsContent>
        </Tabs>
      </TooltipProvider>,
    );

    const tabList = screen.getByRole("tablist");
    const activeTrigger = screen.getByRole("tab", { name: "Activate tab s3://logs/archive/" });
    const inactiveTrigger = screen.getByRole("tab", { name: "Activate tab s3://backups/" });
    const scrollArea = tabList.closest<HTMLElement>('[data-slot="scroll-area"]');
    expect(scrollArea).toBeInTheDocument();
    const viewport = (scrollArea as HTMLElement).querySelector<HTMLElement>(
      '[data-slot="scroll-area-viewport"]',
    );
    expect(viewport).toContainElement(tabList);
    expect(viewport).toBeInstanceOf(HTMLElement);
    defineScrollSize(viewport as HTMLElement, {
      clientHeight: 40,
      clientWidth: 200,
      scrollHeight: 40,
      scrollWidth: 400,
    });
    fireEvent.scroll(viewport as HTMLElement);
    await waitFor(() => {
      const horizontalScrollbar = (scrollArea as HTMLElement).querySelector<HTMLElement>(
        '[data-slot="scroll-area-scrollbar"]',
      );
      expect(horizontalScrollbar).toHaveAttribute("data-orientation", "horizontal");
      expect(scrollArea).toContainElement(horizontalScrollbar);
      expect(viewport).not.toContainElement(horizontalScrollbar);
    });
    expect(tabList).toContainElement(activeTrigger);
    expect(activeTrigger).toHaveAttribute("aria-selected", "true");
    expect(inactiveTrigger).toHaveAttribute("aria-selected", "false");
    expect(activeTrigger).not.toHaveAttribute("title");
    expect(
      document.getElementById(activeTrigger.getAttribute("aria-controls") ?? ""),
    ).toHaveTextContent("Logs workspace");

    await user.click(inactiveTrigger);
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Backups workspace");
    await user.click(screen.getByRole("button", { name: "Close tab s3://backups/" }));
    await user.click(screen.getByRole("button", { name: "New tab" }));
    fireEvent(activeTrigger, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

    expect(onActivateTab).toHaveBeenCalledWith(inactiveTab);
    expect(onCloseTab).toHaveBeenCalledWith(inactiveTab);
    expect(onNewTab).toHaveBeenCalledOnce();
    expect(onCloseTabAuxClick).toHaveBeenCalledWith(activeTab, expect.any(Object));
  });
});

function tab(id: string, bucket: string, prefix = ""): BrowseTabState {
  return {
    id: id as TabId,
    bucket,
    prefix,
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
  };
}

function defineScrollSize(
  element: HTMLElement,
  size: {
    clientHeight: number;
    clientWidth: number;
    scrollHeight: number;
    scrollWidth: number;
  },
): void {
  for (const [property, value] of Object.entries(size)) {
    Object.defineProperty(element, property, { configurable: true, value });
  }
}
