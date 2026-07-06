import { describe, expect, it } from "vitest";
import type { NormalizedError } from "../../../../../shared/types.js";
import type { ObjectPageState } from "../../../state/objectPageStore.js";
import {
  createPreviewCancelState,
  previewFailureResult,
  previewSelectionChangedObjectPage,
} from "./previewRequestState.js";

describe("preview request state", () => {
  it("creates uncanceled preview cancel state", () => {
    expect(createPreviewCancelState("preview-1", "manifest.json")).toEqual({
      requestId: "preview-1",
      key: "manifest.json",
      canceled: false,
    });
  });

  it("builds stale-selection object page status", () => {
    expect(previewSelectionChangedObjectPage(objectPage())).toMatchObject({
      rows: [],
      status: "Preview selection changed. Select the object again to preview it.",
    });
  });

  it("builds preview failure results from normalized, error, and unknown failures", () => {
    expect(previewFailureResult("manifest.json", normalizedError()).message).toBe(
      "The provider denied preview.",
    );
    expect(previewFailureResult("manifest.json", new Error("Preview pipe failed."))).toMatchObject({
      kind: "error",
      title: "manifest.json",
      bytesFetched: 0,
      message: "Preview pipe failed.",
    });
    expect(previewFailureResult("manifest.json", "boom").message).toBe("Preview failed.");
  });
});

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
