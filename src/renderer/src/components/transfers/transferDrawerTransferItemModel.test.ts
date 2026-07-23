import { describe, expect, it } from "vitest";
import type { TransferStatus } from "../../../../shared/types.js";
import { buildTransferItemModel } from "./transferDrawerTransferItemModel.js";
import { transfer } from "./transferDrawerItemModelTestFixtures.js";

describe("transfer drawer transfer item model", () => {
  it("builds succeeded transfer destination actions", () => {
    expect(
      buildTransferItemModel(
        transfer({
          destination: "/tmp/default-downloads/manifest.json",
          key: "manifest.json",
          status: "succeeded",
        }),
      ),
    ).toMatchObject({
      cancelAction: undefined,
      keyLabel: "manifest.json",
      localActions: [
        {
          ariaLabel: "Reveal manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          kind: "reveal",
          label: "Reveal",
        },
        {
          ariaLabel: "Open manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          kind: "open",
          label: "Open",
        },
        {
          ariaLabel: "Copy local path for manifest.json",
          destination: "/tmp/default-downloads/manifest.json",
          kind: "copy",
          label: "Copy",
        },
      ],
      retryAction: undefined,
      statusLabel: "Succeeded",
      statusVariant: "default",
    });
  });

  it("builds transfer cancel, retry, and no-message summaries", () => {
    expect(
      buildTransferItemModel(
        transfer({ bytesDone: 12, bytesTotal: undefined, kind: "upload", message: "" }),
      ),
    ).toMatchObject({
      cancelAction: { ariaLabel: "Cancel transfer manifest.json" },
      localActions: [],
      retryAction: undefined,
      summary: "Queued · 12 B uploaded",
    });
    expect(
      buildTransferItemModel(transfer({ key: "failed.bin", status: "failed" })).retryAction,
    ).toEqual({
      ariaLabel: "Retry failed.bin",
    });
  });

  it("builds transfer cancel and retry visibility by status", () => {
    const cases: Array<{
      status: TransferStatus;
      cancel: boolean;
      retry: boolean;
    }> = [
      { status: "queued", cancel: true, retry: false },
      { status: "running", cancel: true, retry: false },
      { status: "failed", cancel: false, retry: true },
      { status: "succeeded", cancel: false, retry: false },
      { status: "canceled", cancel: false, retry: false },
    ];

    for (const { cancel, retry, status } of cases) {
      const model = buildTransferItemModel(transfer({ status }));

      expect(Boolean(model.cancelAction)).toBe(cancel);
      expect(Boolean(model.retryAction)).toBe(retry);
    }
  });

  it("omits local actions without both success and a destination", () => {
    expect(
      buildTransferItemModel(transfer({ destination: undefined, status: "succeeded" }))
        .localActions,
    ).toEqual([]);
    expect(
      buildTransferItemModel(
        transfer({ destination: "/tmp/default-downloads/manifest.json", status: "failed" }),
      ).localActions,
    ).toEqual([]);
    expect(
      buildTransferItemModel(
        transfer({ destination: "/tmp/default-downloads/manifest.json", status: "running" }),
      ).localActions,
    ).toEqual([]);
  });
});
