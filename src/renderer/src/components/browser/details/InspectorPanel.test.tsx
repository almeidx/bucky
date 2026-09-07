/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { resetObjectDetails, setInspector } from "../../../state/objectDetailsStore.js";
import {
  resetRequestLifecycle,
  setObjectDetailsRequest,
} from "../../../state/requestLifecycleStore.js";
import { InspectorPanel } from "./InspectorPanel.js";

const connectionId = "connection-inspector" as ConnectionId;
const bucket = "logs";
const selectedRow: ObjectRow = {
  id: "object:logs/app.log",
  type: "object",
  key: "logs/app.log",
  displayName: "app.log",
};
const details: HeadObjectDetails = {
  bucket,
  key: selectedRow.key,
  escapedKey: selectedRow.key,
  s3Uri: `s3://${bucket}/${selectedRow.key}`,
  metadata: {},
};

afterEach(() => {
  cleanup();
  resetObjectDetails();
  resetRequestLifecycle();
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

  it("renders the object details it reads from the object details store", () => {
    setInspector(details);

    render(
      <InspectorPanel {...inspectorPanelProps()} bucket={bucket} selectedRows={[selectedRow]} />,
    );

    expect(screen.getByRole("heading", { name: selectedRow.displayName })).toBeInTheDocument();
  });

  it("renders the detail failure it reads from the request lifecycle store", () => {
    setObjectDetailsRequest({
      bucket,
      connectionId,
      key: selectedRow.key,
      requestId: 1,
      status: "error",
      message: "Head request failed.",
    });

    render(
      <InspectorPanel
        {...inspectorPanelProps()}
        bucket={bucket}
        connectionId={connectionId}
        selectedRows={[selectedRow]}
      />,
    );

    expect(screen.getByText("Head request failed.")).toBeInTheDocument();
  });
});

function inspectorPanelProps(): ComponentProps<typeof InspectorPanel> {
  return {
    inspectorOpen: true,
    onCalculateSize: vi.fn<() => void>(),
    selectedRows: [],
    onCopyBucket: vi.fn<() => void>(),
    onCopyKeys: vi.fn<() => void>(),
    onCopyRawKey: vi.fn<() => void>(),
    onCopyPublicUrl: vi.fn<() => void>(),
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
