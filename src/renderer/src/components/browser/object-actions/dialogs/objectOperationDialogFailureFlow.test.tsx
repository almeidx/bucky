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
} from "../../../../test/appTestHarness.js";

describe("object operation dialog failure flow", () => {
  installAppTestHooks();

  it("surfaces rename start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startRename: vi.fn(async () => {
          throw new Error("Rename queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await chooseInspectorAction(user, "Rename or move");
      await user.clear(screen.getByLabelText("Destination prefix"));
      await user.type(screen.getByLabelText("Destination prefix"), "archive/");
      await user.click(screen.getByLabelText("Start rename or move"));

      await waitFor(() =>
        expect(api.startRename).toHaveBeenCalledWith(
          connectionId,
          expect.objectContaining({
            destinationBucket: "example-backups",
            destinationPrefix: "archive/",
            items: [
              expect.objectContaining({
                sourceKey: "manifest.json",
                destinationKey: "archive/manifest.json",
              }),
            ],
          }),
        ),
      );
      expect(
        await screen.findByText("Rename start failed: Rename queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Rename / Move" })).toBeInTheDocument();
      expect(screen.getByLabelText("Start rename or move")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces copy start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startRename: vi.fn(async () => {
          throw new Error("Copy queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await user.keyboard("{Control>}k{/Control}");
      await user.click(screen.getByRole("option", { name: "Copy Selection to Prefix" }));
      await user.clear(screen.getByLabelText("Destination prefix"));
      await user.type(screen.getByLabelText("Destination prefix"), "archive/");
      await user.click(screen.getByLabelText("Start copy"));

      await waitFor(() =>
        expect(api.startRename).toHaveBeenCalledWith(
          connectionId,
          expect.objectContaining({
            operation: "copy",
            destinationBucket: "example-backups",
            destinationPrefix: "archive/",
            items: [
              expect.objectContaining({
                sourceKey: "manifest.json",
                destinationKey: "archive/manifest.json",
                deleteOriginalAfterCopy: false,
              }),
            ],
          }),
        ),
      );
      expect(
        await screen.findByText("Copy start failed: Copy queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Copy" })).toBeInTheDocument();
      expect(screen.getByLabelText("Start copy")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
