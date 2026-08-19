/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, nextTick } from "../../../test/appTestHarness.js";
import {
  fireHistoryMouseButton,
  renderAtConfigsPrefix,
} from "./browserMouseHistoryNavigationFlowTestHelpers.js";

describe("browser mouse history navigation flow", () => {
  installAppTestHooks();

  it("tracks prefix history from mouse back and forward buttons", async () => {
    const { api, listPrefix } = await renderAtConfigsPrefix();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireHistoryMouseButton(3);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "",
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
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
    expect(screen.getByLabelText("Back")).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByLabelText("Forward")).toBeEnabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireHistoryMouseButton(4);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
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
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    expect(screen.getByLabelText("Back")).toBeEnabled();
    expect(screen.getByLabelText("Forward")).toHaveAttribute("aria-disabled", "true");
  });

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

  it("ignores mouse history navigation while an object preview is open", async () => {
    const { api, listPrefix, user } = await renderAtConfigsPrefix({ withContentType: true });
    const objectList = screen.getByLabelText("Object list");
    const itemRow = await within(objectList).findByRole("rowheader", { name: "item.json" });
    await user.click(itemRow);
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/item.json"] }),
      ),
    );
    await waitFor(() => expect(itemRow.closest("tr")).toHaveAttribute("aria-selected", "true"));
    await nextTick();
    objectList.focus();
    fireEvent.keyDown(objectList, { key: " " });
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({ key: "configs/item.json" }),
      ),
    );
    expect(await screen.findByRole("dialog")).toBeInTheDocument();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    fireHistoryMouseButton(3);

    await nextTick();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
    expect(listPrefix).not.toHaveBeenCalled();
    expect(api.updateTab).not.toHaveBeenCalled();
  });
});
