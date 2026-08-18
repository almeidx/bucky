/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setThemeMode, themeModeStore } from "../../state/themeModeStore.js";
import { WorkspaceToolbarActionsMenu } from "./WorkspaceToolbarActionsMenu.js";

afterEach(() => {
  cleanup();
  setThemeMode("system");
});

describe("WorkspaceToolbarActionsMenu", () => {
  it("composes compact actions and panel toggles without duplicate controls", async () => {
    const onOpenDiagnostics = vi.fn<() => void>();
    const onRefresh = vi.fn<() => void>();
    const onToggleInspector = vi.fn<() => void>();
    const onToggleTransfers = vi.fn<() => void>();
    const onUpload = vi.fn<() => void>();
    const onNewFolder = vi.fn<() => void>();
    const onNewTextFile = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <WorkspaceToolbarActionsMenu
        model={{
          createButton: buttonModel(false),
          inspectorButton: buttonModel(true),
          refreshButton: refreshButton(false),
          transferButton: buttonModel(false),
          uploadButton: buttonModel(false),
        }}
        onOpenDiagnostics={onOpenDiagnostics}
        onNewFolder={onNewFolder}
        onNewTextFile={onNewTextFile}
        onRefresh={onRefresh}
        onToggleInspector={onToggleInspector}
        onToggleTransfers={onToggleTransfers}
        onUpload={onUpload}
      />,
    );

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    expect(trigger).toHaveAttribute("data-workspace-transfer-toggle");
    await openActionsMenu(user, trigger);

    expect(screen.getAllByText(/Workspace (actions|panels)/u)).toHaveLength(2);
    expect(screen.getByRole("menuitemcheckbox", { name: "Inspector" })).toHaveAttribute(
      "aria-checked",
      "true",
    );
    expect(screen.getByRole("menuitemcheckbox", { name: "Transfers" })).toHaveAttribute(
      "aria-checked",
      "false",
    );
    expect(screen.getByRole("menuitem", { name: "Theme: System" })).toBeInTheDocument();

    await user.click(screen.getByRole("menuitemcheckbox", { name: "Transfers" }));
    expect(onToggleTransfers).toHaveBeenCalledOnce();
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "Refresh" }));
    expect(onRefresh).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "Upload files or folders" }));
    expect(onUpload).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "New Folder" }));
    expect(onNewFolder).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "New Text File" }));
    expect(onNewTextFile).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitem", { name: "Diagnostics" }));
    expect(onOpenDiagnostics).toHaveBeenCalledOnce();

    await openActionsMenu(user, trigger);
    await user.click(screen.getByRole("menuitemcheckbox", { name: "Inspector" }));
    expect(onToggleInspector).toHaveBeenCalledOnce();
  });

  it("preserves the upload action's disabled state", async () => {
    const user = userEvent.setup();

    render(
      <WorkspaceToolbarActionsMenu
        model={{
          createButton: buttonModel(false, true),
          inspectorButton: buttonModel(false),
          refreshButton: refreshButton(false),
          transferButton: buttonModel(false),
          uploadButton: buttonModel(false, true),
        }}
        onOpenDiagnostics={vi.fn<() => void>()}
        onNewFolder={vi.fn<() => void>()}
        onNewTextFile={vi.fn<() => void>()}
        onRefresh={vi.fn<() => void>()}
        onToggleInspector={vi.fn<() => void>()}
        onToggleTransfers={vi.fn<() => void>()}
        onUpload={vi.fn<() => void>()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    await openActionsMenu(user, trigger);

    expect(screen.getByRole("menuitem", { name: "Upload files or folders" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: "New Folder" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    expect(screen.getByRole("menuitem", { name: "New Text File" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
  });

  it("shows the current compact theme and selects a concise submenu choice", async () => {
    const user = userEvent.setup();

    render(
      <WorkspaceToolbarActionsMenu
        model={{
          createButton: buttonModel(false),
          inspectorButton: buttonModel(false),
          refreshButton: refreshButton(false),
          transferButton: buttonModel(false),
          uploadButton: buttonModel(false),
        }}
        onOpenDiagnostics={vi.fn<() => void>()}
        onNewFolder={vi.fn<() => void>()}
        onNewTextFile={vi.fn<() => void>()}
        onRefresh={vi.fn<() => void>()}
        onToggleInspector={vi.fn<() => void>()}
        onToggleTransfers={vi.fn<() => void>()}
        onUpload={vi.fn<() => void>()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    await openActionsMenu(user, trigger);
    const themeSubmenu = screen.getByRole("menuitem", { name: "Theme: System" });
    themeSubmenu.focus();
    await user.keyboard("{ArrowRight}");

    const systemItem = await screen.findByRole("menuitemradio", { name: "System" });
    expect(systemItem).toHaveAttribute("aria-checked", "true");
    expect(systemItem).toHaveAccessibleDescription("Match your operating system");
    expect(screen.getByText("Match your operating system")).toHaveClass("sr-only");
    await user.click(screen.getByRole("menuitemradio", { name: "Dark" }));

    expect(themeModeStore.state).toBe("dark");
    expect(screen.queryByRole("menu")).not.toBeInTheDocument();
    expect(trigger).toHaveFocus();
  });

  it("keeps the refresh name stable while suppressing repeated compact-toolbar refreshes", async () => {
    const onRefresh = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <WorkspaceToolbarActionsMenu
        model={{
          createButton: buttonModel(false),
          inspectorButton: buttonModel(false),
          refreshButton: refreshButton(true),
          transferButton: buttonModel(false),
          uploadButton: buttonModel(false),
        }}
        onOpenDiagnostics={vi.fn<() => void>()}
        onNewFolder={vi.fn<() => void>()}
        onNewTextFile={vi.fn<() => void>()}
        onRefresh={onRefresh}
        onToggleInspector={vi.fn<() => void>()}
        onToggleTransfers={vi.fn<() => void>()}
        onUpload={vi.fn<() => void>()}
      />,
    );

    const trigger = screen.getByRole("button", { name: "More workspace actions" });
    await openActionsMenu(user, trigger);
    const refresh = screen.getByRole("menuitem", { name: "Refresh" });
    expect(refresh).toHaveAttribute("aria-disabled", "true");
    expect(refresh.querySelector("svg")).toHaveClass("motion-safe:animate-spin");

    await user.click(refresh);
    expect(onRefresh).not.toHaveBeenCalled();
  });
});

function buttonModel(pressed: boolean, disabled = false) {
  return {
    ariaLabel: "Action",
    disabled,
    pressed,
    tooltip: "Action",
  };
}

function refreshButton(refreshing: boolean) {
  return { ariaLabel: "Refresh", disabled: refreshing, refreshing, tooltip: "Refresh" };
}

async function openActionsMenu(
  user: ReturnType<typeof userEvent.setup>,
  trigger: HTMLElement,
): Promise<void> {
  trigger.focus();
  await user.keyboard("{ArrowDown}");
}
