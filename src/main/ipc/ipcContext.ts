import type { IpcHandlerArgs, IpcHandlerResult, IpcInvokeChannelName } from "../../shared/ipc.js";
import type { CapabilityStatus, RendererSnapshot } from "../../shared/types.js";
import type { ConfigStore } from "../config/configStore.js";
import type { Logger } from "../logging/logger.js";
import type { OperationQueue } from "../operations/operationQueue.js";
import type { S3Adapter } from "../s3/s3Adapter.js";
import type { SecretStore } from "../security/secretStore.js";
import type { StateStore } from "../storage/stateStore.js";

export interface IpcContext {
	configStore: ConfigStore;
	stateStore: StateStore;
	secretStore: SecretStore;
	s3: S3Adapter;
	queue: OperationQueue;
	logger: Logger;
	capabilities: () => Promise<CapabilityStatus>;
	refreshCapabilities: () => Promise<CapabilityStatus>;
	getMainWindow: () => { webContents: unknown } | undefined;
	broadcast: () => Promise<void>;
}

export interface IpcSenderEvent {
	sender: unknown;
}

/** One handler per channel of the shared contract; arguments arrive unvalidated. */
export type IpcHandlers = {
	[Channel in IpcInvokeChannelName]: (
		event: IpcSenderEvent,
		...args: IpcHandlerArgs<Channel>
	) => IpcHandlerResult<Channel> | Promise<IpcHandlerResult<Channel>>;
};

/**
 * Every other route into a second webContents is already closed (window.open is denied,
 * will-navigate is blocked, no webviews or frames), so channels that reach the desktop on the
 * user's behalf answer only the one window this app creates.
 */
export function isMainWindowSender(event: IpcSenderEvent, getMainWindow: IpcContext["getMainWindow"]): boolean {
	return event.sender === getMainWindow()?.webContents;
}

export async function snapshot(context: IpcContext): Promise<RendererSnapshot> {
	const config = context.configStore.snapshot;
	return {
		config: {
			...config,
			connections: config.connections.map(
				({ plaintextSecret: _plaintextSecret, safeStorageSecret: _safeStorageSecret, ...connection }) => connection,
			),
		},
		state: context.stateStore.snapshot,
		capabilities: await context.capabilities(),
		diagnostics: context.logger.diagnostics,
		transfers: context.queue.transfers,
	};
}

export async function broadcastSnapshot(context: IpcContext): Promise<RendererSnapshot> {
	await context.broadcast();
	return snapshot(context);
}
