import { describe, expect, it } from "vitest";
import type { OperationStatus } from "../../../../shared/types.js";
import { buildOperationReportItemModel } from "./transferDrawerOperationReportItemModel.js";
import { report } from "./transferDrawerItemModelTestFixtures.js";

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

  it("builds operation action visibility from status and retryability", () => {
    const cases: Array<{
      status: OperationStatus;
      cancel: boolean;
      retryable: boolean;
      retry: boolean;
    }> = [
      { status: "queued", cancel: true, retryable: false, retry: false },
      { status: "running", cancel: true, retryable: false, retry: false },
      { status: "canceling", cancel: false, retryable: false, retry: false },
      { status: "succeeded", cancel: false, retryable: false, retry: false },
      { status: "failed", cancel: false, retryable: false, retry: false },
      { status: "failed", cancel: false, retryable: true, retry: true },
    ];

    for (const { cancel, retry, retryable, status } of cases) {
      const model = buildOperationReportItemModel(report({ retryable, status }));

      expect(Boolean(model.cancelAction)).toBe(cancel);
      expect(Boolean(model.retryAction)).toBe(retry);
    }
  });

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
