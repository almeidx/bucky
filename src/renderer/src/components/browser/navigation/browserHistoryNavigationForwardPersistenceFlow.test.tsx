/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";
import {
  captureUnhandledRejections,
  flushUnhandledRejections,
  historyForwardState,
  historyListPrefix,
} from "./browserHistoryNavigationPersistenceFlowTestHelpers.js";

describe("browser toolbar Forward history persistence flow", () => {
  installAppTestHooks();

  it("surfaces toolbar Forward persistence failures without loading the history prefix", async () => {
    const listPrefix = historyListPrefix();
    const { api } = await renderWithMockApi({
      appState: historyForwardState(),
      api: { listPrefix },
    });
    const user = userEvent.setup();
    const objectList = await screen.findByRole("grid", { name: "Object list" });
    await within(objectList).findByText("root-item.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    const unhandled = captureUnhandledRejections();
    try {
      await user.click(screen.getByLabelText("Forward"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "configs/",
            loaded: false,
            sort: undefined,
            selectedKeys: [],
            selectedRowIds: [],
            historyBack: [
              expect.objectContaining({
                connectionId,
                bucket: "example-backups",
                prefix: "",
              }),
            ],
            historyForward: [],
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
      expect(within(objectList).getByText("root-item.json")).toBeInTheDocument();
      expect(screen.queryByText("item.json")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      await flushUnhandledRejections();
      expect(unhandled.unhandled).toEqual([]);
    } finally {
      unhandled.dispose();
    }
  });
});
