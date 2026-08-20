/* @vitest-environment happy-dom */
// End-to-end counterpart to `workspaceRenderIsolation.test.tsx`: that file pins
// what re-renders inside the workspace when the workspace is the only thing
// rendering, this one pins it with the whole app mounted, where a subscription
// anywhere in `useAppController` re-renders the root and cascades through every
// counter below. Each update covered here re-rendered all ten before the
// controller stopped subscribing to state it never renders.
import { act, waitFor } from "@testing-library/react";
import { screen } from "@testing-library/dom";
import type { ComponentProps } from "react";
import { describe, expect, it, vi } from "vitest";
import type {
  ConnectionId,
  OperationId,
  TransferId,
  TransferItem,
} from "../../../../shared/types.js";
import { openCommandPalette } from "../../state/commandPaletteStore.js";
import { setDialog } from "../../state/dialogStore.js";
import { setLoadAllRequest, setPageListRequest } from "../../state/requestLifecycleStore.js";
import { setTransfers } from "../../state/transferActivityStore.js";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";

interface RenderCounts {
  app: number;
  browserPanel: number;
  contentGrid: number;
  inspectorPanel: number;
  sidebar: number;
  statusBar: number;
  statusWarnings: number;
  topBar: number;
  transferDrawer: number;
  workspace: number;
}

const counts = vi.hoisted(() => ({
  app: 0,
  browserPanel: 0,
  contentGrid: 0,
  inspectorPanel: 0,
  sidebar: 0,
  statusBar: 0,
  statusWarnings: 0,
  topBar: 0,
  transferDrawer: 0,
  workspace: 0,
}));

vi.mock("../workspace/Workspace.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../workspace/Workspace.js")>();
  return {
    Workspace: (props: ComponentProps<typeof actual.Workspace>) => {
      counts.workspace += 1;
      return actual.Workspace(props);
    },
  };
});
vi.mock("../workspace/WorkspaceTopBarSection.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../workspace/WorkspaceTopBarSection.js")>();
  return {
    WorkspaceTopBarSection: (props: ComponentProps<typeof actual.WorkspaceTopBarSection>) => {
      counts.topBar += 1;
      return actual.WorkspaceTopBarSection(props);
    },
  };
});
vi.mock("../workspace/WorkspaceContentGrid.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../workspace/WorkspaceContentGrid.js")>();
  return {
    WorkspaceContentGrid: (props: ComponentProps<typeof actual.WorkspaceContentGrid>) => {
      counts.contentGrid += 1;
      return actual.WorkspaceContentGrid(props);
    },
  };
});
vi.mock("../workspace/WorkspaceTransferDrawer.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../workspace/WorkspaceTransferDrawer.js")>();
  return {
    WorkspaceTransferDrawer: (props: ComponentProps<typeof actual.WorkspaceTransferDrawer>) => {
      counts.transferDrawer += 1;
      return actual.WorkspaceTransferDrawer(props);
    },
  };
});
vi.mock("../chrome/StatusWarningStack.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../chrome/StatusWarningStack.js")>();
  return {
    ...actual,
    StatusWarningStack: (props: ComponentProps<typeof actual.StatusWarningStack>) => {
      counts.statusWarnings += 1;
      return actual.StatusWarningStack(props);
    },
  };
});
vi.mock("../chrome/Sidebar.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../chrome/Sidebar.js")>();
  return {
    ...actual,
    Sidebar: (props: ComponentProps<typeof actual.Sidebar>) => {
      counts.sidebar += 1;
      return actual.Sidebar(props);
    },
  };
});
vi.mock("../browser/shell/BrowserPanel.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../browser/shell/BrowserPanel.js")>();
  return {
    BrowserPanel: (props: ComponentProps<typeof actual.BrowserPanel>) => {
      counts.browserPanel += 1;
      return actual.BrowserPanel(props);
    },
  };
});
vi.mock("../browser/shell/BrowserStatusBar.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../browser/shell/BrowserStatusBar.js")>();
  return {
    BrowserStatusBar: (props: ComponentProps<typeof actual.BrowserStatusBar>) => {
      counts.statusBar += 1;
      return actual.BrowserStatusBar(props);
    },
  };
});
vi.mock("../browser/details/InspectorPanel.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../browser/details/InspectorPanel.js")>();
  return {
    InspectorPanel: (props: ComponentProps<typeof actual.InspectorPanel>) => {
      counts.inspectorPanel += 1;
      return actual.InspectorPanel(props);
    },
  };
});
vi.mock("../../App.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../App.js")>();
  return {
    default: () => {
      counts.app += 1;
      return actual.default();
    },
  };
});

const noRenders: RenderCounts = {
  app: 0,
  browserPanel: 0,
  contentGrid: 0,
  inspectorPanel: 0,
  sidebar: 0,
  statusBar: 0,
  statusWarnings: 0,
  topBar: 0,
  transferDrawer: 0,
  workspace: 0,
};

const transfer: TransferItem = {
  id: "transfer_app" as TransferId,
  operationId: "op_app" as OperationId,
  kind: "download",
  status: "running",
  connectionId: "connection-app" as ConnectionId,
  bucket: "app-bucket",
  key: "logs/app.log",
  bytesDone: 1,
  bytesTotal: 10,
  attempts: 1,
  message: "Downloading",
};

installAppTestHooks();

describe("app render isolation", () => {
  it("re-renders only the browser status bar for a load-all progress tick", async () => {
    expect(
      await measure(() =>
        setLoadAllRequest({ requestId: "load-all", loadedCount: 1, canceling: false }),
      ),
    ).toEqual({ ...noRenders, statusBar: 1 });
  });

  it("re-renders only the toolbar and status bar for a page list request", async () => {
    expect(
      await measure(() =>
        setPageListRequest({ requestId: "list-1", kind: "refresh", canceling: false }),
      ),
    ).toEqual({ ...noRenders, statusBar: 1, topBar: 1 });
  });

  it("re-renders only the transfer drawer for a transfer progress tick", async () => {
    expect(await measure(() => setTransfers([transfer]))).toEqual({
      ...noRenders,
      transferDrawer: 1,
    });
  });

  // The dialog and the palette render themselves from their own subscriptions,
  // so nothing outside them has to re-render to put them on screen.
  it("re-renders nothing outside the overlay when a dialog opens", async () => {
    expect(await measure(() => setDialog({ kind: "connection" }))).toEqual(noRenders);
  });

  it("re-renders nothing outside the overlay when the command palette opens", async () => {
    expect(await measure(() => openCommandPalette())).toEqual(noRenders);
  });
});

async function measure(run: () => void): Promise<RenderCounts> {
  await renderWithMockApi();
  await waitFor(() => expect(screen.getByRole("toolbar", { name: "Object browser" })).toBeTruthy());
  for (const key of Object.keys(counts) as (keyof RenderCounts)[]) {
    counts[key] = 0;
  }

  await act(async () => {
    run();
    await Promise.resolve();
  });

  return { ...counts };
}
