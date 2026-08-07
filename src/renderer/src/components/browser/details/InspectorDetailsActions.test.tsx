/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorDetailsActions } from "./InspectorDetailsActions.js";

afterEach(() => {
  cleanup();
});

describe("InspectorDetailsActions", () => {
  it("renders object action groups and dispatches callbacks", async () => {
    const actions = actionCallbacks();
    const user = userEvent.setup();

    render(<InspectorDetailsActions previewPending={false} {...actions} />);

    const primaryActions = screen.getByRole("group", { name: "Primary object actions" });
    expect(primaryActions).toHaveAttribute("data-slot", "button-group");
    expect(primaryActions).toContainElement(screen.getByRole("button", { name: "Download" }));
    expect(primaryActions).toContainElement(screen.getByRole("button", { name: "Preview object" }));

    for (const button of screen.getAllByRole("button")) {
      expect(["button", "dropdown-menu-trigger"]).toContain(button.getAttribute("data-slot"));
      expect(button).toHaveAttribute("type", "button");
      expect(button).toHaveClass("h-6");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    }
    expect(screen.getByRole("button", { name: "Download" })).toHaveClass("bg-primary");
    expect(screen.getByRole("button", { name: "Preview object" })).toHaveClass("border-border");
    expect(screen.getByRole("button", { name: "More object actions" })).toHaveClass(
      "border-border",
    );

    await user.click(screen.getByRole("button", { name: "Download" }));
    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await chooseMenuAction(user, "Edit tags");
    await chooseMenuAction(user, "Rewrite metadata");
    await chooseMenuAction(user, "Create presigned URL");
    await chooseMenuAction(user, "Rename or move");
    await chooseMenuAction(user, "Copy S3 URI");
    await chooseMenuAction(user, "Copy bucket name");
    await chooseMenuAction(user, "Copy raw key");
    await chooseMenuAction(user, "Delete object");

    expect(actions.onDownload).toHaveBeenCalledOnce();
    expect(actions.onCopyS3Uri).toHaveBeenCalledOnce();
    expect(actions.onCopyBucket).toHaveBeenCalledOnce();
    expect(actions.onCopyRawKey).toHaveBeenCalledOnce();
    expect(actions.onPreview).toHaveBeenCalledOnce();
    expect(actions.onTags).toHaveBeenCalledOnce();
    expect(actions.onMetadata).toHaveBeenCalledOnce();
    expect(actions.onPresign).toHaveBeenCalledOnce();
    expect(actions.onRename).toHaveBeenCalledOnce();
    expect(actions.onDelete).toHaveBeenCalledOnce();
  });

  it("disables preview while a preview request is pending", async () => {
    const actions = actionCallbacks();
    const user = userEvent.setup();

    render(<InspectorDetailsActions previewPending={true} {...actions} />);

    expect(screen.getByRole("button", { name: "Preview object" })).toBeDisabled();
    const spinner = screen.getByRole("status", { name: "Loading" });
    expect(spinner).toHaveAttribute("data-icon", "inline-start");
    expect(spinner).toHaveAttribute("data-slot", "spinner");
    expect(screen.getByText("Previewing")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Preview object" }));
    expect(actions.onPreview).not.toHaveBeenCalled();
  });
});

function actionCallbacks(): Omit<Parameters<typeof InspectorDetailsActions>[0], "previewPending"> {
  return {
    onCopyBucket: vi.fn<() => void>(),
    onCopyRawKey: vi.fn<() => void>(),
    onCopyS3Uri: vi.fn<() => void>(),
    onDelete: vi.fn<() => void>(),
    onDownload: vi.fn<() => void>(),
    onMetadata: vi.fn<() => void>(),
    onPresign: vi.fn<() => void>(),
    onPreview: vi.fn<() => void>(),
    onRename: vi.fn<() => void>(),
    onTags: vi.fn<() => void>(),
  };
}

async function chooseMenuAction(
  user: ReturnType<typeof userEvent.setup>,
  name: string,
): Promise<void> {
  screen.getByRole("button", { name: "More object actions" }).focus();
  await user.keyboard("{ArrowDown}");
  await user.click(screen.getByRole("menuitem", { name }));
}
