import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
} from "../../../../shared/constants.js";
import {
  connectionId,
  presignDialog,
  presignResult,
  source,
} from "./objectDetailSubmitStateTestHelpers.js";
import { createPresignHarness, type Presign } from "./presignSubmitActionRunnerTestHelpers.js";

describe("presignSubmitActionRunner submissions", () => {
  it("generates URLs with bounded expiry, omits empty filenames, and keeps the dialog open", async () => {
    const result = presignResult();
    const harness = createPresignHarness({
      api: { presign: vi.fn<Presign>(async () => result) },
      dialog: presignDialog({ expires: MAX_SIGV4_PRESIGN_SECONDS + 120, filename: "" }),
    });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).toHaveBeenCalledWith({
      connectionId,
      bucket: source.bucket,
      key: "docs/report.json",
      expiresInSeconds: MAX_SIGV4_PRESIGN_SECONDS,
      filename: undefined,
    });
    expect(harness.dialog).toEqual({
      ...harness.initialDialog,
      expires: MAX_SIGV4_PRESIGN_SECONDS,
      result,
    });
  });

  it("defaults malformed presign expiry values before submission", async () => {
    const harness = createPresignHarness({ dialog: presignDialog({ expires: Number.NaN }) });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).toHaveBeenCalledWith(
      expect.objectContaining({ expiresInSeconds: DEFAULT_PRESIGN_SECONDS }),
    );
  });
});
