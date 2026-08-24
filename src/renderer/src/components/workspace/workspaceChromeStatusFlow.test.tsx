/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it } from "vitest";
import { resetDialog, setDialog } from "../../state/dialogStore.js";
import { setDismissedWarningKeys } from "../../state/transferActivityStore.js";
import { makeWorkspaceActions } from "./workspaceFlowTestActions.js";
import { connection } from "./workspaceFlowTestFixtures.js";
import { renderWorkspace } from "./workspaceFlowTestRender.js";

const tlsWarningKey = `connection:${connection.id}:tls:${connection.updatedAt}`;
const tlsWarningMessage = "TLS verification is disabled for this connection.";

describe("workspace chrome status flow", () => {
  afterEach(() => {
    cleanup();
    resetDialog();
  });

  it("wires inspector layout and warning dismissal", async () => {
    const user = userEvent.setup();
    const actions = makeWorkspaceActions();
    renderWorkspace({
      actions,
      connection: { skipTlsVerify: true },
      layout: { inspectorOpen: false, transferDrawerOpen: true },
    });

    const inspectorToggle = screen.getByRole("button", { name: "Show inspector" });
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
    expect(warning).toHaveTextContent(tlsWarningMessage);

    await user.click(inspectorToggle);
    await user.click(transferToggle);
    await user.click(screen.getByRole("button", { name: `Dismiss warning: ${tlsWarningMessage}` }));

    expect(actions.topBar.onToggleInspector).toHaveBeenCalledOnce();
    expect(actions.topBar.onToggleTransfers).toHaveBeenCalledOnce();
    expect(actions.onToggleTransfers).not.toHaveBeenCalled();
    expect(actions.onDismissWarning).toHaveBeenCalledWith(tlsWarningKey);
  });

  it("hides a status warning the transfer activity store records as dismissed", () => {
    setDismissedWarningKeys(new Set([tlsWarningKey]));

    renderWorkspace({
      connection: { skipTlsVerify: true },
      layout: { inspectorOpen: false, transferDrawerOpen: true },
    });

    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("uses the stock resizable composition when both browser and inspector fit", async () => {
    renderWorkspace({
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      viewportWidth: 1580,
    });

    expect(document.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
    await waitFor(() =>
      expect(document.querySelector('[data-slot="resizable-panel-group"]')).toHaveStyle({
        flexDirection: "row",
      }),
    );
    expect(screen.getByRole("separator", { name: "Resize inspector" })).toHaveAttribute(
      "data-slot",
      "resizable-handle",
    );
    expect(document.querySelector("aside.inspector")).not.toHaveAttribute("aria-hidden");
  });

  it.each([960, 1040, 1100, 1101, 1280, 1527])(
    "stacks one persistent inspector below the browser at %ipx",
    async (viewportWidth) => {
      const user = userEvent.setup();
      const actions = makeWorkspaceActions();
      renderWorkspace({
        actions,
        layout: { inspectorOpen: true, transferDrawerOpen: false },
        viewportWidth,
      });

      expect(document.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
      expect(document.querySelector('[data-slot="resizable-panel-group"]')).toHaveStyle({
        flexDirection: "column",
      });
      expect(screen.getByRole("separator", { name: "Resize inspector" })).toBeInTheDocument();
      expect(document.querySelector("#workspace-inspector")).toContainElement(
        document.querySelector("aside.inspector"),
      );
      expect(document.querySelector("aside.inspector")).not.toHaveAttribute("aria-hidden");
      expect(screen.queryByRole("dialog", { name: "Object details" })).not.toBeInTheDocument();
      expect(document.querySelector('[data-slot="sheet-overlay"]')).not.toBeInTheDocument();

      await toggleInspectorFromToolbar(user);

      expect(actions.topBar.onToggleInspector).toHaveBeenCalledOnce();
    },
  );

  it("prioritizes navigation, path, and filtering at the 960px minimum window", async () => {
    const user = userEvent.setup();
    const actions = makeWorkspaceActions();
    renderWorkspace({
      actions,
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      viewportWidth: 960,
    });

    const toolbar = screen.getByRole("toolbar", { name: "Object browser" });
    expect(toolbar).toHaveAttribute("data-layout", "compact");
    expect(screen.getByRole("group", { name: "Browser navigation" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Path or S3 URI" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Toolbar filter loaded rows" })).toBeInTheDocument();
    expect(screen.queryByRole("group", { name: "Workspace views" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Refresh objects" })).toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Upload files or folders" }),
    ).not.toBeInTheDocument();

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    expect(trigger).toHaveAttribute("data-workspace-transfer-toggle");
    trigger.focus();
    await user.keyboard("{ArrowDown}");

    expect(screen.queryByRole("menuitem", { name: /Refresh/u })).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Refresh objects" }));
    expect(actions.topBar.onRefresh).toHaveBeenCalledOnce();
  });

  it("keeps the mobile inspector in the reserved vertical layout", () => {
    renderWorkspace({
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      viewportWidth: 720,
    });

    expect(document.querySelector('[data-slot="resizable-panel-group"]')).toHaveStyle({
      flexDirection: "column",
    });
    expect(document.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
    expect(document.querySelector("#workspace-inspector")).toBeInTheDocument();
    expect(screen.queryByRole("dialog", { name: "Object details" })).not.toBeInTheDocument();
    expect(document.querySelector('[data-slot="sheet-overlay"]')).not.toBeInTheDocument();
  });

  it("uses available workspace width after the sidebar collapses", async () => {
    renderWorkspace({
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      sidebarDefaultOpen: false,
      viewportWidth: 1272,
    });

    expect(document.querySelectorAll('[data-slot="resizable-panel"]')).toHaveLength(2);
    await waitFor(() =>
      expect(document.querySelector('[data-slot="resizable-panel-group"]')).toHaveStyle({
        flexDirection: "row",
      }),
    );
    expect(screen.getByRole("separator", { name: "Resize inspector" })).toBeInTheDocument();
  });

  it("keeps a single layout inspector while another modal overlay is open", async () => {
    setDialog({ kind: "connection" });
    renderWorkspace({
      layout: { inspectorOpen: true, transferDrawerOpen: false },
      viewportWidth: 960,
    });

    expect(screen.queryByRole("dialog", { name: "Object details" })).not.toBeInTheDocument();
    expect(document.querySelectorAll("aside.inspector")).toHaveLength(1);
    expect(document.querySelector("#workspace-inspector")).toContainElement(
      document.querySelector("aside.inspector"),
    );
    const actionsTrigger = screen.getByRole("button", { name: "More workspace actions" });
    actionsTrigger.focus();
    await userEvent.setup().keyboard("{ArrowDown}");
    expect(screen.getByRole("menuitemcheckbox", { name: "Inspector" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
  });
});

async function toggleInspectorFromToolbar(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  const directToggle = screen.queryByRole("button", { name: /^(?:Hide|Show) inspector$/u });
  if (directToggle) {
    await user.click(directToggle);
    return;
  }

  const actionsTrigger = screen.getByRole("button", { name: "More workspace actions" });
  actionsTrigger.focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("menuitemcheckbox", { name: "Inspector" }));
}
