import { describe, expect, it, vi } from "vitest";
import {
  activeTab,
  createHarness,
  objectRow,
  pointerModifiers,
  prefixRow,
  type UpdateViewState,
} from "./objectSelectionActionRunnerTestHelpers.js";

type Harness = ReturnType<typeof createHarness>;

describe("objectSelectionActionRunner", () => {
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

  it("clears persisted selection, focus, context menus, inspector, and preview", async () => {
    const harness = createHarness({
      activeTab: activeTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [objectRow("a").id],
      }),
      focusedRowId: objectRow("a").id,
    });

    await harness.actions.clearSelectedRows();

    expect(harness.updateViewState).toHaveBeenCalledWith(
      { selectedKeys: [], selectedRowIds: [] },
      "Selection clear failed",
    );
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(undefined);
    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearPreview).toHaveBeenCalledOnce();
  });

  it("clears focused-only selection state without persisting an empty selection", async () => {
    const harness = createHarness({
      focusedRowId: objectRow("a").id,
    });

    await harness.actions.clearSelectedRows();

    expect(harness.updateViewState).not.toHaveBeenCalled();
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(undefined);
    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(undefined);
    expect(harness.closeContextMenus).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearInspectorDetails).toHaveBeenCalledOnce();
    expect(harness.cleanupActions.clearPreview).toHaveBeenCalledOnce();
  });

  it("keeps focus and detail state when selection clear persistence fails", async () => {
    const harness = createHarness({
      activeTab: activeTab({
        selectedKeys: ["reports/a.txt"],
        selectedRowIds: [objectRow("a").id],
      }),
      focusedRowId: objectRow("a").id,
      updateViewState: vi.fn<UpdateViewState>(async () => false),
    });

    await harness.actions.clearSelectedRows();

    expect(harness.focusActions.setSelectionAnchorRowId).not.toHaveBeenCalled();
    expect(harness.focusActions.setFocusedRowId).not.toHaveBeenCalled();
    expect(harness.closeContextMenus).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearPreview).not.toHaveBeenCalled();
  });

  it("selects pointer rows with focus and anchor updates", async () => {
    const harness = createHarness();

    await harness.actions.selectRow(objectRow("b"), 2, pointerModifiers());

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/b.txt"],
        selectedRowIds: [objectRow("b").id],
      },
      "Selection update failed",
    );
  });

  it("keeps the existing anchor for shifted pointer selections", async () => {
    const harness = createHarness({ selectionAnchorRowId: objectRow("a").id });

    await harness.actions.selectRow(objectRow("b"), 2, pointerModifiers({ shiftKey: true }));

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(objectRow("a").id);
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/a.txt", "reports/", "reports/b.txt"],
        selectedRowIds: [objectRow("a").id, prefixRow().id, objectRow("b").id],
      },
      "Selection update failed",
    );
  });

  it("keeps pre-persistence focus and anchor updates when pointer selection persistence fails", async () => {
    const harness = createHarness({
      updateViewState: async () => false,
    });

    await harness.actions.selectRow(objectRow("b"), 2, pointerModifiers());

    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(objectRow("b").id);
    expect(harness.loadInspector).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearInspectorDetails).not.toHaveBeenCalled();
    expect(harness.cleanupActions.clearPreview).not.toHaveBeenCalled();
  });

  it("selects all visible rows from the first row", async () => {
    const harness = createHarness();

    await harness.actions.selectAllLoaded();

    expect(harness.focusActions.setSelectionAnchorRowId).toHaveBeenCalledWith(objectRow("a").id);
    expect(harness.focusActions.setFocusedRowId).toHaveBeenCalledWith(objectRow("a").id);
    expect(harness.updateViewState).toHaveBeenCalledWith(
      {
        selectedKeys: ["reports/a.txt", "reports/", "reports/b.txt"],
        selectedRowIds: [objectRow("a").id, prefixRow().id, objectRow("b").id],
      },
      "Selection update failed",
    );
  });

  it.each([
    {
      name: "pointer rows without an active tab",
      options: { activeTab: undefined },
      run: async (actions: Harness["actions"]) =>
        actions.selectRow(objectRow("a"), 0, pointerModifiers()),
    },
    {
      name: "select-all when no rows are visible",
      options: { visibleRows: [] },
      run: async (actions: Harness["actions"]) => actions.selectAllLoaded(),
    },
  ])("does not focus or persist $name", async ({ options, run }) => {
    const harness = createHarness(options);

    await run(harness.actions);

    expect(harness.focusActions.setFocusedRowId).not.toHaveBeenCalled();
    expect(harness.focusActions.setSelectionAnchorRowId).not.toHaveBeenCalled();
    expect(harness.updateViewState).not.toHaveBeenCalled();
  });
});
