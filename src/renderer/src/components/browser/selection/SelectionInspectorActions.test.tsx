/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { TooltipProvider } from "#components/ui/tooltip";
import { buildSelectionActionAvailability } from "../../../commands/selectionActionAvailability.js";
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
    const rename = screen.getByRole("button", { name: "Move selection" });
    const deleteButton = screen.getByRole("button", { name: "Delete" });
    for (const button of [download, rename, deleteButton]) {
      expect(button).toHaveAttribute("data-slot", "tooltip-trigger");
      expect(button).toHaveAttribute("data-base-ui-tooltip-trigger");
      expect(button).toHaveAttribute("type", "button");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
    }

    for (const [button, label] of [
      [download, "Download"],
      [rename, "Move selection"],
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
    const rows = [
      { id: "object:one.txt", type: "object" as const, key: "one.txt", displayName: "one.txt" },
      { id: "object:two.txt", type: "object" as const, key: "two.txt", displayName: "two.txt" },
    ];
    const onCalculateSize = vi.fn<() => void>();
    const onCopyBucket = vi.fn<() => void>();
    const onCopyKeys = vi.fn<() => void>();
    const onCopyUris = vi.fn<() => void>();
    const user = userEvent.setup();
    const { rerender } = render(
      <SelectionInspectorCopyActions
        availability={buildSelectionActionAvailability({ rows })}
        onCalculateSize={onCalculateSize}
        onCopyBucket={onCopyBucket}
        onCopyKeys={onCopyKeys}
        onCopyUris={onCopyUris}
      />,
    );

    const unavailableBucket = screen.getByRole("button", { name: "Copy bucket name" });
    expect(unavailableBucket).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("button", { name: "Copy selected keys" })).toBeEnabled();
    expect(screen.getByRole("button", { name: "Copy selected S3 URIs" })).toHaveAttribute(
      "aria-disabled",
      "true",
    );
    await user.tab();
    expect(unavailableBucket).toHaveFocus();
    expect(
      await screen.findByText("Bucket required.", { selector: '[data-slot="tooltip-content"]' }),
    ).toBeVisible();

    rerender(
      <SelectionInspectorCopyActions
        availability={buildSelectionActionAvailability({ bucket: "example-backups", rows })}
        bucket="example-backups"
        onCalculateSize={onCalculateSize}
        onCopyBucket={onCopyBucket}
        onCopyKeys={onCopyKeys}
        onCopyUris={onCopyUris}
      />,
    );

    for (const button of screen.getAllByRole("button")) {
      expect(button).toHaveAttribute("data-slot", "tooltip-trigger");
      expect(button).toHaveAttribute("type", "button");
      expect(button.querySelector("svg")).toHaveAttribute("data-icon", "inline-start");
      expect(button).toBeEnabled();
    }
    await user.click(screen.getByRole("button", { name: "Copy bucket name" }));
    await user.click(screen.getByRole("button", { name: "Copy selected keys" }));
    await user.click(screen.getByRole("button", { name: "Copy selected S3 URIs" }));

    expect(onCopyBucket).toHaveBeenCalledOnce();
    expect(onCopyKeys).toHaveBeenCalledOnce();
    expect(onCopyUris).toHaveBeenCalledOnce();
  });

  it("announces and disables folder-size work already in progress", () => {
    const source = {
      tabId: "tab-1" as import("../../../../../shared/types.js").TabId,
      connectionId: "connection-1" as import("../../../../../shared/types.js").ConnectionId,
      bucket: "example-backups",
      prefix: "",
    };
    const rows = [
      {
        id: "prefix:archives/",
        type: "prefix" as const,
        key: "archives/",
        displayName: "archives",
      },
    ];
    const availability = buildSelectionActionAvailability({
      bucket: source.bucket,
      prefixRequests: [{ batchId: 1, key: rows[0]!.key, requestId: 2, rowId: rows[0]!.id, source }],
      rows,
      source,
    });

    render(
      <TooltipProvider>
        <SelectionInspectorCopyActions
          availability={availability}
          bucket={source.bucket}
          onCalculateSize={vi.fn<() => void>()}
          onCopyBucket={vi.fn<() => void>()}
          onCopyKeys={vi.fn<() => void>()}
          onCopyUris={vi.fn<() => void>()}
        />
      </TooltipProvider>,
    );

    const calculate = screen.getByRole("button", { name: "Calculate Folder Size" });
    expect(calculate).toHaveAttribute("aria-disabled", "true");
    expect(calculate).toHaveAttribute("aria-busy", "true");
    expect(calculate).toHaveAccessibleDescription("Already calculating.");
    expect(calculate).toHaveClass("aria-disabled:opacity-50");
  });
});
