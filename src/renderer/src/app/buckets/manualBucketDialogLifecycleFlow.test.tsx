/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import {
  fillManualBucketName,
  manualBucketHeadingName,
  manualBucketInputName,
  openManualBucketDialog,
} from "./manualBucketInputFlowTestHelpers.js";

describe("manual bucket dialog lifecycle flow", () => {
  installAppTestHooks();

  it("surfaces manual bucket save failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        updateConnection: vi.fn(async () => {
          throw new Error("Config file is read-only.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await screen.findByText("manifest.json");
      vi.mocked(api.listBuckets).mockClear();

      const dialog = await fillManualBucketName(user, "logs");
      await user.click(within(dialog).getByRole("button", { name: "Save manual bucket" }));

      await waitFor(() =>
        expect(api.updateConnection).toHaveBeenCalledWith({
          id: connectionId,
          pinnedBuckets: ["example-backups", "logs"],
        }),
      );
      const alert = await within(dialog).findByRole("alert", { name: "Action failed" });
      expect(alert).toHaveTextContent("Manual bucket save failed: Config file is read-only.");
      expect(
        within(dialog).getByRole("heading", { name: manualBucketHeadingName }),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText(manualBucketInputName)).toHaveValue("logs");
      expect(api.listBuckets).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("closes manual bucket dialogs without saving", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    vi.mocked(api.updateConnection).mockClear();

    const dialog = await fillManualBucketName(user, "logs");
    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    expect(
      screen.queryByRole("heading", { name: manualBucketHeadingName }),
    ).not.toBeInTheDocument();
    expect(api.updateConnection).not.toHaveBeenCalled();

    const reopenedDialog = await openManualBucketDialog(user);
    const reopenedInput = within(reopenedDialog).getByLabelText(manualBucketInputName);
    await waitFor(() => expect(reopenedInput).toHaveFocus());
    expect(reopenedInput).toHaveValue("");
  });
});
