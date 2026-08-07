/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick } from "../../../test/appTestHarness.js";
import {
  fireHistoryMouseButton,
  renderAtConfigsPrefix,
} from "./browserMouseHistoryNavigationFlowTestHelpers.js";

describe("browser mouse history preview guard flow", () => {
  installAppTestHooks();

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
