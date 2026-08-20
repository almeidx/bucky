/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import { cleanup, render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "../app/appRenderPropsStateTestFixtures.js";
import { useDownloadActions } from "./useDownloadActions.js";

interface SnapshotInput {
  snapshot?: unknown;
}

const destinationActionsMock = vi.hoisted(() =>
  vi.fn((options: SnapshotInput) => {
    void options;
    return {
      chooseDownloadDestination: vi.fn(),
      chooseDownloadFileDestination: vi.fn(),
    };
  }),
);
const confirmationActionsMock = vi.hoisted(() =>
  vi.fn((options: SnapshotInput) => {
    void options;
    return {
      confirmDownload: vi.fn(),
    };
  }),
);
const requestActionsMock = vi.hoisted(() =>
  vi.fn((options: SnapshotInput) => {
    void options;
    return {
      requestDownload: vi.fn(),
    };
  }),
);

vi.mock("./useDownloadDestinationActions.js", () => ({
  useDownloadDestinationActions: destinationActionsMock,
}));

vi.mock("./useDownloadConfirmationActions.js", () => ({
  useDownloadConfirmationActions: confirmationActionsMock,
}));

vi.mock("./downloadRequestActions.js", () => ({
  createDownloadRequestActions: requestActionsMock,
}));

type DownloadActionsOptions = Parameters<typeof useDownloadActions>[0];

describe("useDownloadActions", () => {
  afterEach(() => {
    cleanup();
    destinationActionsMock.mockClear();
    confirmationActionsMock.mockClear();
    requestActionsMock.mockClear();
    resetRendererSnapshot();
  });

  it("passes renderer snapshot store state into download feature helpers", () => {
    const connection = makeConnection();
    const activeTab = makeTab(connection.id);
    const snapshot = makeSnapshot(connection, activeTab);
    setRendererSnapshot(snapshot);

    render(<DownloadActionsProbe options={downloadActionsOptions({ activeTab })} />);

    expect(destinationActionsMock.mock.calls[0]?.[0].snapshot).toBe(snapshot);
    expect(confirmationActionsMock.mock.calls[0]?.[0].snapshot).toBe(snapshot);
    expect(requestActionsMock.mock.calls[0]?.[0].snapshot).toBe(snapshot);
  });

  it("passes an empty snapshot while the renderer snapshot is not ready", () => {
    render(<DownloadActionsProbe options={downloadActionsOptions()} />);

    expect(destinationActionsMock.mock.calls[0]?.[0].snapshot).toBeUndefined();
    expect(confirmationActionsMock.mock.calls[0]?.[0].snapshot).toBeUndefined();
    expect(requestActionsMock.mock.calls[0]?.[0].snapshot).toBeUndefined();
  });
});

function DownloadActionsProbe({ options }: { options: DownloadActionsOptions }): null {
  useDownloadActions(options);
  return null;
}

function downloadActionsOptions(
  overrides: Partial<DownloadActionsOptions> = {},
): DownloadActionsOptions {
  const connection = makeConnection();
  const activeTab = makeTab(connection.id);
  return {
    activeTab,
    api: {} as DownloadActionsOptions["api"],
    dialog: { kind: "none" },
    selectedRows: [],
    applyDownloadPreferencesSnapshot:
      vi.fn<DownloadActionsOptions["applyDownloadPreferencesSnapshot"]>(),
    latestActiveTab: vi.fn<DownloadActionsOptions["latestActiveTab"]>(() => activeTab),
    setDialog: vi.fn<DownloadActionsOptions["setDialog"]>(),
    setObjectPage: vi.fn<DownloadActionsOptions["setObjectPage"]>(),
    ...overrides,
  };
}
