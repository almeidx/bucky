import { describe, expect, it, vi } from "vitest";
import type {
  BrowseTabState,
  ConnectionId,
  NormalizedError,
  PreviewResult,
  TabId,
} from "../../../../../shared/types.js";
import type { DialogSource } from "../../../state/dialogSources.js";
import type {
  ObjectDetailsUpdater,
  ObjectPreviewTarget,
} from "../../../state/objectDetailsStore.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import type { PreviewRequestState } from "../../../state/requestLifecycleStore.js";
import type { PreviewCancelState, PreviewRequestUpdater } from "./previewActionTypes.js";
import { isCurrentPreviewRequest, shouldApplyPreviewResult } from "./previewRequestGuards.js";
import {
  createPreviewCancelState,
  previewFailureResult,
  previewSelectionChangedObjectPage,
} from "./previewRequestState.js";
import { createPreviewStateActions } from "./previewStateActions.js";

type CancelPreviewRequest = (requestId: string) => Promise<void>;

describe("previewStateActions", () => {
  it("cancels an in-flight preview removed by optimistic delete cleanup", () => {
    const scenario = stateActionsScenario({
      cancelState: previewCancelState(),
      previewRequest: previewRequest(),
      previewTarget: previewTarget(),
    });

    scenario.actions.clearDeletedPreviewState(new Set(["manifest.json"]), []);

    expect(scenario.previewCancelRef.current).toBeUndefined();
    expect(scenario.state.previewRequest).toBeUndefined();
    expect(scenario.state.previewTarget).toBeUndefined();
    expect(scenario.cancelPreviewRequest).toHaveBeenCalledWith("preview-1");
  });

  it("clears a completed preview removed by optimistic delete cleanup", () => {
    const scenario = stateActionsScenario({
      preview: textPreview({ title: "logs/manifest.json", text: "deleted preview" }),
      previewTarget: previewTarget({ key: "logs/manifest.json" }),
    });

    scenario.actions.clearDeletedPreviewState(new Set(), ["logs/"]);

    expect(scenario.state.preview).toBeUndefined();
    expect(scenario.state.previewTarget).toBeUndefined();
  });

  it("keeps unrelated preview state", () => {
    const currentPreview = textPreview({
      title: "README.md",
      bytesFetched: 12,
      text: "keep preview",
    });
    const scenario = stateActionsScenario({
      cancelState: previewCancelState({ requestId: "preview-2", key: "README.md" }),
      preview: currentPreview,
      previewTarget: previewTarget({ key: "README.md" }),
    });

    scenario.actions.clearDeletedPreviewState(new Set(["manifest.json"]), ["logs/"]);

    expect(scenario.state.preview).toBe(currentPreview);
    expect(scenario.state.previewTarget?.key).toBe("README.md");
    expect(scenario.previewCancelRef.current).toEqual({
      requestId: "preview-2",
      key: "README.md",
      canceled: false,
    });
    expect(scenario.cancelPreviewRequest).not.toHaveBeenCalled();
  });

  it("retargets completed and in-flight previews after an optimistic rename", () => {
    const scenario = stateActionsScenario({
      cancelState: previewCancelState({ requestId: "preview-3" }),
      preview: textPreview(),
      previewRequest: previewRequest({ requestId: "preview-3" }),
      previewTarget: previewTarget(),
    });

    scenario.actions.renamePreviewKey("manifest.json", "renamed.json");

    expect(scenario.state.preview?.title).toBe("renamed.json");
    expect(scenario.state.previewRequest?.key).toBe("renamed.json");
    expect(scenario.state.previewTarget?.key).toBe("renamed.json");
    expect(scenario.previewCancelRef.current?.key).toBe("renamed.json");
  });
});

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

describe("preview request state", () => {
  it("creates uncanceled preview cancel state and stale-selection object page status", () => {
    expect(createPreviewCancelState("preview-1", "manifest.json")).toEqual(previewCancelState());
    expect(previewSelectionChangedObjectPage(objectPage())).toMatchObject({
      rows: [],
      status: "Preview selection changed. Select the object again to preview it.",
    });
  });

  it.each([
    {
      label: "normalized provider failures",
      error: normalizedError() as unknown,
      message: "The provider denied preview.",
    },
    {
      label: "Error failures",
      error: new Error("Preview pipe failed.") as unknown,
      message: "Preview pipe failed.",
    },
    { label: "unknown failures", error: "boom" as unknown, message: "Preview failed." },
  ])("builds preview failure results from $label", ({ error, message }) => {
    expect(previewFailureResult("manifest.json", error)).toMatchObject({
      kind: "error",
      title: "manifest.json",
      bytesFetched: 0,
      message,
    });
  });
});

function stateActionsScenario({
  cancelState,
  preview,
  previewRequest: request,
  previewTarget: target,
}: {
  cancelState?: PreviewCancelState;
  preview?: PreviewResult;
  previewRequest?: PreviewRequestState;
  previewTarget?: ObjectPreviewTarget;
} = {}) {
  const state: {
    preview: PreviewResult | undefined;
    previewRequest: PreviewRequestState | undefined;
    previewTarget: ObjectPreviewTarget | undefined;
  } = { preview, previewRequest: request, previewTarget: target };
  const previewCancelRef: { current: PreviewCancelState | undefined } = { current: cancelState };
  const cancelPreviewRequest = vi.fn<CancelPreviewRequest>(async () => undefined);
  const actions = createPreviewStateActions({
    cancelPreviewRequest,
    previewCancelRef,
    setPreview(update: ObjectDetailsUpdater<PreviewResult>) {
      state.preview = resolveUpdate(state.preview, update);
    },
    setPreviewTarget(update: ObjectDetailsUpdater<ObjectPreviewTarget>) {
      state.previewTarget = resolveUpdate(state.previewTarget, update);
    },
    setPreviewRequest(update: PreviewRequestUpdater) {
      state.previewRequest = resolveUpdate(state.previewRequest, update);
    },
  });

  return { actions, cancelPreviewRequest, previewCancelRef, state };
}

function resolveUpdate<T extends object>(
  current: T | undefined,
  update: T | undefined | ((value: T | undefined) => T | undefined),
): T | undefined {
  return typeof update === "function" ? update(current) : update;
}

function textPreview(patch: Partial<PreviewResult> = {}): PreviewResult {
  return {
    kind: "text",
    title: "manifest.json",
    bytesFetched: 20,
    text: "preview",
    ...patch,
  };
}

function previewRequest(patch: Partial<PreviewRequestState> = {}): PreviewRequestState {
  return {
    requestId: "preview-1",
    key: "manifest.json",
    canceling: false,
    ...patch,
  };
}

function previewTarget(patch: Partial<ObjectPreviewTarget> = {}): ObjectPreviewTarget {
  return {
    key: "manifest.json",
    source: dialogSource(),
    ...patch,
  };
}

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

function objectPage(): ObjectPageState {
  return {
    rows: [],
    isTruncated: false,
    loading: false,
    status: "Ready.",
    fullyLoaded: true,
  };
}

function normalizedError(): NormalizedError {
  return {
    category: "access-denied",
    title: "Access denied",
    message: "The provider denied preview.",
    hint: "Check credentials.",
  };
}
