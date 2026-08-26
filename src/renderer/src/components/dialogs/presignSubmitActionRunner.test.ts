import { describe, expect, it, vi } from "vitest";
import {
  DEFAULT_PRESIGN_SECONDS,
  MAX_SIGV4_PRESIGN_SECONDS,
} from "../../../../shared/constants.js";
import type { BrowseTabState, ConnectionId, NormalizedError } from "../../../../shared/types.js";
import {
  activeTab,
  connectionId,
  presignDialog,
  presignResult,
  source,
} from "./objectDetailSubmitStateTestHelpers.js";
import { applyPresignSubmitResult } from "./objectDetailSubmitState.js";
import { createPresignHarness, type Presign } from "./presignSubmitActionRunnerTestHelpers.js";

const staleStatus = "Presign selection changed. Select the object again to create a presigned URL.";

const normalizedError: NormalizedError = {
  category: "session-expired",
  title: "Session expired",
  message: "The session token is expired.",
  hint: "Refresh credentials and try again.",
};

function switchingActiveTab(): () => BrowseTabState | undefined {
  return vi
    .fn<() => BrowseTabState | undefined>()
    .mockReturnValueOnce(activeTab())
    .mockReturnValue(activeTab({ connectionId: "other-connection" as ConnectionId }));
}

describe("presignSubmitActionRunner", () => {
  it("ignores non-presign dialogs", async () => {
    const harness = createPresignHarness({ dialog: { kind: "none" } });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).not.toHaveBeenCalled();
    expect(harness.setDialog).not.toHaveBeenCalled();
    expect(harness.setObjectPage).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
  });

  it("closes stale presign dialogs before generating URLs", async () => {
    const harness = createPresignHarness({
      latestActiveTab: () => activeTab({ prefix: "archive/" }),
    });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).not.toHaveBeenCalled();
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(staleStatus);
  });

  it.each([
    {
      name: "applying late results",
      presign: vi.fn<Presign>(async () => presignResult()),
    },
    {
      name: "surfacing rejected generation failures",
      presign: vi.fn<Presign>(async () => {
        throw new Error("Signer unavailable.");
      }),
    },
  ])("closes stale presign dialogs instead of $name", async ({ presign }) => {
    const latestActiveTab = switchingActiveTab();
    const harness = createPresignHarness({ api: { presign }, latestActiveTab });

    await harness.actions.confirmPresign();

    expect(harness.api.presign).toHaveBeenCalledOnce();
    expect(latestActiveTab).toHaveBeenCalledTimes(2);
    expect(harness.dialog).toEqual({ kind: "none" });
    expect(harness.page.status).toBe(staleStatus);
  });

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
      requestRevision: expect.any(Number),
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

  it.each([
    {
      name: "normalized",
      dialog: presignDialog({ expires: 0 }),
      error: normalizedError,
      status: "The session token is expired.",
    },
    {
      name: "error",
      dialog: presignDialog(),
      error: new Error("Signer unavailable."),
      status: "Signer unavailable.",
    },
    {
      name: "non-error",
      dialog: presignDialog(),
      error: "signer closed unexpectedly",
      status: "Presigned URL generation failed.",
    },
  ])(
    "keeps the entered expiry and surfaces $name presign failure copy",
    async ({ dialog, error, status }) => {
      const harness = createPresignHarness({
        api: {
          presign: vi.fn<Presign>(async () => {
            throw error;
          }),
        },
        dialog,
      });

      await harness.actions.confirmPresign();

      expect(harness.dialog).toEqual({
        ...harness.initialDialog,
        error: status,
        requestRevision: expect.any(Number),
      });
      expect(harness.page.status).toBe(status);
    },
  );

  it.each([
    { name: "expiry", change: { expires: 901 } },
    { name: "filename", change: { filename: "other.json" } },
  ])("does not apply a late result after the $name identity changes", async ({ change }) => {
    const pending = Promise.withResolvers<ReturnType<typeof presignResult>>();
    const harness = createPresignHarness({
      api: { presign: vi.fn<Presign>(() => pending.promise) },
      dialog: presignDialog({ result: presignResult() }),
    });

    const submission = harness.actions.confirmPresign();
    expect(harness.dialog).toMatchObject({ result: undefined });
    const changedDialog = { ...harness.dialog, ...change };
    harness.setDialog(changedDialog);
    pending.resolve(presignResult());
    await submission;

    expect(harness.dialog).toEqual(changedDialog);
  });

  it("does not surface a late failure after the request identity changes", async () => {
    const pending = Promise.withResolvers<ReturnType<typeof presignResult>>();
    const harness = createPresignHarness({
      api: { presign: vi.fn<Presign>(() => pending.promise) },
    });

    const submission = harness.actions.confirmPresign();
    harness.setDialog((current) =>
      current.kind === "presign" ? { ...current, filename: "other.json" } : current,
    );
    pending.reject(new Error("Signer unavailable."));
    await submission;

    expect(harness.dialog).toMatchObject({ error: undefined });
    expect(harness.page.status).toBe("Ready.");
  });

  it("leaves non-matching presign dialogs untouched when results arrive", () => {
    const other = presignDialog({ key: "docs/other.json" });

    expect(
      applyPresignSubmitResult(
        other,
        {
          source,
          key: "docs/report.json",
          expires: 120,
          filename: "report.json",
          requestRevision: 1,
        },
        presignResult(),
      ),
    ).toBe(other);
  });
});
