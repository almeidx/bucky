import { describe, expect, it } from "vitest";
import type {
  OptimisticRenameSelectionPatch,
  OptimisticRenameTarget,
} from "./optimisticRenameState.js";
import {
  RENAME_QUEUED_STATUS,
  optimisticRenameInspectorDetails,
  optimisticRenameLoadedRowsDecision,
  optimisticRenameObjectPage,
  optimisticRenameSelectionPatch,
  optimisticRenameTarget,
  patchTabSelectionInState,
} from "./optimisticRenameState.js";

describe("optimisticRenameState compatibility barrel", () => {
  it("re-exports optimistic rename state helpers", () => {
    const exportedTypes = {} as Partial<{
      patch: OptimisticRenameSelectionPatch;
      target: OptimisticRenameTarget;
    }>;

    expect(RENAME_QUEUED_STATUS).toBe("Rename queued.");
    expect(optimisticRenameTarget).toBeTypeOf("function");
    expect(optimisticRenameLoadedRowsDecision).toBeTypeOf("function");
    expect(optimisticRenameObjectPage).toBeTypeOf("function");
    expect(optimisticRenameSelectionPatch).toBeTypeOf("function");
    expect(patchTabSelectionInState).toBeTypeOf("function");
    expect(optimisticRenameInspectorDetails).toBeTypeOf("function");
    expect(exportedTypes).toEqual({});
  });
});
