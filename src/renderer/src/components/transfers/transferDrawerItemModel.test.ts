import { describe, expect, it } from "vitest";
import type { OperationStatus, TransferStatus } from "../../../../shared/types.js";
import { buildOperationReportItemModel } from "./transferDrawerOperationReportItemModel.js";
import { buildTransferItemModel } from "./transferDrawerTransferItemModel.js";
import { report, transfer } from "./transferDrawerItemModelTestFixtures.js";

describe("transfer drawer operation report item model", () => {
  it("builds retryable operation report action labels and detail rows", () => {
    expect(buildOperationReportItemModel(report())).toMatchObject({
      cancelAction: undefined,
      details: [
        {
          hint: "Check that the credentials allow s3:DeleteObject.",
          key: "operation-1:old/source.txt:new/source.txt",
          statusLabel: "Failed",
          statusLine: "Failed · Copied destination, but original delete failed.",
          statusVariant: "destructive",
          targetLabel: "old/source.txt -> new/source.txt",
        },
      ],
      retryAction: {
        ariaLabel: "Retry rename operation",
        title: "Retry failed operation items",
      },
      statusLabel: "Failed",
      statusVariant: "destructive",
      summary: "rename finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
      title: "Rename",
    });
  });

  it("builds cancelable report actions without dropping detail rows", () => {
    const details = Array.from({ length: 10 }, (_, index) => ({
      key: `queued-${index}.txt`,
      status: "succeeded" as const,
      message: "Uploaded.",
    }));

    expect(
      buildOperationReportItemModel(
        report({
          details,
          kind: "upload",
          retryable: false,
          status: "running",
          summary: "upload running.",
        }),
      ),
    ).toMatchObject({
      cancelAction: {
        ariaLabel: "Cancel upload operation",
        title: "Cancel operation",
      },
      details: expect.arrayContaining([
        expect.objectContaining({ targetLabel: "queued-0.txt" }),
        expect.objectContaining({ targetLabel: "queued-9.txt" }),
      ]),
      retryAction: undefined,
      title: "Upload",
    });
    expect(
      buildOperationReportItemModel(
        report({
          details,
          kind: "upload",
          retryable: false,
          status: "running",
          summary: "upload running.",
        }),
      ).details,
    ).toHaveLength(10);
  });

  it.each<{ status: OperationStatus; cancel: boolean; retryable: boolean; retry: boolean }>([
    { status: "queued", cancel: true, retryable: false, retry: false },
    { status: "running", cancel: true, retryable: false, retry: false },
    { status: "canceling", cancel: false, retryable: false, retry: false },
    { status: "succeeded", cancel: false, retryable: false, retry: false },
    { status: "failed", cancel: false, retryable: false, retry: false },
    { status: "failed", cancel: false, retryable: true, retry: true },
  ])(
    "builds operation action visibility for $status (retryable: $retryable)",
    ({ cancel, retry, retryable, status }) => {
      const model = buildOperationReportItemModel(report({ retryable, status }));

      expect(Boolean(model.cancelAction)).toBe(cancel);
      expect(Boolean(model.retryAction)).toBe(retry);
    },
  );

  it("builds detail rows without target keys or hints", () => {
    expect(
      buildOperationReportItemModel(
        report({
          details: [
            {
              key: "manifest.json",
              message: "Downloaded.",
              status: "succeeded",
            },
          ],
          kind: "metadata-rewrite",
          retryable: false,
          status: "succeeded",
          summary: "metadata rewrite finished.",
        }),
      ),
    ).toMatchObject({
      details: [
        {
          hint: undefined,
          key: "operation-1:manifest.json:",
          statusLabel: "Succeeded",
          statusLine: "Succeeded · Downloaded.",
          statusVariant: "default",
          targetLabel: "manifest.json",
        },
      ],
      retryAction: undefined,
      title: "Metadata Rewrite",
    });
  });
});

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

  it.each<{ status: TransferStatus; cancel: boolean; retry: boolean }>([
    { status: "queued", cancel: true, retry: false },
    { status: "running", cancel: true, retry: false },
    { status: "failed", cancel: false, retry: true },
    { status: "succeeded", cancel: false, retry: false },
    { status: "canceled", cancel: false, retry: false },
  ])("builds transfer cancel and retry visibility for $status", ({ cancel, retry, status }) => {
    const model = buildTransferItemModel(transfer({ status }));

    expect(Boolean(model.cancelAction)).toBe(cancel);
    expect(Boolean(model.retryAction)).toBe(retry);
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
