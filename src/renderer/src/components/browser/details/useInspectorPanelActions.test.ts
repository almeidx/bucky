/* @vitest-environment happy-dom */
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { setInspector } from "../../../state/objectDetailsStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import {
	type InspectorPanelActions,
	type InspectorPanelActionsOptions,
	useInspectorPanelActions,
} from "./useInspectorPanelActions.js";

const objectDetails: HeadObjectDetails = {
	bucket: "example-backups",
	key: "docs/report.txt",
	escapedKey: "docs/report.txt",
	s3Uri: "s3://example-backups/docs/report.txt",
	metadata: {},
};

const selectedRow: ObjectRow = {
	id: "object:docs/report.txt",
	type: "object",
	key: objectDetails.key,
	displayName: "report.txt",
};

const guardedActions: Array<{
	name: keyof InspectorPanelActions;
	dispatch: (actions: InspectorPanelActions) => void;
	expectEffect: (api: BuckyApi) => void;
}> = [
	{
		name: "onMetadata",
		dispatch: (actions) => actions.onMetadata(),
		expectEffect: () => expect(getDialogState()).toMatchObject({ kind: "metadata", key: objectDetails.key }),
	},
	{
		name: "onPresign",
		dispatch: (actions) => actions.onPresign(),
		expectEffect: () => expect(getDialogState()).toMatchObject({ kind: "presign", key: objectDetails.key }),
	},
	{
		name: "onPreview",
		dispatch: (actions) => actions.onPreview(),
		expectEffect: (api) =>
			expect(api.preview).toHaveBeenCalledWith(
				expect.objectContaining({ bucket: objectDetails.bucket, key: objectDetails.key }),
			),
	},
	{
		name: "onTags",
		dispatch: (actions) => actions.onTags(),
		expectEffect: () => expect(getDialogState()).toMatchObject({ kind: "tags", key: objectDetails.key }),
	},
	{
		name: "onCopyRawKey",
		dispatch: (actions) => actions.onCopyRawKey(),
		expectEffect: () => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(objectDetails.key),
	},
	{
		name: "onCopyS3Uri",
		dispatch: (actions) => actions.onCopyS3Uri(),
		expectEffect: () => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(objectDetails.s3Uri),
	},
];

beforeEach(() => {
	vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue(undefined);
	vi.spyOn(toast, "success").mockImplementation(() => "toast-id");
	return () => {
		vi.restoreAllMocks();
	};
});

describe("useInspectorPanelActions", () => {
	it.each(guardedActions)("$name runs only once inspector details are loaded", async ({ dispatch, expectEffect }) => {
		const absent = seedSelection();
		dispatch(useInspectorPanelActions(operationOptions()));

		expect(absent.headObject).not.toHaveBeenCalled();
		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();

		const loaded = seedSelection(objectDetails);
		dispatch(useInspectorPanelActions(operationOptions()));

		await vi.waitFor(() => expectEffect(loaded));
	});

	it("retries detail loading for the requested key without loaded details", () => {
		const api = seedSelection();

		useInspectorPanelActions(operationOptions()).onRetryDetails(objectDetails.key);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, objectDetails.bucket, objectDetails.key, false);
	});

	it("copies inspector fields with the label and value bound at dispatch", async () => {
		seedSelection();

		useInspectorPanelActions(operationOptions()).onCopyField("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"');
		await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("ETag copied"));
	});
});

/** Selects the report object in the active tab; with `inspector`, the inspector is showing its details. */
function seedSelection(inspector?: HeadObjectDetails): BuckyApi {
	const snapshot = makeSnapshot(
		makeState({
			prefix: "docs/",
			loaded: true,
			selectedKeys: [selectedRow.key],
			selectedRowIds: [selectedRow.id],
		}),
	);
	setRendererSnapshot(snapshot);
	setObjectPage({ rows: [selectedRow], isTruncated: false, loading: false, status: "Ready.", fullyLoaded: true });
	setInspector(inspector);
	return installMockApi(snapshot, { headObject: vi.fn<BuckyApi["headObject"]>(async () => objectDetails) });
}

function operationOptions(): InspectorPanelActionsOptions {
	return {
		calculateFolderSize: vi.fn<InspectorPanelActionsOptions["calculateFolderSize"]>(),
		openRenameDialog: vi.fn<() => void>(),
		requestDelete: vi.fn<() => void>(),
	};
}
