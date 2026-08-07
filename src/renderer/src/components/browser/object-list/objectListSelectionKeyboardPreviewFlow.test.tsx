/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  expectPreviewOverlay,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";
import { renderFocusedObjectList } from "./objectListSelectionKeyboardFlowTestHelpers.js";

describe("object list selection keyboard preview flow", () => {
  installAppTestHooks();

  it("supports legacy Spacebar key values for object previews", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    const objectList = screen.getByLabelText("Object list");
    objectList.focus();
    fireEvent.keyDown(objectList, { key: "Spacebar" });

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(api.updateTab).not.toHaveBeenCalled();
    expectPreviewOverlay();
  });

  it("uses the prior keyboard anchor after filtering hides the focused row", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();

    await user.keyboard("{ArrowDown}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/"],
          selectedRowIds: ["prefix:configs/"],
        }),
      ),
    );

    await user.type(screen.getByLabelText("Toolbar filter loaded rows"), "manifest");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "manifest" }),
      ),
    );
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    objectList.focus();
    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    const manifestRow = within(objectList)
      .getByRole("rowheader", { hidden: true, name: "manifest.json" })
      .closest("tr");
    expect(manifestRow).toHaveAttribute("aria-selected", "false");
    expect(api.updateTab).not.toHaveBeenCalled();
    expectPreviewOverlay();
  });
});
