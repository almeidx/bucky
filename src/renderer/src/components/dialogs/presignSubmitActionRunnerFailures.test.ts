import { describe, expect, it, vi } from "vitest";
import type { BrowseTabState, ConnectionId, NormalizedError } from "../../../../shared/types.js";
import { activeTab, presignDialog } from "./objectDetailSubmitStateTestHelpers.js";
import { createPresignHarness, type Presign } from "./presignSubmitActionRunnerTestHelpers.js";

describe("presignSubmitActionRunner failures", () => {
  it("surfaces normalized presign failures and writes back bounded expiry", async () => {
    const error: NormalizedError = {
      category: "session-expired",
      title: "Session expired",
      message: "The session token is expired.",
      hint: "Refresh credentials and try again.",
    };
    const harness = createPresignHarness({
      api: {
        presign: vi.fn<Presign>(async () => {
          throw error;
        }),
      },
      dialog: presignDialog({ expires: 0 }),
    });

    await harness.actions.confirmPresign();

    expect(harness.dialog).toEqual({
      ...harness.initialDialog,
      expires: 1,
      error: "The session token is expired.",
    });
    expect(harness.page.status).toBe("The session token is expired.");
  });

  it("uses safe generic copy for non-error presign failures", async () => {
    const harness = createPresignHarness({
      api: {
        presign: vi.fn<Presign>(async () => {
          throw "signer closed unexpectedly";
        }),
      },
    });

    await harness.actions.confirmPresign();

    expect(harness.page.status).toBe("Presigned URL generation failed.");
  });

  it("closes stale presign dialogs instead of surfacing rejected generation failures", async () => {
    const latestActiveTab = vi
      .fn<() => BrowseTabState | undefined>()
      .mockReturnValueOnce(activeTab())
      .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
    const harness = createPresignHarness({
      api: {
        presign: vi.fn<Presign>(async () => {
          throw new Error("Signer unavailable.");
        }),
      },
      latestActiveTab,
    });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).toHaveBeenCalledOnce();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(
      "Presign selection changed. Select the object again to create a presigned URL.",
    );
  });
});
