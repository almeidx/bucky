/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import { render } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ComponentProps } from "react";
import { resetObjectPage, setObjectPage } from "../../state/objectPageStore.js";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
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
    resetObjectPage();
    resetRendererSnapshot();
  });

  it("hands the workspace only the actions and refs it cannot read from a store", () => {
    const connection = makeConnection();
    const tab = makeTab(connection.id);
    setRendererSnapshot(makeSnapshot(connection, tab));
    const props = appWorkspaceProps();

    render(<AppWorkspace {...props} />);

    expect(firstRunWorkspaceMock).not.toHaveBeenCalled();
    expect(workspaceMock.mock.calls[0]?.[0]).toEqual({
      actions: props.actions,
      refs: props.refs,
    });
  });

  it("renders the workspace before the renderer snapshot is ready", () => {
    render(<AppWorkspace {...appWorkspaceProps()} />);

    expect(firstRunWorkspaceMock).not.toHaveBeenCalled();
    expect(workspaceMock).toHaveBeenCalled();
  });

  it("renders the first-run workspace only after an empty snapshot is ready", () => {
    const connection = makeConnection();
    const tab = { ...makeTab(connection.id), bucket: undefined, connectionId: undefined };
    const snapshot = makeSnapshot(connection, tab);
    setRendererSnapshot({
      ...snapshot,
      config: { ...snapshot.config, connections: [] },
    });
    setObjectPage({ ...objectPage(), status: "No prefix loaded." });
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
});

function appWorkspaceProps(overrides: Partial<AppWorkspaceProps> = {}): AppWorkspaceProps {
  return {
    actions: {
      browser: {} as AppWorkspaceProps["actions"]["browser"],
      inspector: {} as AppWorkspaceProps["actions"]["inspector"],
      topBar: {} as AppWorkspaceProps["actions"]["topBar"],
      transferActivity: {} as AppWorkspaceProps["actions"]["transferActivity"],
      onDismissWarning: vi.fn<(key: string) => void>(),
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
    ...overrides,
  };
}
