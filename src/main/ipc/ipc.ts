import { ipcMain } from "electron";
import { isRecord } from "../../shared/guards.js";
import type {
	AppState,
	BrowseLocation,
	BrowseTabState,
	ConnectionId,
	OperationId,
	TabId,
	TransferId,
} from "../../shared/types.js";
import { normalizeRequiredBoolean, normalizeRequiredString, normalizeStringValue } from "../normalization.js";
import {
	chooseDirectory,
	chooseSavePath,
	chooseUploadPaths,
	localPathExists,
	openPath,
	revealPath,
} from "../platform/platform.js";
import { exportOperationReport } from "../reports/operationReportArchive.js";
import { isTerminalOperationStatus } from "../reports/reportPersistenceNormalization.js";
import { browserHandlers } from "./ipcBrowserHandlers.js";
import { connectionHandlers } from "./ipcConnectionHandlers.js";
import {
	broadcastSnapshot,
	isMainWindowSender,
	snapshot,
	type IpcContext,
	type IpcHandlers,
	type IpcSenderEvent,
} from "./ipcContext.js";
import {
	assertNonEmptyString,
	normalizeConnectionId,
	normalizeOptionalUntrimmedString,
	normalizeRequiredId,
} from "./ipcInputPrimitives.js";

/** Registers every invoke channel of `shared/ipc.ts`; a channel without a handler does not compile. */
export function registerIpc(context: IpcContext): void {
	const handlers: IpcHandlers = {
		snapshot: async () => snapshot(context),
		capabilities: async () => context.refreshCapabilities(),
		...connectionHandlers(context),
		...browserHandlers(context),
		...operationHandlers(context),
		...configHandlers(context),
		...platformHandlers(context),
		...stateHandlers(context),
	};
	for (const [channel, handler] of Object.entries(handlers)) {
		ipcMain.handle(channel, handler as (event: IpcSenderEvent, ...args: unknown[]) => unknown);
	}
}

function operationHandlers(context: IpcContext) {
	const { queue } = context;

	return {
		"operation:download": async (_event, request) =>
			queue.startDownload(requireOperationInput(request, "Download operation input must be an object.")),
		"operation:upload": async (_event, request) =>
			queue.startUpload(requireOperationInput(request, "Upload operation input must be an object.")),
		"operation:delete": async (_event, plan) =>
			queue.startDelete(requireOperationInput(plan, "Delete operation input must be an object.")),
		"operation:rename": async (_event, connectionId, plan) =>
			queue.startRename(
				normalizeConnectionId(connectionId),
				requireOperationInput(plan, "Rename operation input must be an object."),
			),
		"operation:tag-edit": async (_event, input) =>
			queue.startTagEdit(requireOperationInput(input, "Tag edit operation input must be an object.")),
		"operation:metadata-rewrite": async (_event, input) =>
			queue.startMetadataRewrite(requireOperationInput(input, "Metadata rewrite operation input must be an object.")),
		"transfer:cancel": async (_event, id) => queue.cancelTransfer(normalizeRequiredTransferId(id)),
		"transfer:retry": async (_event, id) => queue.retryTransfer(normalizeRequiredTransferId(id)),
		"operation:cancel": async (_event, id) => queue.cancelOperation(normalizeRequiredOperationId(id)),
		"operation:retry": async (_event, id) => queue.retryOperation(normalizeRequiredOperationId(id)),
		"operation:export-report": async (event, id) => {
			if (!isMainWindowSender(event, context.getMainWindow)) {
				throw new Error("Report exports are only accepted from the main window.");
			}
			const operationId = normalizeRequiredOperationId(id);
			const report =
				queue.reports.find((item) => item.id === operationId) ??
				context.stateStore.snapshot.recentReports.find((item) => item.id === operationId);
			if (!report) throw new Error("The operation report is no longer retained.");
			if (!isTerminalOperationStatus(report.status)) {
				throw new Error("Wait for the operation to finish before exporting its report.");
			}
			await exportOperationReport(
				report,
				(reportId) => queue.reportDetails(reportId),
				() => chooseSavePath(`bucky-${report.kind}-report.json`),
			);
		},
	} satisfies Partial<IpcHandlers>;
}

/** The queue validates the fields of each request itself; IPC only rules out non-objects. */
function requireOperationInput(input: unknown, message: string): Record<string, unknown> {
	if (!isRecord(input)) {
		throw new Error(message);
	}
	return input;
}

function normalizeRequiredTransferId(value: unknown): TransferId {
	return normalizeRequiredId(value, "Transfer id must be a non-empty string.") as TransferId;
}

function normalizeRequiredOperationId(value: unknown): OperationId {
	return normalizeRequiredId(value, "Operation id must be a non-empty string.") as OperationId;
}

function configHandlers(context: IpcContext) {
	const { configStore } = context;

	return {
		"config:set-download-preferences": async (_event, directory, alwaysAsk) => {
			await configStore.setDefaultDownloadDirectory(
				normalizeOptionalUntrimmedString(directory, "Download directory"),
				normalizeRequiredBoolean(alwaysAsk, "Download always-ask preference"),
			);
			return broadcastSnapshot(context);
		},
		"config:set-row-soft-ceiling": async (_event, ceiling) => {
			if (typeof ceiling !== "number" || !Number.isFinite(ceiling) || ceiling <= 0) {
				throw new Error("Row soft ceiling must be a positive finite number.");
			}
			await configStore.setRowSoftCeiling(Math.floor(ceiling));
			return broadcastSnapshot(context);
		},
		"config:set-verbose-logging": async (_event, verbose) => {
			const enabled = await configStore.setVerboseLogging(
				normalizeRequiredBoolean(verbose, "Verbose logging preference"),
			);
			context.logger.setVerbose(enabled);
			return broadcastSnapshot(context);
		},
	} satisfies Partial<IpcHandlers>;
}

function platformHandlers(context: IpcContext) {
	// These hand a path to the desktop portal, xdg-open or a native dialog.
	const assertMainWindow = (event: IpcSenderEvent): void => {
		if (!isMainWindowSender(event, context.getMainWindow)) {
			throw new Error("Platform requests are only accepted from the main window.");
		}
	};

	return {
		"platform:choose-directory": async (event, defaultPath) => {
			assertMainWindow(event);
			return chooseDirectory(normalizeOptionalLocalPath(defaultPath));
		},
		"platform:choose-save-path": async (event, defaultPath) => {
			assertMainWindow(event);
			return chooseSavePath(normalizeOptionalLocalPath(defaultPath));
		},
		"platform:choose-upload-paths": async (event) => {
			assertMainWindow(event);
			return chooseUploadPaths();
		},
		"platform:path-exists": async (event, path) => {
			assertMainWindow(event);
			return localPathExists(normalizeRequiredLocalPath(path));
		},
		"platform:reveal": async (event, path) => {
			assertMainWindow(event);
			return revealPath(normalizeRequiredLocalPath(path));
		},
		"platform:open": async (event, path) => {
			assertMainWindow(event);
			return openPath(normalizeRequiredLocalPath(path));
		},
	} satisfies Partial<IpcHandlers>;
}

/** A dialog's starting path is only a hint, so anything unusable falls back to the default. */
function normalizeOptionalLocalPath(value: unknown): string | undefined {
	return typeof value === "string" && value.trim() ? value : undefined;
}

function normalizeRequiredLocalPath(value: unknown): string {
	assertNonEmptyString(value, "Local path must be a non-empty string.");
	return value;
}

function stateHandlers(context: IpcContext) {
	const { stateStore } = context;

	return {
		"state:update-tab": async (_event, tab) => {
			const state = await stateStore.updateTab(normalizeStateTab(tab));
			await context.broadcast();
			return state;
		},
		"state:close-tab": async (_event, tabId) => {
			const state = await stateStore.closeTab(normalizeRequiredTabId(tabId));
			await context.broadcast();
			return state;
		},
		"state:set-layout": async (_event, layout) => {
			const state = await stateStore.setLayout(normalizeStateLayout(layout));
			await context.broadcast();
			return state;
		},
	} satisfies Partial<IpcHandlers>;
}

function normalizeStateLayout(input: unknown): AppState["layout"] {
	if (!isRecord(input)) {
		throw new Error("State layout input must be an object.");
	}
	return {
		inspectorOpen: normalizeRequiredBoolean(input.inspectorOpen, "Inspector open state"),
		transferDrawerOpen: normalizeRequiredBoolean(input.transferDrawerOpen, "Transfer drawer open state"),
		diagnosticsOpen: normalizeRequiredBoolean(input.diagnosticsOpen, "Diagnostics open state"),
	};
}

function normalizeStateTab(input: unknown): BrowseTabState {
	if (!isRecord(input)) {
		throw new Error("State tab input must be an object.");
	}
	const tab: BrowseTabState = {
		id: normalizeRequiredTabId(input.id),
		prefix: normalizeStringValue(input.prefix, "Tab prefix"),
		filterText: normalizeStringValue(input.filterText, "Tab filter text"),
		selectedKeys: normalizeStringList(input.selectedKeys, "Selected keys"),
		loaded: normalizeRequiredBoolean(input.loaded, "Tab loaded state"),
	};
	if (input.selectedRowIds !== undefined) {
		tab.selectedRowIds = normalizeStringList(input.selectedRowIds, "Selected row ids");
	}
	const connectionId = normalizeOptionalStateId(input.connectionId, "Connection id");
	if (connectionId) {
		tab.connectionId = connectionId as ConnectionId;
	}
	const bucket = normalizeOptionalStateId(input.bucket, "Bucket");
	if (bucket) {
		tab.bucket = bucket;
	}
	const sort = normalizeStateSort(input.sort);
	if (sort) {
		tab.sort = sort;
	}
	const historyBack = normalizeOptionalNavigationHistory(input.historyBack);
	if (historyBack) {
		tab.historyBack = historyBack;
	}
	const historyForward = normalizeOptionalNavigationHistory(input.historyForward);
	if (historyForward) {
		tab.historyForward = historyForward;
	}
	return tab;
}

function normalizeRequiredTabId(value: unknown): TabId {
	return normalizeRequiredId(value, "Tab id must be a non-empty string.") as TabId;
}

function normalizeOptionalStateId(value: unknown, label: string): string | undefined {
	return value === undefined ? undefined : normalizeRequiredString(value, label);
}

function normalizeStringList(value: unknown, label: string): string[] {
	if (!Array.isArray(value)) {
		throw new Error(`${label} must be an array.`);
	}
	return value.map((item) => {
		if (typeof item !== "string") {
			throw new Error(`${label} entries must be strings.`);
		}
		return item;
	});
}

function normalizeStateSort(value: unknown): BrowseTabState["sort"] {
	if (value === undefined) {
		return undefined;
	}
	if (!isRecord(value)) {
		throw new Error("Sort state must be an object.");
	}
	if (!isSortColumn(value.column)) {
		throw new Error("Sort column is not supported.");
	}
	if (value.direction !== "asc" && value.direction !== "desc") {
		throw new Error("Sort direction is not supported.");
	}
	return {
		column: value.column,
		direction: value.direction,
		complete: normalizeRequiredBoolean(value.complete, "Sort complete state"),
	};
}

function isSortColumn(value: unknown): value is NonNullable<BrowseTabState["sort"]>["column"] {
	return (
		value === "name" || value === "type" || value === "size" || value === "lastModified" || value === "storageClass"
	);
}

function normalizeOptionalNavigationHistory(value: unknown): BrowseLocation[] | undefined {
	if (value === undefined) {
		return undefined;
	}
	if (!Array.isArray(value)) {
		throw new Error("Navigation history must be an array.");
	}
	return value.map((entry) => {
		if (!isRecord(entry)) {
			throw new Error("Navigation history entries must be objects.");
		}
		const item: BrowseLocation = {
			prefix: normalizeStringValue(entry.prefix, "Navigation history prefix"),
		};
		const connectionId = normalizeOptionalStateId(entry.connectionId, "Connection id");
		if (connectionId) {
			item.connectionId = connectionId as ConnectionId;
		}
		const bucket = normalizeOptionalStateId(entry.bucket, "Bucket");
		if (bucket) {
			item.bucket = bucket;
		}
		return item;
	});
}
