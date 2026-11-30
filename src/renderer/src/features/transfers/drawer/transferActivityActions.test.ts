/* @vitest-environment happy-dom */
import { act, renderHook } from "@testing-library/react";
import { toast } from "sonner";
import { describe, expect, it, onTestFinished, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { OperationId, TransferId } from "../../../../../shared/types.js";
import { getObjectPage, setObjectPage, type ObjectPageState } from "../../../state/objectPageStore.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	cancelTransfer,
	copyTransferLocalPath,
	openTransferLocalPath,
	pendingTransferRowAction,
	retryOperation,
	retryTransfer,
	revealTransferLocalPath,
	usePendingTransferActionKeys,
} from "./transferActivityActions.js";

type WriteText = Clipboard["writeText"];

const transferId = "transfer-1" as TransferId;
const operationId = "operation-1" as OperationId;

describe("transfer activity actions", () => {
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
			dispatch: () => cancelTransfer(transferId, "Cancel download of manifest.json"),
			status: "Cancel download of manifest.json failed: Cancel expired.",
		},
		{
			action: "transfer retry",
			options: () => ({
				api: {
					retryTransfer: vi.fn<BuckyApi["retryTransfer"]>(async () => {
						throw new Error("Partial file missing.");
					}),
				},
			}),
			dispatch: () => retryTransfer(transferId, "Retry download of manifest.json"),
			status: "Retry download of manifest.json failed: Partial file missing.",
		},
	])("reports $action failures without changing the current object page", async ({ options, dispatch, status }) => {
		const { page } = seed(options());
		const errorToast = spyOnToast("error");

		await dispatch();

		expect(errorToast).toHaveBeenCalledWith(status);
		expect(getObjectPage()).toBe(page);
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
			firstCancel = cancelTransfer(transferId, "Cancel transfer");
			duplicateCancel = cancelTransfer(transferId, "Cancel transfer");
		});

		expect(api.cancelTransfer).toHaveBeenCalledOnce();
		expect(pendingTransferRowAction(transferId, pendingKeys.current)).toBe("cancel");

		pending.resolve();
		await act(async () => {
			await Promise.all([firstCancel, duplicateCancel]);
			await cancelTransfer(transferId, "Cancel transfer");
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
