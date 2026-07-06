/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TabId } from "../../shared/types.js";
import type { IpcContext } from "./ipc.js";
import { getIpcHandler, resetIpcTestHarnessMocks } from "./ipcTestHarness.js";

describe("IPC state store input registration", () => {
  const originalPath = process.env.PATH;

  beforeEach(() => {
    process.env.PATH = "";
    resetIpcTestHarnessMocks();
  });

  afterEach(() => {
    process.env.PATH = originalPath;
  });

  const call = async (channel: string, ...args: unknown[]) => getIpcHandler(channel)({}, ...args);

  it("normalizes state IPC inputs before state store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const state = {
      schemaVersion: 1,
      activeTabId: "tab-1" as TabId,
      tabs: [],
      layout: {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: false,
      },
      recentReports: [],
    };
    const stateStore = {
      updateTab: vi.fn(async () => state),
      closeTab: vi.fn(async () => state),
      setLayout: vi.fn(async () => state),
    };
    const context = {
      stateStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;

    registerIpc(context);

    await call("state:update-tab", {
      id: " tab-1 ",
      connectionId: " conn ",
      bucket: " bucket ",
      prefix: " logs/ ",
      filterText: " json ",
      selectedKeys: [" key "],
      selectedRowIds: ["object: key "],
      loaded: true,
      sort: { column: "name", direction: "desc", complete: true },
      historyBack: [{ connectionId: " conn ", bucket: " bucket ", prefix: " old/ " }],
      historyForward: [{ prefix: " next/ " }],
    });
    await call("state:close-tab", " tab-1 ");
    await call("state:set-layout", {
      inspectorOpen: false,
      transferDrawerOpen: true,
      diagnosticsOpen: true,
    });

    expect(stateStore.updateTab).toHaveBeenCalledWith({
      id: "tab-1",
      connectionId: "conn",
      bucket: "bucket",
      prefix: " logs/ ",
      filterText: " json ",
      selectedKeys: [" key "],
      selectedRowIds: ["object: key "],
      loaded: true,
      sort: { column: "name", direction: "desc", complete: true },
      historyBack: [{ connectionId: "conn", bucket: "bucket", prefix: " old/ " }],
      historyForward: [{ prefix: " next/ " }],
    });
    expect(stateStore.closeTab).toHaveBeenCalledWith("tab-1");
    expect(stateStore.setLayout).toHaveBeenCalledWith({
      inspectorOpen: false,
      transferDrawerOpen: true,
      diagnosticsOpen: true,
    });
    expect(context.broadcast).toHaveBeenCalledTimes(3);
  });

  it("rejects malformed state IPC inputs before state store calls", async () => {
    const { registerIpc } = await import("./ipc.js");
    const stateStore = {
      updateTab: vi.fn(async () => ({ tabs: [] })),
      closeTab: vi.fn(async () => ({ tabs: [] })),
      setLayout: vi.fn(async () => ({ tabs: [] })),
    };
    const context = {
      stateStore,
      broadcast: vi.fn(async () => undefined),
    } as unknown as IpcContext;
    const validTab = {
      id: "tab-1",
      prefix: "",
      filterText: "",
      selectedKeys: [],
      loaded: false,
    };

    registerIpc(context);

    await expect(call("state:update-tab", undefined)).rejects.toThrow(
      "State tab input must be an object",
    );
    await expect(call("state:update-tab", { ...validTab, id: " " })).rejects.toThrow(
      "Tab id must be a non-empty string",
    );
    await expect(call("state:update-tab", { ...validTab, prefix: 123 })).rejects.toThrow(
      "Tab prefix must be a string",
    );
    await expect(call("state:update-tab", { ...validTab, filterText: 123 })).rejects.toThrow(
      "Tab filter text must be a string",
    );
    await expect(call("state:update-tab", { ...validTab, selectedKeys: "key" })).rejects.toThrow(
      "Selected keys must be an array",
    );
    await expect(call("state:update-tab", { ...validTab, selectedKeys: [123] })).rejects.toThrow(
      "Selected keys entries must be strings",
    );
    await expect(call("state:update-tab", { ...validTab, selectedRowIds: "row" })).rejects.toThrow(
      "Selected row ids must be an array",
    );
    await expect(call("state:update-tab", { ...validTab, selectedRowIds: [123] })).rejects.toThrow(
      "Selected row ids entries must be strings",
    );
    await expect(call("state:update-tab", { ...validTab, sort: [] })).rejects.toThrow(
      "Sort state must be an object",
    );
    await expect(
      call("state:update-tab", {
        ...validTab,
        sort: { column: "owner", direction: "asc", complete: true },
      }),
    ).rejects.toThrow("Sort column is not supported");
    await expect(
      call("state:update-tab", {
        ...validTab,
        sort: { column: "name", direction: "sideways", complete: true },
      }),
    ).rejects.toThrow("Sort direction is not supported");
    await expect(
      call("state:update-tab", {
        ...validTab,
        sort: { column: "name", direction: "asc", complete: "true" },
      }),
    ).rejects.toThrow("Sort complete state must be a boolean");
    await expect(call("state:update-tab", { ...validTab, historyBack: {} })).rejects.toThrow(
      "Navigation history must be an array",
    );
    await expect(call("state:update-tab", { ...validTab, historyForward: [123] })).rejects.toThrow(
      "Navigation history entries must be objects",
    );
    await expect(call("state:close-tab", {})).rejects.toThrow("Tab id must be a non-empty string");
    await expect(call("state:set-layout", [])).rejects.toThrow(
      "State layout input must be an object",
    );
    await expect(
      call("state:set-layout", {
        inspectorOpen: true,
        transferDrawerOpen: true,
        diagnosticsOpen: "false",
      }),
    ).rejects.toThrow("Diagnostics open state must be a boolean");

    expect(stateStore.updateTab).not.toHaveBeenCalled();
    expect(stateStore.closeTab).not.toHaveBeenCalled();
    expect(stateStore.setLayout).not.toHaveBeenCalled();
    expect(context.broadcast).not.toHaveBeenCalled();
  });
});
