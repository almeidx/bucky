/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InspectorPanel } from "./InspectorPanel.js";

afterEach(() => {
  cleanup();
});

describe("InspectorPanel", () => {
  it("keeps the inspector landmark and composes its empty state inside a scroll area", () => {
    render(<InspectorPanel {...inspectorPanelProps()} />);

    const inspector = screen.getByRole("complementary");
    expect(inspector).toHaveClass("inspector");
    expect(inspector.querySelector('[data-slot="scroll-area"]')).toBeInTheDocument();

    const emptyState = within(inspector)
      .getByText("Select an object")
      .closest('[data-slot="empty"]');
    expect(emptyState).toBeInTheDocument();
    expect(
      within(inspector).queryByText("Object details will appear here."),
    ).not.toBeInTheDocument();
  });
});

function inspectorPanelProps(): ComponentProps<typeof InspectorPanel> {
  return {
    inspectorOpen: true,
    previewPending: false,
    selectedRows: [],
    onCopyBucket: vi.fn<() => void>(),
    onCopyKeys: vi.fn<() => void>(),
    onCopyRawKey: vi.fn<() => void>(),
    onCopyS3Uri: vi.fn<() => void>(),
    onCopyUris: vi.fn<() => void>(),
    onDelete: vi.fn<() => void>(),
    onDownload: vi.fn<() => void>(),
    onMetadata: vi.fn<() => void>(),
    onPresign: vi.fn<() => void>(),
    onPreview: vi.fn<() => void>(),
    onRename: vi.fn<() => void>(),
    onRetryDetails: vi.fn<(key: string) => void>(),
    onTags: vi.fn<() => void>(),
  };
}
