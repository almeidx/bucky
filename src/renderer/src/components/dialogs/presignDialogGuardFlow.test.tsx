/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { NormalizedError } from "../../../../shared/types.js";
import {
  chooseInspectorAction,
  connectionId,
  installAppTestHooks,
  makeManifestDetails,
} from "../../test/appTestHarness.js";
import {
  expectPresignDialogClosed,
  expectStalePresignDialogClosed,
  openPresignDialog,
  renderPresignStaleHarness,
  renderSelectedManifest,
} from "./presignDialogGuardFlowTestHelpers.js";

type Presign = Pick<BuckyApi, "presign">["presign"];

describe("presign dialog guard flow", () => {
  installAppTestHooks();

  it("keeps presign closed when the detail refresh fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const { api, user } = await renderSelectedManifest();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);

    await chooseInspectorAction(user, "Create presigned URL");

    expect(
      within(await screen.findByRole("alert")).getByText("The provider denied head object."),
    ).toBeInTheDocument();
    expectPresignDialogClosed();
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("does not open presign after active tab changes during detail preflight", async () => {
    const detailsResult = Promise.withResolvers<Awaited<ReturnType<BuckyApi["headObject"]>>>();
    const { api, pushSwitchedSnapshot, user, waitForSnapshotListener } =
      await renderPresignStaleHarness();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.presign).mockClear();
    vi.mocked(api.headObject).mockImplementationOnce(() => detailsResult.promise);

    await chooseInspectorAction(user, "Create presigned URL");
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitForSnapshotListener();
    pushSwitchedSnapshot();
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    await expectStalePresignDialogClosed();
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("does not generate presigned URLs from stale dialogs after active tab changes", async () => {
    const { api, pushSwitchedSnapshot, user, waitForSnapshotListener } =
      await renderPresignStaleHarness();

    const dialog = await openPresignDialog(user);
    await user.clear(within(dialog).getByLabelText("Expiration seconds"));
    await user.type(within(dialog).getByLabelText("Expiration seconds"), "900");

    await waitForSnapshotListener();
    pushSwitchedSnapshot();
    await user.click(within(dialog).getByLabelText("Generate presigned URL"));

    await expectStalePresignDialogClosed();
    expect(api.presign).not.toHaveBeenCalled();
  });

  it("does not apply presigned URL results after active tab changes during generation", async () => {
    const presignResult = Promise.withResolvers<Awaited<ReturnType<BuckyApi["presign"]>>>();
    const { api, pushSwitchedSnapshot, user, waitForSnapshotListener } =
      await renderPresignStaleHarness({
        api: {
          presign: vi.fn<Presign>(() => presignResult.promise),
        },
      });

    const dialog = await openPresignDialog(user);
    await user.click(within(dialog).getByLabelText("Generate presigned URL"));

    await waitFor(() => expect(api.presign).toHaveBeenCalled());
    await waitForSnapshotListener();
    pushSwitchedSnapshot();
    await act(async () => {
      presignResult.resolve({
        url: "https://signed.example.test",
        expiresInSeconds: 120,
        warnings: [],
      });
      await presignResult.promise;
    });

    await expectStalePresignDialogClosed();
    expect(screen.queryByLabelText("Presigned URL")).not.toBeInTheDocument();
  });
});
