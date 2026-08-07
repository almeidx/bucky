/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  chooseInspectorAction,
  deferred,
  installAppTestHooks,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import {
  editMetadataContentType,
  expectMetadataDialogClosed,
  expectProblemMetadataRewriteStarted,
  expectStaleMetadataSelectionStatus,
  openMetadataRewriteDialog,
  renderMetadataSwitchHarness,
  submitMetadataRewrite,
  type StartMetadataRewriteResult,
} from "./metadataDialogGuardFlowTestHelpers.js";

describe("metadata dialog submit guard flow", () => {
  installAppTestHooks();

  it("surfaces metadata rewrite start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startMetadataRewrite: vi.fn(async () => {
          throw new Error("Metadata queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      await chooseInspectorAction(user, "Rewrite metadata");
      expect(await screen.findByText(/no in-place API/u)).toBeInTheDocument();
      const dialog = screen.getByRole("dialog", { name: "Metadata Rewrite" });
      await editMetadataContentType(user);
      await submitMetadataRewrite(user);

      await expectProblemMetadataRewriteStarted(api);
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Metadata rewrite start failed: Metadata queue unavailable.",
      );
      expect(screen.getByRole("heading", { name: "Metadata Rewrite" })).toBeInTheDocument();
      expect(screen.getByLabelText("Content type")).toHaveValue("application/problem+json");
      expect(screen.getByLabelText("Confirm metadata rewrite")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not start metadata rewrites from stale dialogs after active tab changes", async () => {
    const { api, switchActiveTab, user } = await renderMetadataSwitchHarness({
      appState: makeState(),
    });
    await selectManifest(user);

    const dialog = await openMetadataRewriteDialog(user);
    await editMetadataContentType(user, dialog);

    await switchActiveTab();
    await submitMetadataRewrite(user, dialog);

    await expectStaleMetadataSelectionStatus();
    expectMetadataDialogClosed();
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("does not surface metadata rewrite start failures after active tab changes during start", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const metadataStart = deferred<StartMetadataRewriteResult>();
    const { api, switchActiveTab, user } = await renderMetadataSwitchHarness({
      appState: makeState(),
      api: {
        startMetadataRewrite: vi.fn(() => metadataStart.promise),
      },
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      const dialog = await openMetadataRewriteDialog(user);
      await editMetadataContentType(user, dialog);
      await submitMetadataRewrite(user, dialog);

      await expectProblemMetadataRewriteStarted(api);
      expect(screen.getByLabelText("Rewriting metadata").closest("form")).toHaveAttribute(
        "aria-busy",
        "true",
      );
      await switchActiveTab();
      await act(async () => {
        metadataStart.reject(new Error("Metadata queue unavailable."));
        await metadataStart.promise.catch(() => undefined);
      });

      await expectStaleMetadataSelectionStatus();
      expect(
        screen.queryByText("Metadata rewrite start failed: Metadata queue unavailable."),
      ).toBeNull();
      expectMetadataDialogClosed();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
