import { ipcMain } from "electron";
import type { AppState, BrowseTabState, TabId } from "../../shared/types.js";
import { normalizeRequiredTabId } from "./ipcStateInputPrimitives.js";
import { normalizeStateLayout } from "./ipcStateLayoutInputs.js";
import { normalizeStateTab } from "./ipcStateTabInputs.js";

export interface StateIpcHost {
  stateStore: {
    updateTab(tab: BrowseTabState): Promise<AppState>;
    closeTab(tabId: TabId): Promise<AppState>;
    setLayout(layout: AppState["layout"]): Promise<AppState>;
  };
  broadcast(): Promise<void>;
}

export function registerStateIpc(host: StateIpcHost): void {
  ipcMain.handle("state:update-tab", async (_event, tab: unknown) => {
    const state = await host.stateStore.updateTab(normalizeStateTab(tab));
    await host.broadcast();
    return state;
  });
  ipcMain.handle("state:close-tab", async (_event, tabId: unknown) => {
    const state = await host.stateStore.closeTab(normalizeRequiredTabId(tabId));
    await host.broadcast();
    return state;
  });
  ipcMain.handle("state:set-layout", async (_event, layout: unknown) => {
    const state = await host.stateStore.setLayout(normalizeStateLayout(layout));
    await host.broadcast();
    return state;
  });
}
