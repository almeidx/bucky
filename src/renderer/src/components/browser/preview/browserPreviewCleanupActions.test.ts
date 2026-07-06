import { describe, expect, it, vi } from "vitest";
import type { PreviewResult } from "../../../../../shared/types.js";
import type { ObjectDetailsUpdater } from "../../../state/objectDetailsStore.js";
import { createBrowserPreviewCleanupActions } from "./browserPreviewCleanupActions.js";

describe("browserPreviewCleanupActions", () => {
  it("clears preview state", () => {
    const setPreview = vi.fn<(update: ObjectDetailsUpdater<PreviewResult>) => void>();

    createBrowserPreviewCleanupActions({ setPreview }).clearPreview();

    expect(setPreview).toHaveBeenCalledWith(undefined);
  });
});
