/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BrowseTabState, TabId } from "../../../../shared/types.js";
import { Tabs, TabsContent } from "../ui/tabs.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { WorkspaceTabStrip } from "./WorkspaceTabStrip.js";
import { buildWorkspaceTabStripModel } from "./workspaceTabStripModel.js";
import type { WorkspaceTabStripProps } from "./workspaceTopBarTypes.js";

afterEach(() => {
  cleanup();
});

describe("WorkspaceTabStrip", () => {
  it("composes controlled tabs with independent close and new-tab actions", async () => {
    const activeTab: BrowseTabState = {
      ...tab("tab-one", "logs", "archive/"),
      connectionId: "connection-one" as BrowseTabState["connectionId"],
      loaded: false,
      selectedKeys: ["archive/report.txt"],
    };
    const inactiveTab = tab("tab-two", "backups");
    const onActivateTab = vi.fn<(tab: BrowseTabState) => void>();
    const onCloseTab = vi.fn<WorkspaceTabStripProps["onCloseTab"]>(async () => undefined);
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
            activeTab={activeTab}
            creatingNewTab={false}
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
    const activeCloseButton = screen.getByRole("button", {
      name: "Close tab s3://logs/archive/",
    });
    const inactiveCloseButton = screen.getByRole("button", {
      name: "Close tab s3://backups/",
    });
    const scrollArea = tabList.closest<HTMLElement>('[data-slot="scroll-area"]');
    expect(tabList).toHaveAttribute("data-variant", "line");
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
    expect(activeTrigger).toHaveFocus();
    expect(activeTrigger).toHaveAttribute("aria-selected", "true");
    expect(inactiveTrigger).toHaveAttribute("aria-selected", "false");
    expect(activeCloseButton).toHaveAttribute("tabindex", "0");
    expect(inactiveCloseButton).toHaveAttribute("tabindex", "-1");
    expect(activeTrigger).not.toHaveAttribute("title");
    expect(
      document.getElementById(activeTrigger.getAttribute("aria-controls") ?? ""),
    ).toHaveTextContent("Logs workspace");

    await user.keyboard("{ArrowRight}");
    expect(inactiveTrigger).toHaveFocus();
    expect(activeTrigger).toHaveAttribute("aria-selected", "true");
    await user.keyboard("{Enter}");
    expect(screen.getByRole("tabpanel")).toHaveTextContent("Backups workspace");
    await user.click(inactiveCloseButton);
    const newTabButton = screen.getByRole("button", { name: "New tab" });
    expect(newTabButton).toHaveAttribute(
      "aria-keyshortcuts",
      /Mac|iPhone|iPad/u.test(navigator.platform) ? "Meta+T" : "Control+T",
    );
    expect(newTabButton).toHaveAttribute(
      "aria-description",
      expect.stringContaining("empty workspace tab"),
    );
    await user.click(newTabButton);
    fireEvent(activeTrigger, new MouseEvent("auxclick", { bubbles: true, button: 1 }));

    expect(onActivateTab).toHaveBeenCalledWith(inactiveTab);
    expect(onCloseTab).toHaveBeenCalledWith(inactiveTab);
    expect(onNewTab).toHaveBeenCalledOnce();
    expect(onCloseTabAuxClick).toHaveBeenCalledWith(activeTab, expect.any(Object));
  });

  it("distinguishes colliding visible labels and otherwise identical blank tabs", () => {
    const firstNewTab = tab("new-one");
    const secondNewTab = tab("new-two");
    const hotArchive = tab("hot-archive", "logs", "hot/archive/");
    const coldArchive = tab("cold-archive", "logs", "cold/archive/");

    render(
      <TooltipProvider>
        <Tabs defaultValue={firstNewTab.id}>
          <WorkspaceTabStrip
            creatingNewTab={false}
            tabs={[firstNewTab, secondNewTab, hotArchive, coldArchive]}
            onCloseTab={vi.fn<WorkspaceTabStripProps["onCloseTab"]>()}
            onCloseTabAuxClick={vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>()}
            onNewTab={vi.fn<WorkspaceTabStripProps["onNewTab"]>()}
          />
        </Tabs>
      </TooltipProvider>,
    );

    expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveTextContent("New tab");
    expect(screen.getByRole("tab", { name: "Activate tab New tab (2)" })).toHaveTextContent(
      "New tab (2)",
    );
    expect(
      screen.getByRole("tab", { name: "Activate tab s3://logs/hot/archive/" }),
    ).toHaveTextContent("logs / archive");
    expect(
      screen.getByRole("tab", { name: "Activate tab s3://logs/cold/archive/" }),
    ).toHaveTextContent("logs / archive (2)");
    expect(
      screen.getByRole("button", { name: "Close tab s3://logs/cold/archive/" }),
    ).toHaveAttribute("tabindex", "-1");
  });

  it("disambiguates model labels while preserving full S3 identities and tooltips", () => {
    const firstNewTab = tab("new-one");
    const secondNewTab = tab("new-two");
    const hotArchive = tab("hot-archive", "logs", "hot/archive/");
    const coldArchive = tab("cold-archive", "logs", "cold/archive/");
    const duplicateHotArchive = tab("duplicate-hot-archive", "logs", "hot/archive/");

    expect(
      buildWorkspaceTabStripModel([
        firstNewTab,
        secondNewTab,
        hotArchive,
        coldArchive,
        duplicateHotArchive,
      ]),
    ).toEqual([
      {
        accessibleIdentity: "New tab",
        label: "New tab",
        location: "New tab",
        tab: firstNewTab,
        tooltip: "New tab",
      },
      {
        accessibleIdentity: "New tab (2)",
        label: "New tab (2)",
        location: "New tab",
        tab: secondNewTab,
        tooltip: "New tab (2)",
      },
      {
        accessibleIdentity: "s3://logs/hot/archive/",
        label: "logs / archive",
        location: "s3://logs/hot/archive/",
        tab: hotArchive,
        tooltip: "s3://logs/hot/archive/",
      },
      {
        accessibleIdentity: "s3://logs/cold/archive/",
        label: "logs / archive (2)",
        location: "s3://logs/cold/archive/",
        tab: coldArchive,
        tooltip: "s3://logs/cold/archive/",
      },
      {
        accessibleIdentity: "s3://logs/hot/archive/ (2)",
        label: "logs / archive (3)",
        location: "s3://logs/hot/archive/",
        tab: duplicateHotArchive,
        tooltip: "s3://logs/hot/archive/",
      },
    ]);
  });

  it("keeps generated suffixes unique when a natural label already contains one", () => {
    expect(
      buildWorkspaceTabStripModel([
        tab("logs-one", "logs"),
        tab("logs-two", "logs"),
        tab("logs-suffix", "logs (2)"),
      ]).map((item) => item.label),
    ).toEqual(["logs", "logs (2)", "logs (2) (2)"]);
  });

  it("announces pending creation and prevents duplicate button actions", async () => {
    const activeTab = tab("tab-one", "logs");
    const onNewTab = vi.fn<WorkspaceTabStripProps["onNewTab"]>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <Tabs value={activeTab.id}>
          <WorkspaceTabStrip
            activeTab={activeTab}
            creatingNewTab
            tabs={[activeTab]}
            onCloseTab={vi.fn<WorkspaceTabStripProps["onCloseTab"]>()}
            onCloseTabAuxClick={vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>()}
            onNewTab={onNewTab}
          />
        </Tabs>
      </TooltipProvider>,
    );

    const button = screen.getByRole("button", { name: "New tab" });
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("status", { name: "Creating new tab" })).toBeInTheDocument();
    await user.click(button);
    expect(onNewTab).not.toHaveBeenCalled();
  });

  it("announces a pending tab activation without moving selection before persistence", () => {
    const activeTab = tab("tab-one", "logs");
    const pendingTab = tab("tab-two", "backups");

    render(
      <TooltipProvider>
        <Tabs value={activeTab.id}>
          <WorkspaceTabStrip
            activeTab={activeTab}
            activatingTabId={pendingTab.id}
            creatingNewTab={false}
            tabs={[activeTab, pendingTab]}
            onCloseTab={vi.fn<WorkspaceTabStripProps["onCloseTab"]>()}
            onCloseTabAuxClick={vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>()}
            onNewTab={vi.fn<WorkspaceTabStripProps["onNewTab"]>()}
          />
        </Tabs>
      </TooltipProvider>,
    );

    const pendingTrigger = screen.getByRole("tab", { name: "Activate tab s3://backups/" });
    expect(pendingTrigger).toHaveAttribute("aria-busy", "true");
    expect(pendingTrigger).toHaveAttribute("aria-selected", "false");
    expect(
      within(pendingTrigger).getByRole("status", { name: "Activating tab s3://backups/" }),
    ).toHaveAttribute("data-slot", "spinner");
  });

  it("focuses and reveals a newly created blank active tab", async () => {
    const activeTab = tab("tab-one", "logs");
    const blankTab = tab("tab-new");
    const actions = {
      creatingNewTab: false,
      onCloseTab: vi.fn<WorkspaceTabStripProps["onCloseTab"]>(),
      onCloseTabAuxClick: vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>(),
      onNewTab: vi.fn<WorkspaceTabStripProps["onNewTab"]>(),
    };
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      const { rerender } = render(
        <TooltipProvider>
          <Tabs value={activeTab.id}>
            <WorkspaceTabStrip activeTab={activeTab} tabs={[activeTab]} {...actions} />
          </Tabs>
        </TooltipProvider>,
      );
      screen.getByRole("button", { name: "New tab" }).focus();

      rerender(
        <TooltipProvider>
          <Tabs value={blankTab.id}>
            <WorkspaceTabStrip activeTab={blankTab} tabs={[activeTab, blankTab]} {...actions} />
          </Tabs>
        </TooltipProvider>,
      );

      await waitFor(() => {
        expect(screen.getByRole("tab", { name: "Activate tab New tab" })).toHaveFocus();
      });
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    } finally {
      Object.defineProperty(Element.prototype, "scrollIntoView", {
        configurable: true,
        value: originalScrollIntoView,
      });
    }
  });

  it("reveals a newly created bucket tab without taking focus from its opener", () => {
    const activeTab = tab("tab-one", "logs");
    const bucketTab: BrowseTabState = {
      ...tab("tab-new", "archive"),
      connectionId: "connection-one" as BrowseTabState["connectionId"],
    };
    const actions = {
      creatingNewTab: false,
      onCloseTab: vi.fn<WorkspaceTabStripProps["onCloseTab"]>(),
      onCloseTabAuxClick: vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>(),
      onNewTab: vi.fn<WorkspaceTabStripProps["onNewTab"]>(),
    };
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    const scrollIntoView = vi.fn<HTMLElement["scrollIntoView"]>();
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });

    try {
      const { rerender } = render(
        <TooltipProvider>
          <button type="button">Bucket opener</button>
          <Tabs value={activeTab.id}>
            <WorkspaceTabStrip activeTab={activeTab} tabs={[activeTab]} {...actions} />
          </Tabs>
        </TooltipProvider>,
      );
      const opener = screen.getByRole("button", { name: "Bucket opener" });
      opener.focus();

      rerender(
        <TooltipProvider>
          <button type="button">Bucket opener</button>
          <Tabs value={bucketTab.id}>
            <WorkspaceTabStrip activeTab={bucketTab} tabs={[activeTab, bucketTab]} {...actions} />
          </Tabs>
        </TooltipProvider>,
      );

      expect(opener).toHaveFocus();
      expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
    } finally {
      Object.defineProperty(Element.prototype, "scrollIntoView", {
        configurable: true,
        value: originalScrollIntoView,
      });
    }
  });

  it("waits for a restored active tab trigger before restoring focus", async () => {
    const activeTab: BrowseTabState = {
      ...tab("tab-restored", "logs"),
      connectionId: "connection-one" as BrowseTabState["connectionId"],
      loaded: false,
      selectedKeys: ["report.txt"],
    };
    const actions = {
      creatingNewTab: false,
      onCloseTab: vi.fn<WorkspaceTabStripProps["onCloseTab"]>(),
      onCloseTabAuxClick: vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>(),
      onNewTab: vi.fn<WorkspaceTabStripProps["onNewTab"]>(),
    };
    const { rerender } = render(
      <TooltipProvider>
        <Tabs defaultValue={activeTab.id}>
          <WorkspaceTabStrip activeTab={activeTab} tabs={[]} {...actions} />
        </Tabs>
      </TooltipProvider>,
    );

    expect(document.body).toHaveFocus();

    rerender(
      <TooltipProvider>
        <Tabs defaultValue={activeTab.id}>
          <WorkspaceTabStrip activeTab={activeTab} tabs={[activeTab]} {...actions} />
        </Tabs>
      </TooltipProvider>,
    );

    await waitFor(() => {
      expect(screen.getByRole("tab", { name: "Activate tab s3://logs/" })).toHaveFocus();
    });
  });

  it("scrolls the adjacent successor into view after the active tab closes", () => {
    const firstTab = tab("tab-first", "first");
    const activeTab = tab("tab-active", "active");
    const successor = tab("tab-successor", "successor");
    const actions = {
      creatingNewTab: false,
      onCloseTab: vi.fn<WorkspaceTabStripProps["onCloseTab"]>(),
      onCloseTabAuxClick: vi.fn<WorkspaceTabStripProps["onCloseTabAuxClick"]>(),
      onNewTab: vi.fn<WorkspaceTabStripProps["onNewTab"]>(),
    };
    const { rerender } = render(
      <TooltipProvider>
        <Tabs value={activeTab.id}>
          <WorkspaceTabStrip
            activeTab={activeTab}
            tabs={[firstTab, activeTab, successor]}
            {...actions}
          />
        </Tabs>
      </TooltipProvider>,
    );
    const successorTrigger = screen.getByRole("tab", {
      name: "Activate tab s3://successor/",
    });
    const scrollIntoView = vi.fn<HTMLElement["scrollIntoView"]>();
    successorTrigger.scrollIntoView = scrollIntoView;

    rerender(
      <TooltipProvider>
        <Tabs value={successor.id}>
          <WorkspaceTabStrip activeTab={successor} tabs={[firstTab, successor]} {...actions} />
        </Tabs>
      </TooltipProvider>,
    );

    expect(scrollIntoView).toHaveBeenCalledWith({ block: "nearest", inline: "nearest" });
  });
});

function tab(id: string, bucket?: string, prefix = ""): BrowseTabState {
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
