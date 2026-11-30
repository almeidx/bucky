import { contextBridge, ipcRenderer } from "electron";
import type { NativeMenuState } from "../shared/commands.js";
import { E2E_BOOT_RELEASE_CHANNEL } from "../shared/constants.js";
import {
	IPC_INVOKE,
	NATIVE_MENU_STATE_CHANNEL,
	SNAPSHOT_PUSH_CHANNELS,
	type IpcInvokeApi,
	type IpcPushChannels,
} from "../shared/ipc.js";
import type { NormalizedIpcResult } from "../shared/types.js";
import type { BuckyApi } from "./api.js";
import { droppedFilePaths } from "./droppedFilePaths.js";
import { createE2eMockApi } from "./e2eMock.js";

function onPush<Channel extends keyof IpcPushChannels>(
	channel: Channel,
	callback: (payload: IpcPushChannels[Channel]) => void,
): () => void {
	const listener = (_event: Electron.IpcRendererEvent, payload: IpcPushChannels[Channel]) => callback(payload);
	ipcRenderer.on(channel, listener);
	return () => ipcRenderer.off(channel, listener);
}

function createInvokeApi(): IpcInvokeApi {
	return Object.fromEntries(
		Object.entries(IPC_INVOKE).map(([method, { channel, normalized }]) => [
			method,
			normalized
				? async (...args: unknown[]) => unwrapNormalizedResult(await ipcRenderer.invoke(channel, ...args))
				: (...args: unknown[]) => ipcRenderer.invoke(channel, ...args),
		]),
	) as IpcInvokeApi;
}

function unwrapNormalizedResult(result: NormalizedIpcResult<unknown>): unknown {
	if (result.ok) {
		return result.value;
	}
	throw result.error;
}

function createIpcApi(): BuckyApi {
	return {
		...createInvokeApi(),
		droppedFilePaths,
		setNativeMenuState,
		onTransfersChanged: (callback) => onPush("transfers:changed", callback),
		onReportsChanged: (callback) => onPush("reports:changed", callback),
		onNativeMenuCommand: (callback) => onPush("menu:command", callback),
		onSnapshotChanged: (callback) => {
			let subscribed = true;
			const refreshSnapshot = (): void => {
				void ipcRenderer
					.invoke(IPC_INVOKE.snapshot.channel)
					.then((snapshot) => {
						if (subscribed) {
							callback(snapshot);
						}
					})
					.catch(() => undefined);
			};
			const unsubs = SNAPSHOT_PUSH_CHANNELS.map((channel) => onPush(channel, refreshSnapshot));
			return () => {
				subscribed = false;
				unsubs.forEach((unsubscribe) => unsubscribe());
			};
		},
	};
}

function setNativeMenuState(state: NativeMenuState): void {
	ipcRenderer.send(NATIVE_MENU_STATE_CHANNEL, state);
}

const useE2eMock = process.env.BUCKY_E2E_MOCK === "1" && process.env.NODE_ENV === "test";
const holdE2eBoot = useE2eMock && process.env.BUCKY_E2E_HOLD_BOOT === "1";
const snapshotReady = holdE2eBoot
	? new Promise<void>((resolve) => {
			ipcRenderer.once(E2E_BOOT_RELEASE_CHANNEL, () => resolve());
		})
	: Promise.resolve();
// The native menu lives in the real main process even when everything else is mocked.
const api: BuckyApi = useE2eMock
	? {
			...createE2eMockApi(snapshotReady),
			setNativeMenuState,
			onNativeMenuCommand: (callback) => onPush("menu:command", callback),
		}
	: createIpcApi();

contextBridge.exposeInMainWorld("bucky", api);
