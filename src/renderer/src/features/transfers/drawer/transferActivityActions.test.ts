/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { NormalizedError, OperationId, TransferId } from "../../../../../shared/types.js";
import { getObjectPage, setObjectPage, type ObjectPageState } from "../../../state/objectPageStore.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	cancelOperation,
	cancelTransfer,
	copyTransferLocalPath,
	openTransferLocalPath,
	retryOperation,
	retryTransfer,
	revealTransferLocalPath,
	transferActivityActionFailedStatus,
	usePendingTransferActionKeys,
} from "./transferActivityActions.js";

type WriteText = Clipboard["writeText"];

const transferId = "transfer-1" as TransferId;
const operationId = "operation-1" as OperationId;

describe("transfer activity actions", () => {
	it("dispatches local path copy, open, and reveal actions", async () => {
		const { api, page, writeText } = seed();

		await Promise.all([
			copyTransferLocalPath(transferId, "/tmp/downloads/manifest.json"),
			openTransferLocalPath(transferId, "/tmp/downloads/manifest.json"),
			revealTransferLocalPath(transferId, "/tmp/downloads/manifest.json"),
		]);

		expect(writeText).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
		expect(api.openPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
		expect(api.revealPath).toHaveBeenCalledWith("/tmp/downloads/manifest.json");
		expect(getObjectPage()).toBe(page);
	});

	it("dispatches transfer and operation cancel/retry actions", async () => {
		const { api, page } = seed();

		await Promise.all([
			cancelTransfer(transferId),
			retryTransfer(transferId),
			cancelOperation(operationId),
			retryOperation(operationId),
		]);

		expect(api.cancelTransfer).toHaveBeenCalledWith(transferId);
		expect(api.retryTransfer).toHaveBeenCalledWith(transferId);
		expect(api.cancelOperation).toHaveBeenCalledWith(operationId);
		expect(api.retryOperation).toHaveBeenCalledWith(operationId);
		expect(getObjectPage()).toBe(page);
	});

	it.each([
		{
			action: "local path",
			options: () => ({
				writeText: vi.fn<WriteText>(async () => {
					throw new Error("Clipboard denied.");
				}),
			}),
			dispatch: () => copyTransferLocalPath(transferId, "/tmp/downloads/manifest.json"),
			status: "Copy local path failed: Clipboard denied.",
		},
		{
			action: "transfer",
			options: () => ({
				api: {
					cancelTransfer: vi.fn<BuckyApi["cancelTransfer"]>(async () => {
						throw new Error("Cancel expired.");
					}),
				},
			}),
			dispatch: () => cancelTransfer(transferId),
			status: "Cancel transfer failed: Cancel expired.",
		},
	])("reports $action failures without changing the current object page", async ({ options, dispatch, status }) => {
		const { page } = seed(options());
		const errorToast = spyOnToast("error");

		await dispatch();

		expect(errorToast).toHaveBeenCalledWith(status);
		expect(getObjectPage()).toBe(page);
	});

	it("reports a transfer failure under the label its caller supplies", async () => {
		seed({
			api: {
				retryTransfer: vi.fn<BuckyApi["retryTransfer"]>(async () => {
					throw new Error("Partial file missing.");
				}),
			},
		});
		const errorToast = spyOnToast("error");

		await retryTransfer(transferId, "Retry download of manifest.json");

		expect(errorToast).toHaveBeenCalledWith("Retry download of manifest.json failed: Partial file missing.");
	});

	it("returns operation failures and mirrors them in the object-page status", async () => {
		seed({
			api: {
				retryOperation: vi.fn<BuckyApi["retryOperation"]>(async () => {
					throw new Error("Retry context expired.");
				}),
			},
		});

		await expect(retryOperation(operationId)).resolves.toEqual({
			failure: "Retry operation failed: Retry context expired.",
		});

		expect(getObjectPage()).toEqual({
			...objectPage(),
			status: "Retry operation failed: Retry context expired.",
		});
	});

	it("ignores duplicate remote actions while the first request is pending", async () => {
		const pending = Promise.withResolvers<void>();
		const { api } = seed({
			api: {
				cancelTransfer: vi
					.fn<BuckyApi["cancelTransfer"]>()
					.mockImplementationOnce(() => pending.promise)
					.mockResolvedValue(undefined),
			},
		});
		const pendingKeys = renderHook(() => usePendingTransferActionKeys()).result;

		let firstCancel: Promise<void> | undefined;
		let duplicateCancel: Promise<void> | undefined;
		act(() => {
			firstCancel = cancelTransfer(transferId);
			duplicateCancel = cancelTransfer(transferId);
		});

		expect(api.cancelTransfer).toHaveBeenCalledOnce();
		expect(pendingKeys.current).toContain(`transfer:${transferId}:cancel`);

		pending.resolve();
		await act(async () => {
			await Promise.all([firstCancel, duplicateCancel]);
			await cancelTransfer(transferId);
		});

		expect(api.cancelTransfer).toHaveBeenCalledTimes(2);
		expect(pendingKeys.current.size).toBe(0);
	});

	it("confirms copy success without announcing open or reveal success", async () => {
		seed();
		const successToast = spyOnToast("success");

		await copyTransferLocalPath(transferId, "/tmp/downloads/manifest.json");
		await openTransferLocalPath(transferId, "/tmp/downloads/manifest.json");
		await revealTransferLocalPath(transferId, "/tmp/downloads/manifest.json");

		expect(successToast).toHaveBeenCalledOnce();
		expect(successToast).toHaveBeenCalledWith("Local path copied");
	});
});

describe("transferActivityActionFailedStatus", () => {
	it("builds failure statuses for local path actions", () => {
		expect(transferActivityActionFailedStatus("Copy local path", new Error("Clipboard denied."))).toBe(
			"Copy local path failed: Clipboard denied.",
		);
		expect(transferActivityActionFailedStatus("Open local path", "Portal denied local file access.")).toBe(
			"Open local path failed: Portal denied local file access.",
		);
		expect(transferActivityActionFailedStatus("Reveal local path", normalizedError("Portal request failed."))).toBe(
			"Reveal local path failed: Portal request failed.",
		);
	});

	it("builds failure statuses for transfer and operation actions", () => {
		expect(transferActivityActionFailedStatus("Cancel transfer", new Error("Cancel expired."))).toBe(
			"Cancel transfer failed: Cancel expired.",
		);
		expect(transferActivityActionFailedStatus("Retry transfer", new Error("Partial file missing."))).toBe(
			"Retry transfer failed: Partial file missing.",
		);
		expect(transferActivityActionFailedStatus("Cancel operation", new Error("Rejected."))).toBe(
			"Cancel operation failed: Rejected.",
		);
		expect(transferActivityActionFailedStatus("Retry operation", undefined)).toBe(
			"Retry operation failed: Action failed.",
		);
	});
});

function seed(options: { api?: Partial<BuckyApi>; writeText?: WriteText } = {}) {
	const writeText = options.writeText ?? vi.fn<WriteText>(async () => undefined);
	Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
	setObjectPage(objectPage());
	return { api: installMockApi(undefined, options.api), page: getObjectPage(), writeText };
}

function spyOnToast(method: "error" | "success") {
	const spy = vi.spyOn(toast, method);
	onTestFinished(() => spy.mockRestore());
	return spy;
}

function normalizedError(message: string): NormalizedError {
	return {
		category: "network",
		hint: "Check the local runtime integration.",
		message,
		title: "Transfer action failed",
	};
}

function objectPage(): ObjectPageState {
	return {
		rows: [
			{
				id: "object:manifest.json",
				type: "object",
				key: "manifest.json",
				displayName: "manifest.json",
			},
		],
		isTruncated: false,
		loading: false,
		status: "Loaded manifest.",
		fullyLoaded: true,
	};
}
