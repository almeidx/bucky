import type { NativeMenuCommand, NativeMenuState } from "../shared/commands.js";
import type { IpcInvokeApi } from "../shared/ipc.js";
import type { LocalUploadEntry, OperationReport, RendererSnapshot, TransferItem } from "../shared/types.js";

/** `window.bucky`: the request/response methods of the IPC contract plus what preload adds itself. */
export interface BuckyApi extends IpcInvokeApi {
	droppedFilePaths: (files: File[], items?: DataTransferItem[]) => Promise<LocalUploadEntry[]>;
	setNativeMenuState: (state: NativeMenuState) => void;
	onTransfersChanged: (callback: (items: TransferItem[]) => void) => () => void;
	onReportsChanged: (callback: (items: OperationReport[]) => void) => () => void;
	onSnapshotChanged: (callback: (snapshot: RendererSnapshot) => void) => () => void;
	onNativeMenuCommand: (callback: (command: NativeMenuCommand) => void) => () => void;
}

declare global {
	interface Window {
		bucky: BuckyApi;
	}
}
