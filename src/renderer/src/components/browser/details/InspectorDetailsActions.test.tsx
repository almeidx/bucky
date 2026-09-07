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
  it("copies the public URL from the inspector button", async () => {
    const actions = actionCallbacks();
    render(<InspectorDetailsActions previewPending={false} {...actions} />);
    await userEvent.click(screen.getByRole("button", { name: "Copy public URL" }));
    expect(actions.onCopyPublicUrl).toHaveBeenCalledOnce();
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
    onCopyPublicUrl: vi.fn<() => void>(),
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
