/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  deferred,
  installAppTestHooks,
  makeManifestDetails,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import {
  expectStaleTagSelectionStatus,
  expectTagsDialogClosed,
  renderTagSwitchHarness,
  startPendingTagPreflight,
  type HeadObjectResult,
} from "./tagDialogGuardFlowTestHelpers.js";

describe("tag dialog preflight guard flow", () => {
  installAppTestHooks();

  it("keeps tag edits closed when the detail refresh fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);

    await chooseInspectorAction(user, "Edit tags");

    expect(
      within(await screen.findByRole("alert")).getByText("The provider denied head object."),
    ).toBeInTheDocument();
    expectTagsDialogClosed();
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });

  it("does not open tag edits after active tab changes during detail preflight", async () => {
    const detailsResult = deferred<HeadObjectResult>();
    const { api, switchActiveTab, user } = await renderTagSwitchHarness({
      appState: makeState(),
    });

    await startPendingTagPreflight({ api, detailsResult, user });
    await switchActiveTab();
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    await expectStaleTagSelectionStatus();
    expectTagsDialogClosed();
    expect(api.startTagEdit).not.toHaveBeenCalled();
  });
});
