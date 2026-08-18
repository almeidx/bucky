/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import { openActiveConnectionEditor } from "./connectionEditorFlowTestHelpers.js";
import {
  connectionId,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection editor validation failure flow", () => {
  installAppTestHooks();

  it("surfaces snapshot refresh failures after successful connection tests", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const snapshot = makeSnapshot(makeState());
    const snapshotRequest = vi
      .fn()
      .mockResolvedValueOnce(snapshot)
      .mockRejectedValueOnce(new Error("Snapshot refresh failed."));
    const testConnection = vi.fn(async () => ({
      ok: true,
      checkedAt: "2026-06-06T00:00:00.000Z",
      message: "Connected.",
    }));
    process.on("unhandledRejection", onUnhandled);
    try {
      const { api } = await renderWithMockApi({
        api: {
          snapshot: snapshotRequest,
          testConnection,
        },
      });
      const user = userEvent.setup();

      await screen.findByText("manifest.json");
      vi.mocked(api.listBuckets).mockClear();
      await openActiveConnectionEditor(user);
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
      const validationAlert = (await screen.findByText("Connection verified")).closest<HTMLElement>(
        '[data-slot="alert"]',
      );
      expect(validationAlert).toHaveTextContent("Connected.");
      const refreshAlert = screen
        .getByText("Workspace refresh failed")
        .closest<HTMLElement>('[data-slot="alert"]');
      expect(refreshAlert).toBeInTheDocument();
      const feedbackRegion = screen.getByRole("region", { name: "Connection test feedback" });
      expect(feedbackRegion.querySelector('[data-slot="scroll-area"]')).toHaveClass(
        "max-h-[min(12rem,30vh)]",
      );
      const feedbackScrollTarget = screen.getByRole("group", {
        name: "Scrollable connection test feedback",
      });
      expect(feedbackScrollTarget).toHaveAttribute("tabindex", "0");
      expect(feedbackRegion).toContainElement(validationAlert);
      expect(feedbackRegion).toContainElement(refreshAlert);
      expect(
        screen.getByText(
          "The connection test finished, but saved connection data could not be refreshed.",
        ),
      ).toBeInTheDocument();
      expect(refreshAlert).toHaveTextContent(
        "Connection snapshot refresh failed: Snapshot refresh failed.",
      );
      const testButton = screen.getByRole("button", { name: "Test connection" });
      expect(testButton).toBeEnabled();
      await waitFor(() => expect(testButton).toHaveFocus());
      feedbackScrollTarget.focus();
      expect(feedbackScrollTarget).toHaveFocus();
      const connectionRow = screen.getByRole("button", {
        hidden: true,
        name: "Select connection AWS",
      });
      expect(connectionRow).toHaveAccessibleDescription(
        "AWS S3 · us-east-1 · AKIA...TEST Verified",
      );
      expect(api.listBuckets).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("surfaces failed connection tests from the editor without leaving loading state", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const testError: NormalizedError = {
      category: "tls",
      title: "TLS validation failed",
      message: "Certificate rejected.",
      hint: "Check the custom CA bundle path.",
    };
    const testConnection = vi.fn(async () => {
      throw testError;
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      const { api } = await renderWithMockApi({ api: { testConnection } });
      const user = userEvent.setup();

      await screen.findByText("manifest.json");
      vi.mocked(api.snapshot).mockClear();
      vi.mocked(api.listBuckets).mockClear();

      await openActiveConnectionEditor(user);
      await user.click(screen.getByRole("button", { name: "Test connection" }));

      await waitFor(() => expect(testConnection).toHaveBeenCalledWith(connectionId));
      const validationAlert = (await screen.findByText("TLS validation failed")).closest(
        '[data-slot="alert"]',
      );
      expect(validationAlert).toHaveTextContent("Certificate rejected.");
      expect(validationAlert).toHaveTextContent("Check the custom CA bundle path.");
      expect(screen.getByText("Connection test failed: Certificate rejected.")).toBeInTheDocument();
      const testButton = screen.getByRole("button", { name: "Test connection" });
      expect(testButton).toBeEnabled();
      await waitFor(() => expect(testButton).toHaveFocus());
      const connectionRow = screen.getByRole("button", {
        hidden: true,
        name: "Select connection AWS",
      });
      expect(connectionRow).toHaveAccessibleDescription(
        "AWS S3 · us-east-1 · AKIA...TEST Verified",
      );
      expect(api.snapshot).not.toHaveBeenCalled();
      expect(api.listBuckets).not.toHaveBeenCalled();
      expect(api.createConnection).not.toHaveBeenCalled();
      expect(api.updateConnection).not.toHaveBeenCalled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
