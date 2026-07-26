import { describe, expect, it, vi } from "vitest";
import type { PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import type { PreviewRequestState } from "../../../state/requestLifecycleStore.js";
import type { PreviewRequestUpdater } from "./previewActionTypes.js";
import { createPreviewStateActions } from "./previewStateActions.js";

type CancelPreviewRequest = (requestId: string) => Promise<void>;
type SetPreview = (update: ObjectDetailsUpdater<PreviewResult>) => void;
type SetPreviewRequest = (update: PreviewRequestUpdater) => void;

describe("previewStateActions", () => {
  it("cancels an in-flight preview removed by optimistic delete cleanup", () => {
    const previewCancelRef = {
      current: { requestId: "preview-1", key: "manifest.json", canceled: false },
    };
    let previewRequest: PreviewRequestState | undefined = {
      requestId: "preview-1",
      key: "manifest.json",
      canceling: false,
    };
    const cancelPreviewRequest = vi.fn<CancelPreviewRequest>(async () => undefined);
    const setPreviewRequest = vi.fn<SetPreviewRequest>((update) => {
      previewRequest = resolveUpdate(previewRequest, update);
    });

    createPreviewStateActions({
      cancelPreviewRequest,
      previewCancelRef,
      setPreview: vi.fn<SetPreview>(),
      setPreviewRequest,
    }).clearDeletedPreviewState(new Set(["manifest.json"]), []);

    expect(previewCancelRef.current).toBeUndefined();
    expect(previewRequest).toBeUndefined();
    expect(cancelPreviewRequest).toHaveBeenCalledWith("preview-1");
  });

  it("clears a completed preview removed by optimistic delete cleanup", () => {
    let preview: PreviewResult | undefined = {
      kind: "text",
      title: "logs/manifest.json",
      bytesFetched: 20,
      text: "deleted preview",
    };
    const setPreview = vi.fn<SetPreview>((update) => {
      preview = resolveUpdate(preview, update);
    });

    createPreviewStateActions({
      cancelPreviewRequest: vi.fn<CancelPreviewRequest>(async () => undefined),
      previewCancelRef: { current: undefined },
      setPreview,
      setPreviewRequest: vi.fn<SetPreviewRequest>(),
    }).clearDeletedPreviewState(new Set(), ["logs/"]);

    expect(preview).toBeUndefined();
  });

  it("keeps unrelated preview state", () => {
    const currentPreview: PreviewResult = {
      kind: "text",
      title: "README.md",
      bytesFetched: 12,
      text: "keep preview",
    };
    let preview: PreviewResult | undefined = currentPreview;
    const previewCancelRef = {
      current: { requestId: "preview-2", key: "README.md", canceled: false },
    };
    const cancelPreviewRequest = vi.fn<CancelPreviewRequest>(async () => undefined);

    createPreviewStateActions({
      cancelPreviewRequest,
      previewCancelRef,
      setPreview(update) {
        preview = resolveUpdate(preview, update);
      },
      setPreviewRequest: vi.fn<SetPreviewRequest>(),
    }).clearDeletedPreviewState(new Set(["manifest.json"]), ["logs/"]);

    expect(preview).toBe(currentPreview);
    expect(previewCancelRef.current).toEqual({
      requestId: "preview-2",
      key: "README.md",
      canceled: false,
    });
    expect(cancelPreviewRequest).not.toHaveBeenCalled();
  });

  it("retargets completed and in-flight previews after an optimistic rename", () => {
    let preview: PreviewResult | undefined = {
      kind: "text",
      title: "manifest.json",
      bytesFetched: 20,
      text: "preview",
    };
    let previewRequest: PreviewRequestState | undefined = {
      requestId: "preview-3",
      key: "manifest.json",
      canceling: false,
    };
    const previewCancelRef = {
      current: { requestId: "preview-3", key: "manifest.json", canceled: false },
    };

    createPreviewStateActions({
      cancelPreviewRequest: vi.fn<CancelPreviewRequest>(async () => undefined),
      previewCancelRef,
      setPreview(update) {
        preview = resolveUpdate(preview, update);
      },
      setPreviewRequest(update) {
        previewRequest = resolveUpdate(previewRequest, update);
      },
    }).renamePreviewKey("manifest.json", "renamed.json");

    expect(preview?.title).toBe("renamed.json");
    expect(previewRequest?.key).toBe("renamed.json");
    expect(previewCancelRef.current.key).toBe("renamed.json");
  });
});

function resolveUpdate<T extends object>(
  current: T | undefined,
  update: T | undefined | ((value: T | undefined) => T | undefined),
): T | undefined {
  return typeof update === "function" ? update(current) : update;
}
