/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { FirstRunWorkspace } from "./FirstRunWorkspace.js";

afterEach(() => {
  cleanup();
});

describe("FirstRunWorkspace", () => {
  it("focuses the primary action and dispatches both existing connection flows", async () => {
    const onCreateConnection = vi.fn<() => void>();
    const onImportConnections = vi.fn<() => Promise<void>>(async () => undefined);
    const user = userEvent.setup();

    render(
      <FirstRunWorkspace
        importAvailable
        status="No prefix loaded."
        onCreateConnection={onCreateConnection}
        onImportConnections={onImportConnections}
      />,
    );

    const region = screen.getByRole("region", { name: "Connect your first storage account" });
    const create = screen.getByRole("button", { name: "Create connection" });
    const importConnections = screen.getByRole("button", { name: "Import connections" });
    expect(region).toHaveAccessibleDescription(
      "Create an S3-compatible connection or import settings from AWS CLI or rclone. Your buckets and objects will appear here.",
    );
    expect(create).toHaveFocus();

    await user.click(create);
    await user.click(importConnections);

    expect(onCreateConnection).toHaveBeenCalledOnce();
    expect(onImportConnections).toHaveBeenCalledOnce();
  });

  it("keeps import guidance visible when profile discovery is unavailable", () => {
    render(
      <FirstRunWorkspace
        importAvailable={false}
        status="No prefix loaded."
        onCreateConnection={vi.fn<() => void>()}
        onImportConnections={vi.fn<() => void>()}
      />,
    );

    expect(screen.getByRole("button", { name: "Import connections" })).toBeDisabled();
    expect(screen.getByRole("note")).toHaveTextContent(
      "Import becomes available when readable AWS CLI or rclone profiles are detected.",
    );
  });

  it("preserves actionable cleanup feedback without showing default browser status", () => {
    const { rerender } = render(
      <FirstRunWorkspace
        importAvailable
        status="No prefix loaded."
        onCreateConnection={vi.fn<() => void>()}
        onImportConnections={vi.fn<() => void>()}
      />,
    );
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();

    rerender(
      <FirstRunWorkspace
        importAvailable
        status="Connection removal cleanup failed: State store unavailable."
        onCreateConnection={vi.fn<() => void>()}
        onImportConnections={vi.fn<() => void>()}
      />,
    );

    expect(screen.getByRole("alert")).toHaveTextContent(
      "Connection removal cleanup failed: State store unavailable.",
    );
  });
});
