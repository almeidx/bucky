/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("browser prefix-open flow", () => {
  installAppTestHooks();

  it("surfaces prefix-open persistence failures without loading the child prefix", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.listPrefix).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.doubleClick(screen.getByText("configs"));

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
          }),
        ),
      );
      expect(
        screen.getAllByText("Navigation update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.getByText("manifest.json")).toBeInTheDocument();
      expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
      expect(api.listPrefix).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
