import { describe, expect, it, vi } from "vitest";
import { buildAppWorkspaceProps } from "./appWorkspaceProps.js";
import type { WorkspaceProps } from "./appRenderPropsTestHelpers.js";
import { appRefs } from "./appRenderPropsTestHelpers.js";

describe("app workspace prop builder", () => {
  it("builds Workspace props and wraps transfer drawer toggles", () => {
    const refs = appRefs();
    const warnings = { onDismiss: vi.fn<(key: string) => void>() };
    const toggleTransferDrawer = vi.fn<() => Promise<void>>(async () => undefined);
    const firstRunActions = {
      onCreateConnection: vi.fn<() => void>(),
      onImportConnections: vi.fn<() => Promise<void>>(async () => undefined),
    };

    const props = buildAppWorkspaceProps({
      actions: {
        browser: {} as WorkspaceProps["actions"]["browser"],
        inspector: {} as WorkspaceProps["actions"]["inspector"],
        topBar: {} as WorkspaceProps["actions"]["topBar"],
        transferActivity: {} as WorkspaceProps["actions"]["transferActivity"],
        toggleTransferDrawer,
      },
      firstRunActions,
      refs,
      warnings,
    });

    expect(props.refs).toBe(refs);
    expect(props.firstRunActions).toBe(firstRunActions);
    expect(props.warnings).toBe(warnings);
    expect("items" in props.warnings).toBe(false);
    expect("browser" in props).toBe(false);
    expect("inspector" in props).toBe(false);
    expect("page" in props).toBe(false);
    expect("tab" in props).toBe(false);

    props.actions.onToggleTransfers();
    expect(toggleTransferDrawer).toHaveBeenCalledOnce();
  });
});
