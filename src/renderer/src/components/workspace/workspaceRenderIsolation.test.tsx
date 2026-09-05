/* @vitest-environment happy-dom */
// Count committed renders: React may invoke a component and discard its result
// when bailing out of a state update, without rendering its children.
// Pins the re-render isolation the workspace gets from subscribing to stores in
// the components that render them. Before that change every one of these
// updates went through a single props object at the top of the workspace, so
// each of them re-rendered every counter below.
import { act, cleanup, screen } from "@testing-library/react";
import { useLayoutEffect, type ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { setDialog } from "../../state/dialogStore.js";
import { setInspector } from "../../state/objectDetailsStore.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { setLoadAllRequest, setPageListRequest } from "../../state/requestLifecycleStore.js";
import { dismissWarning, setTransfers } from "../../state/transferActivityStore.js";
import { connection, details, row, secondRow, transfer } from "./workspaceFlowTestFixtures.js";
import { renderWorkspace } from "./workspaceFlowTestRender.js";

interface RenderCounts {
  browserPanel: number;
  contentGrid: number;
  inspectorPanel: number;
  statusBar: number;
  statusWarnings: number;
  topBar: number;
  transferDrawer: number;
  workspace: number;
}

const counts = vi.hoisted(() => ({
  browserPanel: 0,
  contentGrid: 0,
  inspectorPanel: 0,
  statusBar: 0,
  statusWarnings: 0,
  topBar: 0,
  transferDrawer: 0,
  workspace: 0,
}));

vi.mock("./Workspace.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./Workspace.js")>();
  return {
    Workspace: (props: ComponentProps<typeof actual.Workspace>) => {
      useLayoutEffect(() => {
        counts.workspace += 1;
      });
      return actual.Workspace(props);
    },
  };
});
vi.mock("./WorkspaceTopBarSection.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./WorkspaceTopBarSection.js")>();
  return {
    WorkspaceTopBarSection: (props: ComponentProps<typeof actual.WorkspaceTopBarSection>) => {
      useLayoutEffect(() => {
        counts.topBar += 1;
      });
      return actual.WorkspaceTopBarSection(props);
    },
  };
});
vi.mock("./WorkspaceContentGrid.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./WorkspaceContentGrid.js")>();
  return {
    WorkspaceContentGrid: (props: ComponentProps<typeof actual.WorkspaceContentGrid>) => {
      useLayoutEffect(() => {
        counts.contentGrid += 1;
      });
      return actual.WorkspaceContentGrid(props);
    },
  };
});
vi.mock("./WorkspaceTransferDrawer.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./WorkspaceTransferDrawer.js")>();
  return {
    WorkspaceTransferDrawer: (props: ComponentProps<typeof actual.WorkspaceTransferDrawer>) => {
      useLayoutEffect(() => {
        counts.transferDrawer += 1;
      });
      return actual.WorkspaceTransferDrawer(props);
    },
  };
});
vi.mock("../chrome/StatusWarningStack.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../chrome/StatusWarningStack.js")>();
  return {
    ...actual,
    StatusWarningStack: (props: ComponentProps<typeof actual.StatusWarningStack>) => {
      useLayoutEffect(() => {
        counts.statusWarnings += 1;
      });
      return actual.StatusWarningStack(props);
    },
  };
});
vi.mock("../browser/shell/BrowserPanel.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../browser/shell/BrowserPanel.js")>();
  return {
    BrowserPanel: (props: ComponentProps<typeof actual.BrowserPanel>) => {
      useLayoutEffect(() => {
        counts.browserPanel += 1;
      });
      return actual.BrowserPanel(props);
    },
  };
});
vi.mock("../browser/shell/BrowserStatusBar.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../browser/shell/BrowserStatusBar.js")>();
  return {
    BrowserStatusBar: (props: ComponentProps<typeof actual.BrowserStatusBar>) => {
      useLayoutEffect(() => {
        counts.statusBar += 1;
      });
      return actual.BrowserStatusBar(props);
    },
  };
});
vi.mock("../browser/details/InspectorPanel.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../browser/details/InspectorPanel.js")>();
  return {
    InspectorPanel: (props: ComponentProps<typeof actual.InspectorPanel>) => {
      useLayoutEffect(() => {
        counts.inspectorPanel += 1;
      });
      return actual.InspectorPanel(props);
    },
  };
});

function resetCounts(): void {
  for (const key of Object.keys(counts) as (keyof RenderCounts)[]) {
    counts[key] = 0;
  }
}

describe("workspace render isolation", () => {
  afterEach(() => {
    cleanup();
  });

  it("re-renders only the transfer drawer for a transfer progress tick", async () => {
    expect(
      await measure(() => setTransfers([{ ...transfer, bytesDone: transfer.bytesDone + 1 }])),
    ).toEqual({ ...noRenders, transferDrawer: 1 });
  });

  it("re-renders only the inspector for an object head response", async () => {
    expect(
      await measure(() =>
        setInspector({
          bucket: details.bucket,
          key: secondRow.key,
          escapedKey: secondRow.key,
          s3Uri: `s3://${details.bucket}/${secondRow.key}`,
          metadata: {},
        }),
      ),
    ).toEqual({ ...noRenders, inspectorPanel: 1 });
  });

  it("re-renders only the browser status bar for a load-all progress tick", async () => {
    expect(
      await measure(() =>
        setLoadAllRequest({ requestId: "load-all", loadedCount: 3, canceling: false }),
      ),
    ).toEqual({ ...noRenders, statusBar: 1 });
  });

  it("re-renders the toolbar and the status bar for a page list request", async () => {
    expect(
      await measure(() =>
        setPageListRequest({ requestId: "list-1", kind: "refresh", canceling: false }),
      ),
    ).toEqual({ ...noRenders, statusBar: 1, topBar: 1 });
  });

  it("re-renders only the warning stack when a status warning is dismissed", async () => {
    expect(
      await measure(() =>
        dismissWarning(`connection:${connection.id}:tls:${connection.updatedAt}`),
      ),
    ).toEqual({ ...noRenders, statusWarnings: 1 });
  });

  it("re-renders only the drawer and its toolbar toggle when the drawer is toggled", async () => {
    expect(await measure(() => toggleLayoutFlag("transferDrawerOpen"))).toEqual({
      ...noRenders,
      topBar: 1,
      transferDrawer: 1,
    });
  });

  it("re-renders the browse surface but not the drawer or warnings for a new page", async () => {
    expect(
      await measure(() =>
        setObjectPage((current) => ({ ...current, rows: [row, secondRow], status: "Ready." })),
      ),
    ).toEqual({
      ...noRenders,
      browserPanel: 1,
      contentGrid: 1,
      inspectorPanel: 1,
      statusBar: 1,
      topBar: 1,
    });
  });

  it("re-renders nothing in the workspace when an app dialog opens", async () => {
    expect(await measure(() => setDialog({ kind: "connection" }))).toEqual(noRenders);
  });

  it("re-renders nothing in the workspace when diagnostics opens", async () => {
    expect(await measure(() => toggleLayoutFlag("diagnosticsOpen"))).toEqual(noRenders);
  });
});

const noRenders: RenderCounts = {
  browserPanel: 0,
  contentGrid: 0,
  inspectorPanel: 0,
  statusBar: 0,
  statusWarnings: 0,
  topBar: 0,
  transferDrawer: 0,
  workspace: 0,
};

async function measure(run: () => void): Promise<RenderCounts> {
  renderWorkspace({ connection: { skipTlsVerify: true } });
  expect(screen.getByRole("toolbar", { name: "Object browser" })).toBeTruthy();
  resetCounts();

  await act(async () => {
    run();
    await Promise.resolve();
  });

  return { ...counts };
}

function toggleLayoutFlag(flag: "diagnosticsOpen" | "transferDrawerOpen"): void {
  setRendererSnapshot((current) =>
    current
      ? {
          ...current,
          state: {
            ...current.state,
            layout: { ...current.state.layout, [flag]: !current.state.layout[flag] },
          },
        }
      : current,
  );
}
