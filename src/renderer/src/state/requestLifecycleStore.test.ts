import { afterEach, describe, expect, it } from "vitest";
import {
  requestLifecycleStore,
  resetRequestLifecycle,
  setLoadAllRequest,
  setObjectDetailsRequest,
  setPageListRequest,
  setPreviewRequest,
} from "./requestLifecycleStore.js";
import type { ConnectionId } from "../../../shared/types.js";

describe("requestLifecycleStore", () => {
  afterEach(() => {
    resetRequestLifecycle();
  });

  it("updates and resets request lifecycle state", () => {
    setLoadAllRequest({ canceling: false, loadedCount: 4, requestId: "load-all-1" });
    setObjectDetailsRequest({
      bucket: "example-backups",
      connectionId: "connection-1" as ConnectionId,
      key: "manifest.json",
      requestId: 1,
      status: "loading",
    });
    setPageListRequest({ canceling: false, kind: "prefetch", requestId: "page-list-1" });
    setPreviewRequest({ canceling: false, key: "logs/app.log", requestId: "preview-1" });

    expect(requestLifecycleStore.state).toEqual({
      loadAllRequest: { canceling: false, loadedCount: 4, requestId: "load-all-1" },
      objectDetailsRequest: {
        bucket: "example-backups",
        connectionId: "connection-1",
        key: "manifest.json",
        requestId: 1,
        status: "loading",
      },
      pageListRequest: { canceling: false, kind: "prefetch", requestId: "page-list-1" },
      previewRequest: { canceling: false, key: "logs/app.log", requestId: "preview-1" },
    });

    resetRequestLifecycle();

    expect(requestLifecycleStore.state).toEqual({});
  });

  it("preserves the current state object when request updaters return the same value", () => {
    const loadAllRequest = { canceling: false, loadedCount: 1, requestId: "load-all-1" };
    setLoadAllRequest(loadAllRequest);
    const previous = requestLifecycleStore.state;

    setLoadAllRequest((current) => current);

    expect(requestLifecycleStore.state).toBe(previous);
  });
});
