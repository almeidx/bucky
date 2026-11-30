import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionId, ObjectRow, TabId } from "../../../../shared/types.js";
import {
	isObjectKeyDeletedByRequest,
	mergeRows,
	objectRowKeysAndPrefixes,
	objectRowsForIds,
	selectedRowIdsForTab,
	selectedRowsForTab,
	uniqueStrings,
} from "./appCollectionState.js";

const connectionId = "connection-1" as ConnectionId;
const tabId = "tab-1" as TabId;

const prefixRow: ObjectRow = {
	displayName: "logs/",
	id: "prefix:logs/",
	key: "logs/",
	type: "prefix",
};
const folderMarkerRow: ObjectRow = {
	displayName: "logs/",
	id: "object:logs/",
	key: "logs/",
	type: "object",
};
const objectRow: ObjectRow = {
	displayName: "manifest.json",
	id: "object:manifest.json",
	key: "manifest.json",
	type: "object",
};

const rows = [prefixRow, folderMarkerRow, objectRow];

describe("appCollectionState", () => {
	it("merges rows by stable row id while preserving existing order", () => {
		const updatedObjectRow = { ...objectRow, size: 128 };
		const nextRow: ObjectRow = {
			displayName: "README.md",
			id: "object:README.md",
			key: "README.md",
			type: "object",
		};

		expect(mergeRows([prefixRow, objectRow], [updatedObjectRow, nextRow])).toEqual([
			prefixRow,
			updatedObjectRow,
			nextRow,
		]);
	});

	it("prefers persisted selected row ids and falls back to selected keys", () => {
		expect(selectedRowIdsForTab(makeTab({ selectedRowIds: ["object:manifest.json"] }), rows)).toEqual([
			"object:manifest.json",
		]);
		expect(selectedRowIdsForTab(makeTab({ selectedKeys: ["logs/"] }), rows)).toEqual(["prefix:logs/", "object:logs/"]);
		expect(selectedRowsForTab(makeTab({ selectedKeys: ["logs/"] }), rows)).toEqual([prefixRow, folderMarkerRow]);
		expect(selectedRowsForTab(undefined, rows)).toEqual([]);
	});

	it("maps row ids back to rows and preserves stable unique strings", () => {
		expect(objectRowsForIds(rows, ["object:manifest.json", "missing", "prefix:logs/"])).toEqual([objectRow, prefixRow]);
		expect(uniqueStrings(["a", "b", "a", "c", "b"])).toEqual(["a", "b", "c"]);
	});

	it("matches object keys against a delete request", () => {
		const deletedKeys = new Set(["manifest.json"]);
		const deletedPrefixes = ["logs/"];

		expect(isObjectKeyDeletedByRequest("logs/app.log", deletedKeys, deletedPrefixes)).toBe(true);
		expect(isObjectKeyDeletedByRequest("README.md", deletedKeys, deletedPrefixes)).toBe(false);
	});

	it.each([
		{ name: "empty selections", rows: [], expected: undefined },
		{ name: "object-only selections", rows: [objectRow], expected: { keys: ["manifest.json"], prefixes: [] } },
		{ name: "prefix-only selections", rows: [prefixRow], expected: { keys: [], prefixes: ["logs/"] } },
		{
			name: "mixed selections with a folder marker",
			rows: [prefixRow, objectRow, folderMarkerRow],
			expected: { keys: ["manifest.json", "logs/"], prefixes: ["logs/"] },
		},
	])("splits $name into object keys and prefixes", ({ rows, expected }) => {
		expect(objectRowKeysAndPrefixes(rows)).toEqual(expected);
	});
});

function makeTab(patch: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		bucket: "example-backups",
		connectionId,
		filterText: "",
		id: tabId,
		loaded: false,
		prefix: "",
		selectedKeys: [],
		...patch,
	};
}
