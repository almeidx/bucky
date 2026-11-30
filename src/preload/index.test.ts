/* oxlint-disable vitest/require-mock-type-parameters */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { E2E_BOOT_RELEASE_CHANNEL } from "../shared/constants.js";
import { IPC_INVOKE, type IpcPushChannels } from "../shared/ipc.js";
import type { ConnectionId, NormalizedError } from "../shared/types.js";
import type { BuckyApi } from "./api.js";

const listPrefixRequest = { prefix: "" } as Parameters<BuckyApi["listPrefix"]>[0];

const mocks = vi.hoisted(() => {
	const exposed = new Map<string, unknown>();
	const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
	const defaultInvoke = async (channel: string, ...args: unknown[]): Promise<unknown> => ({
		channel,
		args,
	});
	const defaultPathForFile = (file: File): string => `/tmp/uploads/${file.name}`;
	return {
		defaultInvoke,
		defaultPathForFile,
		electronMock: {
			exposed,
			listeners,
			contextBridge: {
				exposeInMainWorld: vi.fn((name: string, api: unknown) => {
					exposed.set(name, api);
				}),
			},
			ipcRenderer: {
				invoke: vi.fn(defaultInvoke),
				on: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
					const channelListeners = listeners.get(channel) ?? new Set();
					channelListeners.add(listener);
					listeners.set(channel, channelListeners);
				}),
				off: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
					listeners.get(channel)?.delete(listener);
				}),
				once: vi.fn((channel: string, listener: (...args: unknown[]) => void) => {
					const wrappedListener = (...args: unknown[]): void => {
						listeners.get(channel)?.delete(wrappedListener);
						listener(...args);
					};
					const channelListeners = listeners.get(channel) ?? new Set();
					channelListeners.add(wrappedListener);
					listeners.set(channel, channelListeners);
				}),
				send: vi.fn((_channel: string, ..._args: unknown[]): void => undefined),
			},
			webUtils: {
				getPathForFile: vi.fn(defaultPathForFile),
			},
		},
	};
});

const electronMock = mocks.electronMock;

const originalE2eMock = process.env.BUCKY_E2E_MOCK;
const originalE2eHoldBoot = process.env.BUCKY_E2E_HOLD_BOOT;
const originalNodeEnv = process.env.NODE_ENV;

vi.mock("electron", () => ({
	contextBridge: electronMock.contextBridge,
	ipcRenderer: electronMock.ipcRenderer,
	webUtils: electronMock.webUtils,
}));

function resetPreloadTestHarness(): void {
	vi.resetModules();
	electronMock.exposed.clear();
	electronMock.listeners.clear();
	electronMock.contextBridge.exposeInMainWorld.mockClear();
	electronMock.ipcRenderer.invoke.mockReset();
	electronMock.ipcRenderer.invoke.mockImplementation(mocks.defaultInvoke);
	electronMock.ipcRenderer.on.mockClear();
	electronMock.ipcRenderer.off.mockClear();
	electronMock.ipcRenderer.once.mockClear();
	electronMock.ipcRenderer.send.mockClear();
	electronMock.webUtils.getPathForFile.mockReset();
	electronMock.webUtils.getPathForFile.mockImplementation(mocks.defaultPathForFile);
	process.env.BUCKY_E2E_MOCK = "";
	process.env.BUCKY_E2E_HOLD_BOOT = "";
	process.env.NODE_ENV = "test";
}

function restorePreloadTestEnvironment(): void {
	restoreEnv("BUCKY_E2E_MOCK", originalE2eMock);
	restoreEnv("BUCKY_E2E_HOLD_BOOT", originalE2eHoldBoot);
	restoreEnv("NODE_ENV", originalNodeEnv);
}

function restoreEnv(name: string, value: string | undefined): void {
	if (value === undefined) {
		delete process.env[name];
	} else {
		process.env[name] = value;
	}
}

async function loadPreloadApi(): Promise<BuckyApi> {
	await import("./index.js");
	const api = electronMock.exposed.get("bucky");
	if (!api) {
		throw new Error("Preload did not expose window.bucky.");
	}
	return api as BuckyApi;
}

async function emitPreloadEvent(
	channel: keyof IpcPushChannels | typeof E2E_BOOT_RELEASE_CHANNEL,
	payload: unknown,
): Promise<void> {
	for (const listener of electronMock.listeners.get(channel) ?? []) {
		listener({}, payload);
	}
	await Promise.resolve();
}

async function nextTick(): Promise<void> {
	await new Promise<void>((resolve) => setImmediate(resolve));
}

describe("preload bridge", () => {
	beforeEach(() => {
		resetPreloadTestHarness();
	});

	afterEach(() => {
		restorePreloadTestEnvironment();
	});

	it("exposes the IPC-backed API through context isolation", async () => {
		const api = await loadPreloadApi();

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

	it("invokes a method's contract channel with the caller's arguments", async () => {
		const api = await loadPreloadApi();
		const versioning = "Enabled";
		electronMock.ipcRenderer.invoke.mockResolvedValueOnce(versioning);

		await expect(api.bucketVersioning("conn" as ConnectionId, "bucket")).resolves.toBe(versioning);

		expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledExactlyOnceWith("bucket:versioning", "conn", "bucket");
	});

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

		const snapshot = await api.snapshot();

		expect(snapshot.config.connections.length).toBeGreaterThan(0);
		expect(electronMock.contextBridge.exposeInMainWorld).toHaveBeenCalledExactlyOnceWith("bucky", api);
		expect(electronMock.ipcRenderer.invoke).not.toHaveBeenCalled();
		expect(electronMock.ipcRenderer.once).not.toHaveBeenCalled();
		const menuState = { ready: true } as Parameters<BuckyApi["setNativeMenuState"]>[0];
		api.setNativeMenuState(menuState);
		expect(electronMock.ipcRenderer.send).toHaveBeenCalledWith("menu:state", menuState);
	});

	it("ignores the E2E mock switch outside the test environment", async () => {
		process.env.BUCKY_E2E_MOCK = "1";
		process.env.NODE_ENV = "production";
		const api = await loadPreloadApi();

		await api.snapshot();

		expect(electronMock.ipcRenderer.invoke).toHaveBeenCalledExactlyOnceWith("snapshot");
	});

	it("holds the E2E snapshot behind a one-shot Electron release signal", async () => {
		process.env.BUCKY_E2E_MOCK = "1";
		process.env.BUCKY_E2E_HOLD_BOOT = "1";
		const api = await loadPreloadApi();
		const delivered = vi.fn();

		void api.snapshot().then(delivered);
		await nextTick();
		expect(delivered).not.toHaveBeenCalled();

		await emitPreloadEvent(E2E_BOOT_RELEASE_CHANNEL, undefined);
		await nextTick();

		expect(delivered).toHaveBeenCalledOnce();
		expect(electronMock.listeners.get(E2E_BOOT_RELEASE_CHANNEL)?.size).toBe(0);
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
