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

    expect(screen.getByRole("button", { name: "Toggle inspector" })).toHaveAttribute(
      "aria-pressed",
      "false",
    );
    expect(document.querySelector(".content-grid")).toHaveClass("inspector-closed");
    expect(document.querySelector("aside.inspector")).toHaveAttribute("aria-hidden", "true");
    expect(screen.getByText("TLS validation is disabled.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Toggle inspector" }));
    await user.click(screen.getByRole("button", { name: "Toggle transfers" }));
    await user.click(
      screen.getByRole("button", { name: "Dismiss warning: TLS validation is disabled." }),
    );

    expect(actions.topBar.onToggleInspector).toHaveBeenCalledOnce();
    expect(actions.topBar.onToggleTransfers).toHaveBeenCalledOnce();
    expect(actions.onToggleTransfers).not.toHaveBeenCalled();
    expect(onDismiss).toHaveBeenCalledWith("tls");
  });
});
