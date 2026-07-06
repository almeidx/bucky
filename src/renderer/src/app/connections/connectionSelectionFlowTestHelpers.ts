import { screen } from "@testing-library/react";
import type { UserEvent } from "@testing-library/user-event";
import type { BuckyApi } from "../../../../preload/api.js";
import type { AppState, ConnectionId, RendererSnapshot } from "../../../../shared/types.js";
import { makeSnapshot, makeState } from "../../test/appTestHarness.js";

export const archiveConnectionId = "conn_archive" as ConnectionId;

export type BucketListResult = Awaited<ReturnType<BuckyApi["listBuckets"]>>;

export function twoConnectionConfig(): RendererSnapshot["config"]["connections"] {
  const baseConnection = makeSnapshot(makeState()).config.connections[0]!;
  return [
    baseConnection,
    {
      ...baseConnection,
      id: archiveConnectionId,
      displayName: "Archive Account",
      provider: "custom",
      endpoint: "https://objects.example.test",
      region: "us-west-2",
      maskedAccessKeyId: "ARCH...TEST",
    },
  ];
}

export function primaryBuckets(): BucketListResult {
  return [{ name: "example-backups", status: "verified", manuallyPinned: false }];
}

export function archiveBuckets(): BucketListResult {
  return [{ name: "archive", status: "verified", manuallyPinned: false }];
}

export function selectedArchiveConnectionState(initialState: AppState): AppState {
  return {
    ...initialState,
    tabs: [
      {
        ...initialState.tabs[0]!,
        connectionId: archiveConnectionId,
        bucket: undefined,
        prefix: "",
        filterText: "",
        sort: undefined,
        selectedKeys: [],
        selectedRowIds: [],
        loaded: false,
        historyBack: [],
        historyForward: [],
      },
    ],
  };
}

export async function clickArchiveConnection(user: UserEvent): Promise<void> {
  await user.click(screen.getByRole("button", { name: "Select connection Archive Account" }));
}
