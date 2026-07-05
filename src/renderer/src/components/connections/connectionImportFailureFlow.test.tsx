/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, nextTick, renderWithMockApi } from "../../test/appTestHarness.js";

describe("connection import failure flow", () => {
  installAppTestHooks();

  it("surfaces import discovery failures without unhandled rejection", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    vi.mocked(api.importCandidates).mockRejectedValueOnce(new Error("Import scan failed."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("New connection"));
      await user.click(await screen.findByLabelText("Import connections"));

      const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
      expect(
        await within(dialog).findByText("Import discovery failed: Import scan failed."),
      ).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces import submission failures without clearing the candidate list", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:prod",
        source: "aws",
        profileName: "prod",
        displayName: "AWS prod",
        region: "us-east-1",
        hasSecret: true,
      },
    ]);
    vi.mocked(api.importConnection).mockRejectedValueOnce(new Error("Import write failed."));
    process.on("unhandledRejection", onUnhandled);
    try {
      await user.click(await screen.findByLabelText("New connection"));
      await user.click(await screen.findByLabelText("Import connections"));
      await user.click(await screen.findByLabelText("Import AWS prod"));

      const dialog = await screen.findByRole("dialog", { name: "New Connection dialog" });
      expect(
        await within(dialog).findByText("Import failed: Import write failed."),
      ).toBeInTheDocument();
      expect(within(dialog).getByLabelText("Import AWS prod")).toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
