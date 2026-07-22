/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "#components/ui/tooltip";
import { SelectionInspectorCopyActions } from "./SelectionInspectorCopyActions.js";
import { SelectionInspectorPrimaryActions } from "./SelectionInspectorPrimaryActions.js";

afterEach(() => {
  cleanup();
});

describe("SelectionInspectorActions", () => {
  it("composes icon-only actions with shadcn buttons and tooltips", async () => {
    const onDelete = vi.fn<() => void>();
    const onDownload = vi.fn<() => void>();
    const onRename = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <SelectionInspectorPrimaryActions
          onDelete={onDelete}
          onDownload={onDownload}
          onRename={onRename}
        />
      </TooltipProvider>,
    );

    const download = screen.getByRole("button", { name: "Download" });
    const rename = screen.getByRole("button", { name: "Rename or move" });
    const deleteButton = screen.getByRole("button", { name: "Delete" });
    for (const button of [download, rename, deleteButton]) {
      expect(button).toHaveAttribute("data-slot", "button");
      expect(button).toHaveAttribute("type", "button");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    }
    expect(download).toHaveClass("bg-primary");
    expect(rename).toHaveClass("border-border");
    expect(deleteButton).toHaveClass("bg-destructive/10");

    for (const [button, label] of [
      [download, "Download"],
      [rename, "Rename or move"],
      [deleteButton, "Delete"],
    ] as const) {
      await user.hover(button);
      expect(
        await screen.findByText(label, { selector: '[data-slot="tooltip-content"]' }),
      ).toBeVisible();
      await user.unhover(button);
    }
    await user.click(download);
    await user.click(rename);
    await user.click(deleteButton);

    expect(onDownload).toHaveBeenCalledOnce();
    expect(onRename).toHaveBeenCalledOnce();
    expect(onDelete).toHaveBeenCalledOnce();
  });

  it("preserves bucket-dependent copy action states and callbacks", async () => {
    const onCopyBucket = vi.fn<() => void>();
    const onCopyKeys = vi.fn<() => void>();
    const onCopyUris = vi.fn<() => void>();
    const user = userEvent.setup();
    const { rerender } = render(
      <SelectionInspectorCopyActions
        onCopyBucket={onCopyBucket}
        onCopyKeys={onCopyKeys}
        onCopyUris={onCopyUris}
      />,
    );

    expect(screen.getByRole("button", { name: "Copy bucket name" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Copy selected keys" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Copy selected S3 URIs" })).toBeDisabled();

    rerender(
      <SelectionInspectorCopyActions
        bucket="example-backups"
        onCopyBucket={onCopyBucket}
        onCopyKeys={onCopyKeys}
        onCopyUris={onCopyUris}
      />,
    );

    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAttribute("data-slot", "button");
      expect(button).toHaveAttribute("type", "button");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
      expect(button).toBeEnabled();
    }
    expect(screen.getByRole("button", { name: "Copy bucket name" })).toHaveClass("bg-primary");
    expect(screen.getByRole("button", { name: "Copy selected keys" })).toHaveClass("border-border");
    expect(screen.getByRole("button", { name: "Copy selected S3 URIs" })).toHaveClass(
      "border-border",
    );
    await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));

    expect(onCopyBucket).toHaveBeenCalledOnce();
    expect(onCopyKeys).toHaveBeenCalledOnce();
    expect(onCopyUris).toHaveBeenCalledOnce();
  });
});
