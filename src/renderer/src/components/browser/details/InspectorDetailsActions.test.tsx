/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorDetailsActions, InspectorDetailsCopyActions } from "./InspectorDetailsActions.js";

afterEach(() => {
  cleanup();
});

describe("InspectorDetailsActions", () => {
  it("renders object action groups and dispatches callbacks", async () => {
    const actions = actionCallbacks();
    const user = userEvent.setup();

    render(<InspectorDetailsActions previewPending={false} {...actions} />);

    const buttons = screen.getAllByRole("button");
    for (const button of buttons) {
      expect(button).toHaveAttribute("data-slot", "button");
      expect(button).toHaveAttribute("type", "button");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    }
    expect(screen.getByRole("button", { name: "Download" })).toHaveClass("bg-primary");
    expect(screen.getByRole("button", { name: "Copy S3 URI" })).toHaveClass("border-border");
    expect(screen.getByRole("button", { name: "Delete" })).toHaveClass("bg-destructive/10");

    await user.click(screen.getByRole("button", { name: "Download" }));
    await user.click(screen.getByRole("button", { name: "Copy S3 URI" }));
    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await user.click(screen.getByRole("button", { name: "Edit tags" }));
    await user.click(screen.getByRole("button", { name: "Rewrite metadata" }));
    await user.click(screen.getByRole("button", { name: "Create presigned URL" }));
    await user.click(screen.getByRole("button", { name: "Rename or move" }));
    await user.click(screen.getByRole("button", { name: "Delete" }));

    expect(actions.onDownload).toHaveBeenCalledOnce();
    expect(actions.onCopyS3Uri).toHaveBeenCalledOnce();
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

  it("renders copy actions and dispatches identity copy callbacks", async () => {
    const onCopyBucket = vi.fn<() => void>();
    const onCopyRawKey = vi.fn<() => void>();
    const user = userEvent.setup();

    render(<InspectorDetailsCopyActions onCopyBucket={onCopyBucket} onCopyRawKey={onCopyRawKey} />);

    expect(screen.getByRole("button", { name: "Copy bucket name" })).toHaveClass("bg-primary");
    expect(screen.getByRole("button", { name: "Copy raw key" })).toHaveClass("border-border");
    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAttribute("type", "button");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    }

    await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
    await user.click(screen.getByRole("button", { name: "Copy raw key" }));

    expect(onCopyBucket).toHaveBeenCalledOnce();
    expect(onCopyRawKey).toHaveBeenCalledOnce();
  });
});

function actionCallbacks(): Omit<Parameters<typeof InspectorDetailsActions>[0], "previewPending"> {
  return {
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
