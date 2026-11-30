import { vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { setInspector } from "../../../state/objectDetailsStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";

export const objectDetails: HeadObjectDetails = {
	bucket: "example-backups",
	key: "docs/report.txt",
	escapedKey: "docs/report.txt",
	s3Uri: "s3://example-backups/docs/report.txt",
	metadata: {},
};

export const selectedRow: ObjectRow = {
	id: "object:docs/report.txt",
	type: "object",
	key: objectDetails.key,
	displayName: "report.txt",
};

/** Selects `rows` in the active tab; with `inspector`, the inspector holds those details. */
export function seedSelection(inspector?: HeadObjectDetails, ...rows: ObjectRow[]): BuckyApi {
	const selectedRows = rows.length > 0 ? rows : [selectedRow];
	const snapshot = makeSnapshot(
		makeState({
			prefix: "docs/",
			loaded: true,
			selectedKeys: selectedRows.map((row) => row.key),
			selectedRowIds: selectedRows.map((row) => row.id),
		}),
	);
	setRendererSnapshot(snapshot);
	setObjectPage({ rows: selectedRows, isTruncated: false, loading: false, status: "Ready.", fullyLoaded: true });
	setInspector(inspector);
	return installMockApi(snapshot, { headObject: vi.fn<BuckyApi["headObject"]>(async () => objectDetails) });
}
