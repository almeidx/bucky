/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import { deferred, installAppTestHooks } from "../../test/appTestHarness.js";
import {
  expectStalePresignDialogClosed,
  openPresignDialog,
  renderPresignStaleHarness,
} from "./presignDialogGuardFlowTestHelpers.js";

type Presign = Pick<BuckyApi, "presign">["presign"];

describe("presign dialog submit stale flow", () => {
  installAppTestHooks();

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
    const presignResult = deferred<Awaited<ReturnType<BuckyApi["presign"]>>>();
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
