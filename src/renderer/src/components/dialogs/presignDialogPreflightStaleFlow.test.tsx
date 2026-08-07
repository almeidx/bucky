/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  chooseInspectorAction,
  connectionId,
  deferred,
  installAppTestHooks,
  makeManifestDetails,
} from "../../test/appTestHarness.js";
import {
  expectStalePresignDialogClosed,
  renderPresignStaleHarness,
} from "./presignDialogGuardFlowTestHelpers.js";

describe("presign dialog preflight stale flow", () => {
  installAppTestHooks();

  it("does not open presign after active tab changes during detail preflight", async () => {
    const detailsResult = deferred<Awaited<ReturnType<BuckyApi["headObject"]>>>();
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
});
