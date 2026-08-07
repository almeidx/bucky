/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks } from "../../../test/appTestHarness.js";
import {
  fireHistoryMouseButton,
  renderAtConfigsPrefix,
} from "./browserMouseHistoryNavigationFlowTestHelpers.js";

describe("browser mouse history navigation success flow", () => {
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
});
