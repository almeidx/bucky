import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, TabId } from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type { PreviewCancelState } from "./previewActionTypes.js";
import { isCurrentPreviewRequest, shouldApplyPreviewResult } from "./previewRequestGuards.js";

describe("preview request guards", () => {
  it("matches the current preview request id", () => {
    const cancelState = previewCancelState();
    expect(isCurrentPreviewRequest({ current: cancelState }, cancelState)).toBe(true);
    expect(
      isCurrentPreviewRequest(
        { current: previewCancelState({ requestId: "preview-2" }) },
        cancelState,
      ),
    ).toBe(false);
  });

  it("allows result application only for current, uncanceled, active-source requests", () => {
    const cancelState = previewCancelState();
    expect(
      shouldApplyPreviewResult({
        cancelState,
        latestActiveTab: () => tab(),
        previewCancelRef: { current: cancelState },
        source: dialogSource(),
      }),
    ).toBe(true);
    expect(
      shouldApplyPreviewResult({
        cancelState: { ...cancelState, canceled: true },
        latestActiveTab: () => tab(),
        previewCancelRef: { current: cancelState },
        source: dialogSource(),
      }),
    ).toBe(false);
    expect(
      shouldApplyPreviewResult({
        cancelState,
        latestActiveTab: () => tab({ bucket: "archive" }),
        previewCancelRef: { current: cancelState },
        source: dialogSource(),
      }),
    ).toBe(false);
  });
});

function previewCancelState(patch: Partial<PreviewCancelState> = {}): PreviewCancelState {
  return {
    requestId: "preview-1",
    key: "manifest.json",
    canceled: false,
    ...patch,
  };
}

function tab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
  return {
    id: "tab-1" as TabId,
    connectionId: "connection-1" as ConnectionId,
    bucket: "example-backups",
    prefix: "",
    filterText: "",
    loaded: true,
    selectedKeys: [],
    ...patch,
  };
}

function dialogSource(): DialogSource {
  return {
    tabId: "tab-1" as TabId,
    connectionId: "connection-1" as ConnectionId,
    bucket: "example-backups",
    prefix: "",
  };
}
