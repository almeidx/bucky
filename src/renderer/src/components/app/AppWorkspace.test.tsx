/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import { render, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import type { HeadObjectDetails, ObjectRow } from "../../../../shared/types.js";
import { resetDialog, setDialog } from "../../state/dialogStore.js";
import { resetObjectDetails, setInspector } from "../../state/objectDetailsStore.js";
import { resetObjectListFocus, setFocusedRowId } from "../../state/objectListFocusStore.js";
import { resetObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import {
  resetRequestLifecycle,
  setLoadAllRequest,
  setObjectDetailsRequest,
  setPreviewRequest,
} from "../../state/requestLifecycleStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import {
  resetTransferActivity,
  setDismissedWarningKeys,
} from "../../state/transferActivityStore.js";
import { objectRowElementId } from "../browser/object-table/objectTableRowPresentationModel.js";
import {
  makeConnection,
  makeSnapshot,
  makeTab,
  objectPage,
} from "./appRenderPropsStateTestFixtures.js";
import { AppWorkspace } from "./AppWorkspace.js";

const workspaceMock = vi.hoisted(() =>
  vi.fn((props: unknown) => {
    void props;
    return null;
  }),
);
const firstRunWorkspaceMock = vi.hoisted(() =>
  vi.fn((props: unknown) => {
    void props;
    return null;
  }),
);

vi.mock("../workspace/Workspace.js", () => ({
  Workspace: workspaceMock,
}));
vi.mock("../workspace/FirstRunWorkspace.js", () => ({
  FirstRunWorkspace: firstRunWorkspaceMock,
}));

type AppWorkspaceProps = ComponentProps<typeof AppWorkspace>;

describe("AppWorkspace", () => {
  afterEach(() => {
    workspaceMock.mockClear();
    firstRunWorkspaceMock.mockClear();
    resetDialog();
    resetObjectDetails();
    resetObjectListFocus();
    resetObjectPage();
    resetRequestLifecycle();
    resetRendererSnapshot();
    resetTransferActivity();
  });

  it("builds workspace render state from store selectors", () => {
    const connection = { ...makeConnection(), skipTlsVerify: true };
    const selectedRow: ObjectRow = {
      id: "object:logs/app.log",
      type: "object",
      key: "logs/app.log",
      displayName: "app.log",
    };
    const details: HeadObjectDetails = {
      bucket: "logs",
      key: selectedRow.key,
      escapedKey: selectedRow.key,
      s3Uri: `s3://logs/${selectedRow.key}`,
      metadata: {},
    };
    const tab = {
      ...makeTab(connection.id),
      selectedRowIds: [selectedRow.id],
      sort: { column: "name" as const, direction: "asc" as const, complete: true },
    };
    const snapshot = makeSnapshot(connection, tab);
    setRendererSnapshot({
      ...snapshot,
      state: {
        ...snapshot.state,
        layout: {
          ...snapshot.state.layout,
          inspectorOpen: false,
          transferDrawerOpen: true,
        },
      },
    });
    setFocusedRowId(selectedRow.id);
    setInspector(details);
    setLoadAllRequest({ requestId: "load-all", loadedCount: 1, canceling: false });
    setObjectDetailsRequest({
      bucket: details.bucket,
      connectionId: connection.id,
      key: details.key,
      requestId: 2,
      status: "loading",
    });
    setPreviewRequest({ requestId: "preview-1", key: selectedRow.key, canceling: false });
    setObjectPage({
      ...objectPage(),
      rows: [selectedRow],
      status: "Ready.",
    });

    render(<AppWorkspace {...appWorkspaceProps()} />);

    expect(workspaceMock.mock.calls[0]?.[0]).toMatchObject({
      browser: {
        activeRowElementId: objectRowElementId(selectedRow.id),
        browserStatusLocation: "AWS · us-east-1",
        loadAllRequest: { requestId: "load-all", loadedCount: 1, canceling: false },
        selectedRows: [selectedRow],
        tableSort: { column: "name", direction: "asc" },
        visibleRows: [selectedRow],
      },
      inspector: {
        details,
        modalOverlayOpen: true,
        previewPending: true,
        request: {
          bucket: details.bucket,
          connectionId: connection.id,
          key: details.key,
          requestId: 2,
          status: "loading",
        },
      },
      layout: expect.objectContaining({
        inspectorOpen: false,
        transferDrawerOpen: true,
      }),
      page: expect.objectContaining({
        rows: [selectedRow],
        status: "Ready.",
      }),
      tab,
      tabs: [tab],
      warnings: {
        items: [
          {
            key: `connection:${connection.id}:tls:${connection.updatedAt}`,
            kind: "tls",
            message: "TLS verification is disabled for this connection.",
          },
        ],
        onDismiss: expect.any(Function),
      },
    });
  });

  it("passes stable empty workspace state before the renderer snapshot is ready", () => {
    render(<AppWorkspace {...appWorkspaceProps()} />);

    expect(workspaceMock.mock.calls[0]?.[0]).toMatchObject({
      browser: {
        browserStatusLocation: undefined,
        selectedRows: [],
        visibleRows: [],
      },
      inspector: {
        details: undefined,
        modalOverlayOpen: false,
        previewPending: false,
        request: undefined,
      },
      layout: { inspectorOpen: false, transferDrawerOpen: false },
      page: expect.objectContaining({
        rows: [],
        status: "No prefix loaded.",
      }),
      tab: undefined,
      tabs: [],
      warnings: { items: [], onDismiss: expect.any(Function) },
    });
  });

  it("renders the first-run workspace only after an empty snapshot is ready", () => {
    const connection = makeConnection();
    const tab = { ...makeTab(connection.id), bucket: undefined, connectionId: undefined };
    const snapshot = makeSnapshot(connection, tab);
    setRendererSnapshot({
      ...snapshot,
      config: { ...snapshot.config, connections: [] },
    });
    const props = appWorkspaceProps();

    render(<AppWorkspace {...props} />);

    expect(workspaceMock).not.toHaveBeenCalled();
    expect(firstRunWorkspaceMock).toHaveBeenCalledWith(
      expect.objectContaining({
        importAvailable: true,
        status: "No prefix loaded.",
        onCreateConnection: props.firstRunActions.onCreateConnection,
        onImportConnections: props.firstRunActions.onImportConnections,
      }),
      undefined,
    );
  });

  it("preserves a bound workspace while stale cleanup settles after connections disappear", () => {
    const connection = makeConnection();
    const snapshot = makeSnapshot(connection, makeTab(connection.id));
    setRendererSnapshot({
      ...snapshot,
      config: { ...snapshot.config, connections: [] },
    });

    render(<AppWorkspace {...appWorkspaceProps()} />);

    expect(firstRunWorkspaceMock).not.toHaveBeenCalled();
    expect(workspaceMock).toHaveBeenCalled();
  });

  it("filters dismissed status warnings from store-backed workspace warnings", () => {
    const connection = { ...makeConnection(), skipTlsVerify: true };
    const tab = makeTab(connection.id);
    setRendererSnapshot(makeSnapshot(connection, tab));
    setDismissedWarningKeys(new Set([`connection:${connection.id}:tls:${connection.updatedAt}`]));

    render(<AppWorkspace {...appWorkspaceProps()} />);

    expect(workspaceMock.mock.calls[0]?.[0]).toMatchObject({
      warnings: { items: [], onDismiss: expect.any(Function) },
    });
  });

  it("suppresses the compact inspector sheet while an app dialog is active", async () => {
    setDialog({ kind: "connection" });

    render(<AppWorkspace {...appWorkspaceProps()} />);

    await waitFor(() =>
      expect(workspaceMock.mock.calls.at(-1)?.[0]).toMatchObject({
        inspector: { modalOverlayOpen: true },
      }),
    );
  });
});

function appWorkspaceProps(overrides: Partial<AppWorkspaceProps> = {}): AppWorkspaceProps {
  return {
    actions: {
      browser: {} as AppWorkspaceProps["actions"]["browser"],
      inspector: {} as AppWorkspaceProps["actions"]["inspector"],
      topBar: {} as AppWorkspaceProps["actions"]["topBar"],
      transferActivity: {} as AppWorkspaceProps["actions"]["transferActivity"],
      onToggleTransfers: vi.fn<() => void>(),
    },
    firstRunActions: {
      onCreateConnection: vi.fn<() => void>(),
      onImportConnections: vi.fn<() => Promise<void>>(async () => undefined),
    },
    refs: {
      filterInputRef: { current: null },
      pathInputRef: { current: null },
      tableRef: { current: null },
    },
    warnings: { onDismiss: vi.fn<(key: string) => void>() },
    ...overrides,
  };
}
