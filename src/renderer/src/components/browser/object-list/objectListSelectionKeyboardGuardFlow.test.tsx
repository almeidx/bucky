/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  objectListCell,
  objectListRow,
  renderFocusedObjectList,
} from "./objectListSelectionKeyboardFlowTestHelpers.js";

describe("object list selection keyboard guard flow", () => {
  installAppTestHooks();

  it("does not select a prefix when Space has no previewable row", async () => {
    const { api, objectList, user } = await renderFocusedObjectList({ clearPreview: true });

    await user.keyboard(" ");

    expect(api.updateTab).not.toHaveBeenCalled();
    const configsRow = objectListRow(objectList, "configs");
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id);
    expect(configsRow).toHaveAttribute("aria-selected", "false");
    expect(api.headObject).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
  });

  it("does not intercept Space when the object list has no active preview target", async () => {
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const handled = fireEvent.keyDown(document.body, { key: " " });

    expect(handled).toBe(true);
    expect(api.headObject).not.toHaveBeenCalled();
    expect(api.preview).not.toHaveBeenCalled();
    expect(screen.getByLabelText("Browser status")).toHaveTextContent("No selection");
  });

  it("does not open a row when Enter has no keyboard anchor", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();

    await user.keyboard("{Enter}");
    await nextTick();

    expect(api.updateTab).not.toHaveBeenCalled();
    expect(api.headObject).not.toHaveBeenCalled();
    const configsRow = objectListRow(objectList, "configs");
    expect(objectList).toHaveAttribute("aria-activedescendant", objectListCell(configsRow).id);
    expect(screen.getByText("No selection")).toBeInTheDocument();
  });
});
