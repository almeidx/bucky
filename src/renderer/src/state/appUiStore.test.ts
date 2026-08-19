import { afterEach, describe, expect, it } from "vitest";
import type { ConnectionId } from "../../../shared/types.js";
import {
  appUiStore,
  resetAppUi,
  setDraggingUpload,
  setStartupError,
  setSwitchingConnectionId,
  setTestingConnectionId,
} from "./appUiStore.js";

const connectionId = "connection-1" as ConnectionId;

describe("appUiStore", () => {
  afterEach(() => {
    resetAppUi();
  });

  it("updates and resets app UI state", () => {
    setStartupError("Snapshot IPC failed.");
    setTestingConnectionId(connectionId);
    setSwitchingConnectionId(connectionId);
    setDraggingUpload(true);

    expect(appUiStore.state).toEqual({
      draggingUpload: true,
      startupError: "Snapshot IPC failed.",
      switchingConnectionId: connectionId,
      testingConnectionId: connectionId,
    });

    setStartupError(undefined);
    setTestingConnectionId(undefined);
    setSwitchingConnectionId(undefined);
    setDraggingUpload(false);

    expect(appUiStore.state).toEqual({ draggingUpload: false });
  });

  it("preserves the current state object for no-op functional updates", () => {
    setStartupError("Snapshot IPC failed.");
    setTestingConnectionId(connectionId);
    setSwitchingConnectionId(connectionId);
    setDraggingUpload(true);
    const previous = appUiStore.state;

    setStartupError((current) => current);
    setTestingConnectionId((current) => current);
    setSwitchingConnectionId((current) => current);
    setDraggingUpload((current) => current);

    expect(appUiStore.state).toBe(previous);
  });
});
