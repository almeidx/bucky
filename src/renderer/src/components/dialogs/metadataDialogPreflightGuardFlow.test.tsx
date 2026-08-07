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
  expectMetadataDialogClosed,
  expectStaleMetadataSelectionStatus,
  renderMetadataSwitchHarness,
  startPendingMetadataPreflight,
  type HeadObjectResult,
} from "./metadataDialogGuardFlowTestHelpers.js";

describe("metadata dialog preflight guard flow", () => {
  installAppTestHooks();

  it("keeps metadata rewrite closed when the detail refresh fails", async () => {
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

    await chooseInspectorAction(user, "Rewrite metadata");

    expect(
      within(await screen.findByRole("alert")).getByText("The provider denied head object."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Metadata Rewrite" })).not.toBeInTheDocument();
    expectMetadataDialogClosed();
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });

  it("does not open metadata rewrites after active tab changes during detail preflight", async () => {
    const detailsResult = deferred<HeadObjectResult>();
    const { api, switchActiveTab, user } = await renderMetadataSwitchHarness({
      appState: makeState(),
    });

    await startPendingMetadataPreflight({ api, detailsResult, user });
    await switchActiveTab();
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    await expectStaleMetadataSelectionStatus();
    expectMetadataDialogClosed();
    expect(api.startMetadataRewrite).not.toHaveBeenCalled();
  });
});
