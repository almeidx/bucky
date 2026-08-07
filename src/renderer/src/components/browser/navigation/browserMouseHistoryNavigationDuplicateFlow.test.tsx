/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks } from "../../../test/appTestHarness.js";
import { renderAtConfigsPrefix } from "./browserMouseHistoryNavigationFlowTestHelpers.js";

describe("browser mouse history duplicate event flow", () => {
  installAppTestHooks();

  it("ignores duplicate mouse history events from the same hardware button", async () => {
    const { api, listPrefix } = await renderAtConfigsPrefix();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    const mouseUp = new MouseEvent("mouseup", { button: 3, bubbles: true });
    const duplicateAuxClick = new MouseEvent("auxclick", { button: 3, bubbles: true });
    Object.defineProperty(mouseUp, "timeStamp", { configurable: true, value: 1_000 });
    Object.defineProperty(duplicateAuxClick, "timeStamp", { configurable: true, value: 1_005 });

    fireEvent(window, mouseUp);
    fireEvent(window, duplicateAuxClick);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })),
    );
    expect(listPrefix).toHaveBeenCalledTimes(1);
    const historyUpdates = vi
      .mocked(api.updateTab)
      .mock.calls.filter(([tab]) => tab.prefix === "" && tab.loaded === false);
    expect(historyUpdates).toHaveLength(1);
    expect(historyUpdates[0]?.[0]).toEqual(
      expect.objectContaining({
        historyBack: [],
        historyForward: [
          expect.objectContaining({
            connectionId,
            bucket: "example-backups",
            prefix: "configs/",
          }),
        ],
      }),
    );
    await waitFor(() => expect(screen.getByLabelText("Path or S3 URI")).toHaveValue(""));
  });
});
