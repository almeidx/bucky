import { describe, expect, it } from "vitest";
import * as progressState from "./loadAllProgressState.js";
import * as state from "./loadAllState.js";
import * as statusState from "./loadAllStatusState.js";
import * as terminalState from "./loadAllTerminalState.js";

describe("loadAllState", () => {
  it("keeps the compatibility load-all state barrel wired to split state modules", () => {
    expect(state.STALE_LOAD_ALL_STATUS).toBe(statusState.STALE_LOAD_ALL_STATUS);
    expect(state.loadingLoadAllObjectPage).toBe(statusState.loadingLoadAllObjectPage);
    expect(state.cancelingLoadAllObjectPage).toBe(statusState.cancelingLoadAllObjectPage);
    expect(state.loadAllCancelFailureObjectPage).toBe(statusState.loadAllCancelFailureObjectPage);
    expect(state.staleLoadAllObjectPage).toBe(statusState.staleLoadAllObjectPage);
    expect(state.canceledLoadAllObjectPage).toBe(terminalState.canceledLoadAllObjectPage);
    expect(state.loadAllSoftCeilingObjectPage).toBe(terminalState.loadAllSoftCeilingObjectPage);
    expect(state.loadAllProgressObjectPage).toBe(progressState.loadAllProgressObjectPage);
    expect(state.failedLoadAllObjectPage).toBe(progressState.failedLoadAllObjectPage);
  });
});
