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
      await user.click(within(dialog).getByRole("button", { name: "Save and open manual bucket" }));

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
      await user.click(within(dialog).getByRole("button", { name: "Cancel" }));
      await waitFor(() =>
        expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
      );
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("clears a previous failure while a retry is pending", async () => {
    const { api } = await renderWithMockApi();
    const updateConnection = vi.mocked(api.updateConnection);
    const defaultUpdateConnection = updateConnection.getMockImplementation();
    if (!defaultUpdateConnection) {
      throw new Error("Expected the app test API to provide an updateConnection implementation.");
    }
    const retryGate = deferred<void>();
    updateConnection
      .mockRejectedValueOnce(new Error("Config file is read-only."))
      .mockImplementationOnce(async (input) => {
        await retryGate.promise;
        return defaultUpdateConnection(input);
      });
    const user = userEvent.setup();

    const dialog = await fillManualBucketName(user, "logs");
    const save = within(dialog).getByRole("button", { name: "Save manual bucket" });
    await user.click(save);
    expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toBeInTheDocument();

    await user.click(save);

    expect(within(dialog).queryByRole("alert", { name: "Action failed" })).not.toBeInTheDocument();
    expect(within(dialog).getByLabelText(manualBucketInputName)).toBeDisabled();

    retryGate.resolve();
    await waitFor(() =>
      expect(
        screen.queryByRole("dialog", { name: manualBucketHeadingName }),
      ).not.toBeInTheDocument(),
    );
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
    await waitFor(() =>
      expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus(),
    );

    const reopenedDialog = await openManualBucketDialog(user);
    const reopenedInput = within(reopenedDialog).getByLabelText(manualBucketInputName);
    await waitFor(() => expect(reopenedInput).toHaveFocus());
    expect(reopenedInput).toHaveValue("");
  });
});

function deferred<T>(): { promise: Promise<T>; resolve(value?: T): void } {
  let resolvePromise!: (value: T | PromiseLike<T>) => void;
  const promise = new Promise<T>((resolve) => {
    resolvePromise = resolve;
  });
  return {
    promise,
    resolve: (value) => resolvePromise(value as T),
  };
}
