import { describe, expect, it } from "vitest";
import type {
	ConnectionId,
	OperationId,
	OperationReport,
	OperationStatus,
	TransferId,
	TransferItem,
	TransferStatus,
} from "../../../../../shared/types.js";
import { buildOperationReportItemModel, buildTransferItemModel } from "./transferDrawerItemModel.js";

describe("transfer drawer operation report item model", () => {
	it("builds retryable operation report action labels and detail rows", () => {
		expect(buildOperationReportItemModel(report())).toMatchObject({
			cancelAction: undefined,
			details: [
				{
					hint: "Check that the credentials allow s3:DeleteObject.",
					key: "operation-1:old/source.txt:new/source.txt",
					statusLabel: "Failed",
					message: "Copied destination, but original delete failed.",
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
			metadata: "1 item · 1 failed · Updated 2026-06-21 00:00:01 UTC",
			summary: undefined,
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

	it("orders failed results before canceled or skipped and keeps stored order intact", () => {
		const details = [
			{ key: "success-1", status: "succeeded" as const, message: "Done." },
			{ key: "skipped-1", status: "skipped" as const, message: "Skipped." },
			{ key: "failed-1", status: "failed" as const, message: "Failed." },
			{ key: "canceled-1", status: "canceled" as const, message: "Canceled." },
			{ key: "failed-2", status: "failed" as const, message: "Failed again." },
			{ key: "success-2", status: "succeeded" as const, message: "Done again." },
		];

		const model = buildOperationReportItemModel(report({ details, itemCount: details.length }));

		expect(model.details.map((detail) => detail.targetLabel)).toEqual([
			"failed-1",
			"failed-2",
			"skipped-1",
			"canceled-1",
			"success-1",
			"success-2",
		]);
		expect(details.map((detail) => detail.key)).toEqual([
			"success-1",
			"skipped-1",
			"failed-1",
			"canceled-1",
			"failed-2",
			"success-2",
		]);
	});

	it.each([
		{ kind: "upload" as const, status: "queued" as const, summary: "Upload queued." },
		{ kind: "tag-edit" as const, status: "queued" as const, summary: "Tag edit queued." },
		{ kind: "delete" as const, status: "canceling" as const, summary: "Cancel requested." },
		{
			kind: "delete" as const,
			status: "canceled" as const,
			summary: "delete canceled: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
		},
		{
			kind: "download" as const,
			status: "failed" as const,
			summary: "download finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
		},
	])("omits terse $status $kind summaries that repeat report metadata", (patch) => {
		expect(buildOperationReportItemModel(report(patch)).summary).toBeUndefined();
	});

	it("retains stage-specific failure summaries", () => {
		expect(
			buildOperationReportItemModel(report({ kind: "delete", status: "failed", summary: "Prefix listing failed." }))
				.summary,
		).toBe("Prefix listing failed.");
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
					message: "Downloaded.",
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
	it("builds succeeded download destination actions with an escaped target", () => {
		expect(
			buildTransferItemModel(
				transfer({
					destination: "/tmp/default-downloads/manifest.json",
					key: " manifest\n\u202e.json ",
					status: "succeeded",
				}),
				"AWS backup",
			),
		).toMatchObject({
			cancelAction: undefined,
			keyLabel: "\\u0020manifest\\n\\u202e.json\\u0020",
			localActions: [
				{
					ariaLabel:
						"Open downloaded file for s3://example-backups/\\u0020manifest\\n\\u202e.json\\u0020 from AWS backup",
					destination: "/tmp/default-downloads/manifest.json",
					kind: "open",
					label: "Open",
				},
				{
					ariaLabel:
						"Reveal downloaded file for s3://example-backups/\\u0020manifest\\n\\u202e.json\\u0020 from AWS backup in folder",
					destination: "/tmp/default-downloads/manifest.json",
					kind: "reveal",
					label: "Reveal in folder",
				},
				{
					ariaLabel:
						"Copy local path for downloaded file s3://example-backups/\\u0020manifest\\n\\u202e.json\\u0020 from AWS backup",
					destination: "/tmp/default-downloads/manifest.json",
					kind: "copy",
					label: "Copy local path",
				},
			],
			moreActionsLabel:
				"More actions for downloaded file s3://example-backups/\\u0020manifest\\n\\u202e.json\\u0020 from AWS backup",
			retryAction: undefined,
			statusLabel: "Succeeded",
			statusVariant: "outline",
		});
	});

	it("builds target-specific actions and concise transfer summaries", () => {
		expect(
			buildTransferItemModel(
				transfer({ bytesDone: 12, bytesTotal: undefined, kind: "upload", message: "" }),
				"AWS backup",
			),
		).toMatchObject({
			cancelAction: {
				ariaLabel: "Cancel upload of s3://example-backups/manifest.json to AWS backup",
				pendingLabel: "Canceling upload of s3://example-backups/manifest.json to AWS backup",
			},
			localActions: [],
			retryAction: undefined,
			summary: "Upload · example-backups · 12 B uploaded",
		});
		expect(
			buildTransferItemModel(
				transfer({ attempts: 2, key: "failed.bin", message: "Network dropped.", status: "failed" }),
			),
		).toMatchObject({
			retryAction: {
				ariaLabel: "Retry download of s3://example-backups/failed.bin",
				pendingLabel: "Retrying download of s3://example-backups/failed.bin",
			},
			summary: "Download · example-backups · 3.40 KiB of 3.40 KiB · Attempt 2 · Network dropped.",
		});
		expect(buildTransferItemModel(transfer({ message: "Queued.", status: "queued" })).summary).toBe(
			"Download · example-backups · 3.40 KiB of 3.40 KiB",
		);
		expect(buildTransferItemModel(transfer({ attempts: 2, message: "Retry queued.", status: "queued" })).summary).toBe(
			"Download · example-backups · 3.40 KiB of 3.40 KiB · Attempt 2",
		);
	});

	it.each<{ status: TransferStatus; cancel: boolean; retry: boolean }>([
		{ status: "queued", cancel: true, retry: false },
		{ status: "running", cancel: true, retry: false },
		{ status: "canceling", cancel: false, retry: false },
		{ status: "failed", cancel: false, retry: true },
		{ status: "succeeded", cancel: false, retry: false },
		{ status: "canceled", cancel: false, retry: true },
		{ status: "skipped", cancel: false, retry: false },
	])("builds transfer cancel and retry visibility for $status", ({ cancel, retry, status }) => {
		for (const kind of ["download", "upload"] as const) {
			const model = buildTransferItemModel(transfer({ kind, status }));

			expect(Boolean(model.cancelAction)).toBe(cancel);
			expect(Boolean(model.retryAction)).toBe(retry);
		}
	});

	it("limits local actions to succeeded downloads with a destination", () => {
		expect(
			buildTransferItemModel(
				transfer({
					destination: "/tmp/default-downloads/manifest.json",
					kind: "upload",
					status: "succeeded",
				}),
			).localActions,
		).toEqual([]);
		expect(buildTransferItemModel(transfer({ destination: undefined, status: "succeeded" })).localActions).toEqual([]);
		expect(
			buildTransferItemModel(transfer({ destination: "/tmp/default-downloads/manifest.json", status: "failed" }))
				.localActions,
		).toEqual([]);
		expect(
			buildTransferItemModel(transfer({ destination: "/tmp/default-downloads/manifest.json", status: "running" }))
				.localActions,
		).toEqual([]);
	});
});

const connectionId = "connection-1" as ConnectionId;

function transfer(patch: Partial<TransferItem> = {}): TransferItem {
	return {
		attempts: 0,
		bucket: "example-backups",
		bytesDone: 3481,
		bytesTotal: 3481,
		connectionId,
		id: "transfer-1" as TransferId,
		key: "manifest.json",
		kind: "download",
		message: "Queued.",
		operationId: "operation-1" as OperationId,
		status: "queued",
		...patch,
	};
}

function report(patch: Partial<OperationReport> = {}): OperationReport {
	return {
		canceled: 0,
		createdAt: "2026-06-21T00:00:00.000Z",
		details: [
			{
				error: {
					category: "access-denied",
					hint: "Check that the credentials allow s3:DeleteObject.",
					message: "The provider denied delete.",
					title: "Permission denied",
				},
				key: "old/source.txt",
				message: "Copied destination, but original delete failed.",
				status: "failed",
				targetKey: "new/source.txt",
			},
		],
		failed: 1,
		id: "operation-1" as OperationId,
		itemCount: 1,
		kind: "rename",
		retryable: true,
		status: "failed",
		succeeded: 0,
		summary: "rename finished: 0 succeeded, 1 failed, 0 canceled, 0 skipped.",
		updatedAt: "2026-06-21T00:00:01.000Z",
		...patch,
	};
}
