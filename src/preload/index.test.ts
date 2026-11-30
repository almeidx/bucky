/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { E2E_BOOT_RELEASE_CHANNEL } from "../shared/constants.js";
import { IPC_INVOKE } from "../shared/ipc.js";
import type { NormalizedError } from "../shared/types.js";
import type { BuckyApi } from "./api.js";
import {
	e2eMock,
	electronMock,
	emitPreloadEvent,
	loadPreloadApi,
	nextTick,
	resetPreloadTestHarness,
	restorePreloadTestEnvironment,
} from "./indexTestHarness.js";

const listPrefixRequest = { prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0];

describe("preload bridge", () => {
	beforeEach(() => {
		resetPreloadTestHarness();
	});

	afterEach(() => {
		restorePreloadTestEnvironment();
	});

	it("exposes the IPC-backed API through context isolation", async () => {
		const api = await loadPreloadApi();

		expect(e2eMock.createE2eMockApi).not.toHaveBeenCalled();
		expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledExactlyOnceWith("bucky", api);
		expect(Object.keys(api).toSorted()).toEqual(
			[
				...Object.keys(IPC_INVOKE),
				"droppedFilePaths",
				"setNativeMenuState",
				"onTransfersChanged",
				"onReportsChanged",
				"onSnapshotChanged",
				"onNativeMenuCommand",
			].toSorted(),
		);
	});

	it.each(Object.entries(IPC_INVOKE))(
		"%s invokes its contract channel with the caller's arguments",
		async (method, { channel, normalized }) => {
			const api = await loadPreloadApi();
			const result = { from: channel };
			electronMock.ipcRenderer.invoke.mockResolvedValueOnce(normalized ? { ok: true, value: result } : result);
			const invoke = api[method as keyof typeof IPC_INVOKE] as (...args: unknown[]) => Promise<unknown>;

			await expect(invoke("first", { second: true })).resolves.toBe(result);

			expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledExactlyOnceWith(channel, "first", { second: true });
		},
	);

	it("resolves dropped files locally and sends native menu state one-way", async () => {
		const api = await loadPreloadApi();

		await expect(api.droppedFilePaths([new File(["x"], "object.txt")])).resolves.toEqual([
			{ path: "/tmp/uploads/object.txt", kind: "file" },
		]);
		const menuState = { ready: true } as Parameters<BuckyApi["setNativeMenuState"]>[0];
		api.setNativeMenuState(menuState);

		expect(electronMock.webUtils.getPathForFile).toHaveBeenCalledWith(expect.any(File));
		expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith("menu:state", menuState);
		expect(electronMock.ipcRenderer.invoke).not.toHaveBeenCalled();
	});

	it("uses the E2E mock API only when explicitly enabled under test", async () => {
		process.env.BUCKY_E2E_MOCK = "1";
		const api = await loadPreloadApi();

		expect(e2eMock.createE2eMockApi).toHaveBeenCalledOnce();
		expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledWith("bucky", api);
		expect(electronMock.ipcRenderer.invoke).not.toHaveBeenCalled();
		expect(electronMock.ipcRenderer.once).not.toHaveBeenCalled();
		const menuState = { ready: true } as Parameters<BuckyApi["setNativeMenuState"]>[0];
		api.setNativeMenuState(menuState);
		expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith("menu:state", menuState);
	});

	it("holds the E2E snapshot behind a one-shot Electron release signal", async () => {
		process.env.BUCKY_E2E_MOCK = "1";
		process.env.BUCKY_E2E_HOLD_BOOT = "1";

		await loadPreloadApi();

		expect(electronMock.ipcRenderer.once).toHaveBeenCalledWith(E2E_BOOT_RELEASE_CHANNEL, expect.any(Function));
		expect(e2eMock.createE2eMockApi.mock.calls[0]?.[0]).toBeInstanceOf(Promise);
	});

	describe("main-process events", () => {
		it("forwards main-process events and unsubscribes renderer listeners", async () => {
			const api = await loadPreloadApi();
			const transferPayload = [{ id: "transfer-1" }];
			const reportPayload = [{ id: "operation-1" }];
			const transferCallback = vi.fn();
			const reportCallback = vi.fn();
			const menuCallback = vi.fn();

			const unsubscribeTransfers = api.onTransfersChanged(transferCallback);
			const unsubscribeReports = api.onReportsChanged(reportCallback);
			const unsubscribeMenu = api.onNativeMenuCommand(menuCallback);

			await emitPreloadEvent("transfers:changed", transferPayload);
			await emitPreloadEvent("reports:changed", reportPayload);
			await emitPreloadEvent("menu:command", "refresh");
			unsubscribeTransfers();
			unsubscribeReports();
			unsubscribeMenu();
			await emitPreloadEvent("transfers:changed", [{ id: "transfer-2" }]);
			await emitPreloadEvent("reports:changed", [{ id: "operation-2" }]);
			await emitPreloadEvent("menu:command", "new-tab");

			expect(transferCallback).toHaveBeenCalledOnce();
			expect(transferCallback).toHaveBeenCalledWith(transferPayload);
			expect(reportCallback).toHaveBeenCalledOnce();
			expect(reportCallback).toHaveBeenCalledWith(reportPayload);
			expect(menuCallback).toHaveBeenCalledOnce();
			expect(menuCallback).toHaveBeenCalledWith("refresh");
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("transfers:changed", expect.any(Function));
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("reports:changed", expect.any(Function));
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("menu:command", expect.any(Function));
		});

		it("refreshes snapshots for config, state, and diagnostics events", async () => {
			const api = await loadPreloadApi();
			const snapshot = { state: { tabs: [] } };
			electronMock.ipcRenderer.invoke.mockResolvedValue(snapshot);
			const callback = vi.fn();

			const unsubscribe = api.onSnapshotChanged(callback);

			await emitPreloadEvent("config:changed", {});
			await emitPreloadEvent("state:changed", {});
			await emitPreloadEvent("diagnostics:changed", {});
			unsubscribe();

			expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledTimes(3);
			expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("snapshot");
			expect(callback).toHaveBeenCalledTimes(3);
			expect(callback).toHaveBeenCalledWith(snapshot);
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("config:changed", expect.any(Function));
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("state:changed", expect.any(Function));
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("diagnostics:changed", expect.any(Function));
		});

		it("contains failed snapshot refreshes from main-process events", async () => {
			const api = await loadPreloadApi();
			const callback = vi.fn();
			const unhandled: unknown[] = [];
			const onUnhandled = (reason: unknown): void => {
				unhandled.push(reason);
			};
			electronMock.ipcRenderer.invoke.mockRejectedValueOnce(new Error("snapshot unavailable"));
			process.on("unhandledRejection", onUnhandled);
			try {
				api.onSnapshotChanged(callback);

				await emitPreloadEvent("config:changed", {});
				await nextTick();

				expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledWith("snapshot");
				expect(callback).not.toHaveBeenCalled();
				expect(unhandled).toEqual([]);
			} finally {
				process.off("unhandledRejection", onUnhandled);
			}
		});

		it("does not deliver in-flight snapshot refreshes after unsubscribe", async () => {
			const api = await loadPreloadApi();
			const callback = vi.fn();
			const snapshot = { state: { tabs: [] } };
			const snapshotRefresh = Promise.withResolvers<unknown>();
			electronMock.ipcRenderer.invoke.mockReturnValueOnce(snapshotRefresh.promise);

			const unsubscribe = api.onSnapshotChanged(callback);
			await emitPreloadEvent("state:changed", {});
			unsubscribe();
			snapshotRefresh.resolve(snapshot);
			await nextTick();

			expect(callback).not.toHaveBeenCalled();
			expect(electronMock.ipcRenderer.off).toHaveBeenCalledWith("state:changed", expect.any(Function));
		});
	});

	describe("IPC errors", () => {
		it("rethrows structured normalized IPC results without rejecting Electron IPC", async () => {
			const api = await loadPreloadApi();
			const normalized: NormalizedError = {
				category: "network",
				title: "Network error",
				message: "Provider offline.",
				hint: "Check the endpoint and network connection.",
			};
			electronMock.ipcRenderer.invoke.mockResolvedValueOnce({ ok: false, error: normalized });

			await expect(api.listPrefix(listPrefixRequest)).rejects.toEqual(normalized);
		});

		it("unwraps successful structured IPC results", async () => {
			const api = await loadPreloadApi();
			const result = { bucket: "bucket", prefix: "", rows: [] };
			electronMock.ipcRenderer.invoke.mockResolvedValueOnce({ ok: true, value: result });

			await expect(api.listPrefix(listPrefixRequest)).resolves.toEqual(result);
		});

		it.each([
			{ name: "Error rejections", rejection: new Error("plain failure") },
			{ name: "primitive rejections", rejection: "plain failure" },
		])("passes $name through unchanged on normalized and plain channels", async ({ rejection }) => {
			const api = await loadPreloadApi();
			electronMock.ipcRenderer.invoke.mockRejectedValue(rejection);

			await expect(api.listPrefix(listPrefixRequest)).rejects.toBe(rejection);
			await expect(api.snapshot()).rejects.toBe(rejection);
		});
	});
});
