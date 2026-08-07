/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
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
  historyBackState,
  historyListPrefix,
} from "./browserHistoryNavigationPersistenceFlowTestHelpers.js";

describe("browser toolbar Back history persistence flow", () => {
  installAppTestHooks();

  it("surfaces toolbar Back persistence failures without loading the history prefix", async () => {
    const listPrefix = historyListPrefix();
    const { api } = await renderWithMockApi({
      appState: historyBackState(),
      api: { listPrefix },
    });
    const user = userEvent.setup();
    await screen.findByText("item.json");
    await waitFor(() => expect(api.updateTab).toHaveBeenCalled());
    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    const unhandled = captureUnhandledRejections();
    try {
      await user.click(screen.getByLabelText("Back"));

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            prefix: "",
            loaded: false,
            sort: undefined,
            selectedKeys: [],
            selectedRowIds: [],
            historyBack: [],
            historyForward: [
              expect.objectContaining({
                connectionId,
                bucket: "example-backups",
                prefix: "configs/",
              }),
            ],
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
      expect(screen.getByText("item.json")).toBeInTheDocument();
      expect(screen.queryByText("root-item.json")).not.toBeInTheDocument();
      expect(listPrefix).not.toHaveBeenCalled();
      await flushUnhandledRejections();
      expect(unhandled.unhandled).toEqual([]);
    } finally {
      unhandled.dispose();
    }
  });
});
