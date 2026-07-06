import { describe, expect, it, vi } from "vitest";
import {
  createHarness,
  objectRow,
  prefixRow,
  type UpdateViewState,
} from "./objectSelectionActionRunnerTestHelpers.js";
import type {
  ObjectSelectionActionRunnerOptions,
  ObjectSelectionActions,
  PointerSelectionModifiers,
} from "./objectSelectionActionRunner.js";

describe("objectSelectionActionRunner apply rows", () => {
  it("preserves the public action-runner type export surface", () => {
    const exportedTypes: {
      actions?: ObjectSelectionActions;
      modifiers?: PointerSelectionModifiers;
      options?: ObjectSelectionActionRunnerOptions;
    } = {};

    expect(exportedTypes).toEqual({});
  });

  it("persists selected row ids and loads the inspector for single object selections", async () => {
    const harness = createHarness();

    const updated = await harness.actions.applySelectedRowsByIds([
      objectRow("a").id,
      objectRow("a").id,
      "missing-row",
    ]);

    expect(updated).toBe(true);
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [objectRow("a").id],
      },
      "Selection update failed",
    );
    expect(harness.loadInspector).toHaveBeenCalledWith("reports/a.txt");
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearPreview).not.toHaveBeenCalled();
  });

  it("clears inspector and preview for prefix or multi-row selections", async () => {
    const prefix = createHarness();
    const multiple = createHarness();

    await prefix.actions.applySelectedRowsByIds([prefixRow().id]);
    await multiple.actions.applySelectedRows([objectRow("a"), objectRow("b")]);

    expect(prefix.loadInspector).not.toHaveBeenCalled();
    expect(prefix.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(prefix.cleanupActions.clearPreview).toHaveBeenCalledOnce();
    expect(multiple.loadInspector).not.toHaveBeenCalled();
    expect(multiple.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(multiple.cleanupActions.clearPreview).toHaveBeenCalledOnce();
  });

  it("does not mutate detail state when selection persistence fails", async () => {
    const harness = createHarness({
      updateViewState: vi.fn<UpdateViewState>(async () => false),
    });

    const updated = await harness.actions.applySelectedRowsByIds([objectRow("a").id]);

    expect(updated).toBe(false);
    expect(harness.loadInspector).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearPreview).not.toHaveBeenCalled();
  });
});
