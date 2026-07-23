/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../../test/appTestHarness.js";

describe("object selection delete failure flow", () => {
  installAppTestHooks();

  it("surfaces delete start failures without closing the confirmation", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startDelete: vi.fn(async () => {
          throw new Error("Delete queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await chooseInspectorAction(user, "Delete object");
      expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
      await user.click(screen.getByLabelText("Confirm delete"));

      await waitFor(() =>
        expect(api.startDelete).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json"],
          prefixes: [],
        }),
      );
      expect(
        await screen.findByText("Delete start failed: Delete queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("alertdialog", { name: "Delete" })).toBeInTheDocument();
      expect(screen.getByLabelText("Confirm delete")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
