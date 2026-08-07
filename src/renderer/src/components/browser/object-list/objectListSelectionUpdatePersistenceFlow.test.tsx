/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  captureUnhandledRejections,
  objectTableRow,
  stateStoreUnavailableMessage,
} from "./objectListSelectionPersistenceFlowTestHelpers.js";

describe("object list selection update persistence flow", () => {
  installAppTestHooks();

  it("surfaces row selection persistence failures without loading object details", async () => {
    const { stop, unhandled } = captureUnhandledRejections();
    const { api } = await renderWithMockApi();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));
    try {
      fireEvent.click(screen.getByText("manifest.json"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["manifest.json"],
            selectedRowIds: ["object:manifest.json"],
          }),
        ),
      );
      expect(api.updateTab).toHaveBeenCalledOnce();
      await screen.findByText(`Selection update failed: ${stateStoreUnavailableMessage}`);
      expect(
        screen.getAllByText(`Selection update failed: ${stateStoreUnavailableMessage}`).length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByText("No selection")).toBeInTheDocument();
      await nextTick();
      expect(api.headObject).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      stop();
    }
  });

  it("surfaces select-all persistence failures without replacing the listing", async () => {
    const { stop, unhandled } = captureUnhandledRejections();
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error(stateStoreUnavailableMessage));
    try {
      screen.getByLabelText("Object list").focus();
      await user.keyboard("{Control>}a{/Control}");

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["configs/", "manifest.json", "README.md"],
            selectedRowIds: ["prefix:configs/", "object:manifest.json", "object:README.md"],
          }),
        ),
      );
      expect(api.updateTab).toHaveBeenCalledOnce();
      await screen.findByText(`Selection update failed: ${stateStoreUnavailableMessage}`);
      expect(
        screen.getAllByText(`Selection update failed: ${stateStoreUnavailableMessage}`).length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByText("No selection")).toBeInTheDocument();
      expect(objectTableRow("configs")).toHaveAttribute("aria-selected", "false");
      expect(objectTableRow("manifest.json")).toHaveAttribute("aria-selected", "false");
      expect(objectTableRow("README.md")).toHaveAttribute("aria-selected", "false");
      await nextTick();
      expect(api.headObject).not.toHaveBeenCalled();
      expect(unhandled).toEqual([]);
    } finally {
      stop();
    }
  });
});
