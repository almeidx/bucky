/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { makeWorkspaceActions, renderWorkspace } from "./workspaceFlowTestHelpers.js";

describe("workspace chrome status flow", () => {
  afterEach(() => {
    cleanup();
  });

  it("wires inspector layout and warning dismissal", async () => {
    const user = userEvent.setup();
    const actions = makeWorkspaceActions();
    const onDismiss = vi.fn<(key: string) => void>();
    renderWorkspace({
      actions,
      layout: { inspectorOpen: false, transferDrawerOpen: true },
      warnings: {
        items: [{ key: "tls", message: "TLS validation is disabled." }],
        onDismiss,
      },
    });

    const inspectorToggle = screen.getByRole("button", { name: "Toggle inspector" });
    const transferToggle = screen.getByRole("button", { name: "Toggle transfers" });
    const viewControls = screen.getByRole("group", { name: "Workspace views" });
    expect(inspectorToggle).toHaveAttribute("aria-pressed", "false");
    expect(transferToggle).toHaveAttribute("aria-pressed", "true");
    expect(viewControls).toContainElement(inspectorToggle);
    expect(viewControls).toContainElement(transferToggle);
    expect(document.querySelector('[data-slot="resizable-panel-group"]')).toBeInTheDocument();
    expect(screen.queryByRole("separator", { name: "Resize inspector" })).not.toBeInTheDocument();
    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();
    const warning = screen.getByRole("alert");
    expect(warning).toHaveAttribute("data-slot", "alert");
    expect(warning).toHaveTextContent("TLS validation is disabled.");

    await user.click(inspectorToggle);
    await user.click(transferToggle);
    await user.click(
      screen.getByRole("button", { name: "Dismiss warning: TLS validation is disabled." }),
    );

    expect(actions.topBar.onToggleInspector).toHaveBeenCalledOnce();
    expect(actions.topBar.onToggleTransfers).toHaveBeenCalledOnce();
    expect(actions.onToggleTransfers).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledWith("tls");
  });

  it("uses the stock resizable composition at the wide-layout boundary", () => {
    renderWorkspace({
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      viewportWidth: 1280,
    });

    expect(document.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
    expect(screen.getByRole("separator", { name: "Resize inspector" })).toHaveAttribute(
      "data-slot",
      "resizable-handle",
    );
    expect(document.querySelector("aside.inspector")).not.toHaveAttribute("aria-hidden");
  });

  it.each([720, 960, 1040, 1100, 1101])(
    "uses one truthful inspector state in a constrained sheet at %ipx",
    async (viewportWidth) => {
      const user = userEvent.setup();
      const actions = makeWorkspaceActions();
      renderWorkspace({
        actions,
        layout: { inspectorOpen: true, transferDrawerOpen: false },
        viewportWidth,
      });

      const inspectorSheet = screen.getByRole("dialog", { name: "Object details" });
      expect(inspectorSheet).toHaveAttribute("data-slot", "sheet-content");
      expect(inspectorSheet).toHaveAttribute("id", "workspace-inspector-sheet");
      const sheetHeader = inspectorSheet.querySelector('[data-slot="sheet-header"]');
      expect(sheetHeader).toContainElement(
        within(inspectorSheet).getByRole("heading", { name: "Object details" }),
      );
      expect(document.querySelector("#workspace-inspector")).not.toBeInTheDocument();
      expect(screen.queryByRole("separator", { name: "Resize inspector" })).not.toBeInTheDocument();
      const inspectorBody = within(inspectorSheet).getByRole("complementary");
      expect(sheetHeader?.nextElementSibling).toHaveAttribute("data-slot", "separator");
      expect(sheetHeader?.nextElementSibling?.nextElementSibling).toBe(inspectorBody);
      expect(inspectorBody).not.toHaveAttribute("aria-hidden");
      expect(document.querySelector('[aria-label="Toggle inspector"]')).toHaveAttribute(
        "aria-pressed",
        "true",
      );

      await user.click(within(inspectorSheet).getByRole("button", { name: "Close" }));

      expect(actions.topBar.onToggleInspector).toHaveBeenCalledOnce();
    },
  );

  it("does not stack the compact inspector sheet over another modal overlay", () => {
    renderWorkspace({
      inspector: { modalOverlayOpen: true },
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      viewportWidth: 960,
    });

    expect(screen.queryByRole("dialog", { name: "Object details" })).not.toBeInTheDocument();
    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Toggle inspector" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
  });
});
