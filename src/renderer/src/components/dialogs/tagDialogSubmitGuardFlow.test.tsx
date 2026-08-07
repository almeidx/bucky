/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  deferred,
  installAppTestHooks,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import {
  editTags,
  expectStageTagEditStarted,
  expectStaleTagSelectionStatus,
  expectTagsDialogClosed,
  openTagsDialog,
  renderTagSwitchHarness,
  submitTags,
  tagsDialogName,
  type StartTagEditResult,
} from "./tagDialogGuardFlowTestHelpers.js";

describe("tag dialog submit guard flow", () => {
  installAppTestHooks();

  it("surfaces tag edit start failures without closing the dialog", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi({
      api: {
        startTagEdit: vi.fn(async () => {
          throw new Error("Tag queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      const dialog = await openTagsDialog(user);
      expect(await screen.findByText(/Tags are written in place/u)).toBeInTheDocument();
      await editTags(user, dialog);
      await submitTags(user, dialog);

      await expectStageTagEditStarted(api);
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Tag edit start failed: Tag queue unavailable.",
      );
      expect(screen.getByRole("dialog", { name: tagsDialogName })).toBeInTheDocument();
      expect(screen.getByRole("textbox", { name: "Tags" })).toHaveValue("env=stage");
      expect(screen.getByLabelText("Save Tags")).toBeEnabled();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });

  it("does not start tag edits from stale dialogs after active tab changes", async () => {
    const { api, switchActiveTab, user } = await renderTagSwitchHarness({
      appState: makeState(),
    });
    await selectManifest(user);

    const dialog = await openTagsDialog(user);
    await editTags(user, dialog);

    await switchActiveTab();
    await submitTags(user, dialog);

    await expectStaleTagSelectionStatus();
    expectTagsDialogClosed();
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("does not surface tag edit start failures after active tab changes during start", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const tagStart = deferred<StartTagEditResult>();
    const { api, switchActiveTab, user } = await renderTagSwitchHarness({
      appState: makeState(),
      api: {
        startTagEdit: vi.fn(() => tagStart.promise),
      },
    });
    process.on("unhandledRejection", onUnhandled);
    try {
      await selectManifest(user);

      const dialog = await openTagsDialog(user);
      await editTags(user, dialog);
      await submitTags(user, dialog);

      await expectStageTagEditStarted(api);
      await switchActiveTab();
      await act(async () => {
        tagStart.reject(new Error("Tag queue unavailable."));
        await tagStart.promise.catch(() => undefined);
      });

      await expectStaleTagSelectionStatus();
      expect(screen.queryByText("Tag edit start failed: Tag queue unavailable.")).toBeNull();
      expectTagsDialogClosed();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
