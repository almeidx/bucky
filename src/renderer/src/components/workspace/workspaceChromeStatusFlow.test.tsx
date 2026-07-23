/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, screen } from "@testing-library/react";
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

  it("uses the stock resizable composition while the inspector is open", () => {
    renderWorkspace({ layout: { inspectorOpen: true, transferDrawerOpen: false } });

    expect(document.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
    expect(screen.getByRole("separator", { name: "Resize inspector" })).toHaveAttribute(
      "data-slot",
      "resizable-handle",
    );
    expect(document.querySelector("aside.inspector")).not.toHaveAttribute("aria-hidden");
  });
});
