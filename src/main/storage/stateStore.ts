import { STATE_SCHEMA_VERSION } from "../../shared/constants.js";
import { isRecord } from "../../shared/guards.js";
import { createDefaultTab } from "../../shared/modelDefaults.js";
import { appStateAfterTabClose } from "../../shared/modelTabState.js";
import type {
	AppState,
	BrowseLocation,
	BrowseTabState,
	ConnectionId,
	OperationReport,
	SortColumn,
	TabId,
} from "../../shared/types.js";
import type { AppPaths } from "../app/paths.js";
import { normalizeOptionalTrimmedString } from "../normalization.js";
import { mergeRecentReports, operationReportsEqual } from "../reports/reportPersistence.js";
import { isSupportedSchemaVersion, PrivateFile } from "./privateFile.js";

function defaultState(): AppState {
	const tab = createDefaultTab();
	return {
		schemaVersion: STATE_SCHEMA_VERSION,
		activeTabId: tab.id,
		tabs: [tab],
		layout: {
			inspectorOpen: true,
			transferDrawerOpen: true,
			diagnosticsOpen: false,
		},
		recentReports: [],
	};
}

export class StateStore {
	// Replaced, never mutated, so a failed save can tell whether a later change superseded it.
	private state: AppState = defaultState();
	private readonly file: PrivateFile;

	constructor(paths: AppPaths) {
		this.file = new PrivateFile(paths.stateFile);
	}

	get snapshot(): AppState {
		return structuredClone(this.state);
	}

	async load(): Promise<AppState> {
		try {
			this.state = normalizeState(JSON.parse(await this.file.read()) as Partial<AppState>);
			await this.file.repairMode();
		} catch {
			this.state = defaultState();
			await this.save();
		}
		return this.snapshot;
	}

	async save(): Promise<void> {
		const payload = JSON.stringify(this.state, null, 2);
		await this.file.serialize(() => this.file.replace(payload));
	}

	async updateTab(tab: BrowseTabState): Promise<AppState> {
		const next = normalizeTab(tab);
		const tabs = [...this.state.tabs];
		const index = tabs.findIndex((candidate) => candidate.id === next.id);
		if (index === -1) {
			tabs.push(next);
		} else {
			tabs[index] = next;
		}
		await this.commit({ ...this.state, tabs, activeTabId: next.id });
		return this.snapshot;
	}

	async closeTab(tabId: TabId): Promise<AppState> {
		const normalizedTabId = normalizeOptionalTrimmedString(tabId) as TabId | undefined;
		if (normalizedTabId && this.state.tabs.some((tab) => tab.id === normalizedTabId)) {
			await this.commit(appStateAfterTabClose(this.state, normalizedTabId));
		}
		return this.snapshot;
	}

	async setLayout(layout: AppState["layout"]): Promise<AppState> {
		this.state = {
			...this.state,
			layout: normalizeLayout(layout, this.state.layout),
		};
		await this.save();
		return this.snapshot;
	}

	async setRecentReports(reports: OperationReport[]): Promise<AppState> {
		const next = mergeRecentReports(reports, []);
		if (!operationReportsEqual(this.state.recentReports, next)) {
			this.state = { ...this.state, recentReports: next };
			await this.save();
		}
		return this.snapshot;
	}

	/** Applies `next` and persists it; a failed save restores the previous state unless a later change replaced `next`. */
	private async commit(next: AppState): Promise<void> {
		const previous = this.state;
		this.state = next;
		try {
			await this.save();
		} catch (error) {
			if (this.state === next) {
				this.state = previous;
			}
			throw error;
		}
	}
}

function normalizeState(input: Partial<AppState>): AppState {
	const base = defaultState();
	if (!isSupportedSchemaVersion(input.schemaVersion, STATE_SCHEMA_VERSION)) {
		return base;
	}
	const restoredTabs = Array.isArray(input.tabs) ? normalizeRestoredTabs(input.tabs) : [];
	const tabs = restoredTabs.length > 0 ? restoredTabs : base.tabs;
	const restoredActiveTabId = normalizeOptionalTrimmedString(input.activeTabId);
	return {
		schemaVersion: STATE_SCHEMA_VERSION,
		tabs,
		activeTabId: tabs.find((tab) => tab.id === restoredActiveTabId)?.id ?? tabs[0]!.id,
		layout: normalizeLayout(input.layout, base.layout),
		recentReports: Array.isArray(input.recentReports) ? mergeRecentReports(input.recentReports, []) : [],
	};
}

function normalizeLayout(input: unknown, fallback: AppState["layout"]): AppState["layout"] {
	if (!isRecord(input)) {
		return fallback;
	}
	return {
		inspectorOpen: booleanOr(input.inspectorOpen, fallback.inspectorOpen),
		transferDrawerOpen: booleanOr(input.transferDrawerOpen, fallback.transferDrawerOpen),
		diagnosticsOpen: booleanOr(input.diagnosticsOpen, fallback.diagnosticsOpen),
	};
}

/** Restored tabs are shells: their listing has to be fetched again before they count as loaded. */
function normalizeRestoredTabs(input: unknown[]): BrowseTabState[] {
	const seen = new Set<string>();
	return input.filter(isRecord).map((entry) => {
		const tab = normalizeTab(entry as Partial<BrowseTabState>);
		let id = tab.id;
		while (seen.has(id)) {
			id = crypto.randomUUID() as TabId;
		}
		seen.add(id);
		return { ...tab, id, loaded: false };
	});
}

function normalizeTab(input: Partial<BrowseTabState>): BrowseTabState {
	return {
		id: (normalizeOptionalTrimmedString(input.id) ?? crypto.randomUUID()) as TabId,
		connectionId: normalizeOptionalTrimmedString(input.connectionId) as ConnectionId | undefined,
		bucket: normalizeOptionalTrimmedString(input.bucket),
		prefix: stringOrEmpty(input.prefix),
		filterText: stringOrEmpty(input.filterText),
		sort: normalizeTabSort(input.sort),
		selectedKeys: normalizeStringList(input.selectedKeys),
		selectedRowIds: normalizeStringList(input.selectedRowIds),
		loaded: booleanOr(input.loaded, false),
		historyBack: normalizeTabHistory(input.historyBack),
		historyForward: normalizeTabHistory(input.historyForward),
	};
}

// Keyed by the union so that a column added to it cannot be forgotten here.
export const SORT_COLUMNS = Object.keys({
	name: true,
	type: true,
	size: true,
	lastModified: true,
	storageClass: true,
} satisfies Record<SortColumn, true>) as SortColumn[];

function normalizeTabSort(input: unknown): BrowseTabState["sort"] {
	if (!isRecord(input)) {
		return undefined;
	}
	const column = SORT_COLUMNS.find((candidate) => candidate === input.column);
	const direction = input.direction === "asc" || input.direction === "desc" ? input.direction : undefined;
	return column && direction ? { column, direction, complete: input.complete === true } : undefined;
}

function normalizeTabHistory(input: unknown): BrowseLocation[] {
	if (!Array.isArray(input)) {
		return [];
	}
	const locations: BrowseLocation[] = [];
	for (const item of input) {
		if (!isRecord(item)) {
			continue;
		}
		const connectionId = normalizeOptionalTrimmedString(item.connectionId) as ConnectionId | undefined;
		const bucket = normalizeOptionalTrimmedString(item.bucket);
		if (connectionId && bucket) {
			locations.push({ connectionId, bucket, prefix: stringOrEmpty(item.prefix) });
		}
	}
	return locations;
}

// Keys, prefixes and filter text are significant byte for byte: these keep strings verbatim.
function stringOrEmpty(value: unknown): string {
	return typeof value === "string" ? value : "";
}

function booleanOr(value: unknown, fallback: boolean): boolean {
	return typeof value === "boolean" ? value : fallback;
}

function normalizeStringList(value: unknown): string[] {
	if (!Array.isArray(value)) {
		return [];
	}
	return [...new Set(value.filter((item): item is string => typeof item === "string" && item.length > 0))];
}
