/* @vitest-environment happy-dom */
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../preload/api.js";
import type { HeadObjectDetails, ObjectRow } from "../../../../../shared/types.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { setInspector } from "../../../state/objectDetailsStore.js";
import { setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { type ObjectDetailsRequestState, setObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";
import { connectionId, makeSnapshot, makeState } from "../../../test/appTestFixtures.js";
import { installMockApi } from "../../../test/appTestRender.js";
import { type InspectorPanelActions, useInspectorPanelActions } from "./useInspectorPanelActions.js";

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

const folderRow: ObjectRow = {
	id: "prefix:docs/archive/",
	type: "prefix",
	key: "docs/archive/",
	displayName: "archive",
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
		dispatch(useInspectorPanelActions());

		expect(absent.headObject).not.toHaveBeenCalled();
		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();

		const loaded = seedSelection(objectDetails);
		dispatch(useInspectorPanelActions());

		await vi.waitFor(() => expectEffect(loaded));
	});

	it.each([
		{
			name: "details that do not match the current selection",
			seed: () => seedSelection(objectDetails, { ...selectedRow, id: "object:README.md", key: "README.md" }),
		},
		{
			name: "matching details while they are being refreshed",
			seed: () => {
				seedSelection(objectDetails);
				setObjectDetailsRequest({
					bucket: objectDetails.bucket,
					connectionId,
					key: objectDetails.key,
					requestId: 2,
					status: "loading",
				} satisfies ObjectDetailsRequestState);
			},
		},
	])("withholds $name", ({ seed }) => {
		seed();

		useInspectorPanelActions().onCopyRawKey();

		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
	});

	it("resolves the inspector against the selection when an action fires, not when the actions are built", () => {
		seedSelection(objectDetails);
		const actions = useInspectorPanelActions();
		actions.onCopyRawKey();
		expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);

		seedSelection(objectDetails, { ...selectedRow, id: "object:README.md", key: "README.md" });
		actions.onCopyRawKey();

		expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
	});

	it("opens the delete confirmation and the move dialog for the selection", async () => {
		seedSelection();

		useInspectorPanelActions().onDelete();
		await vi.waitFor(() => expect(getDialogState()).toMatchObject({ kind: "confirm-delete", keys: [selectedRow.key] }));

		useInspectorPanelActions().onRename();
		expect(getDialogState()).toMatchObject({ kind: "rename", rows: [selectedRow], operation: "move" });
	});

	it("calculates the size of the selected folders", () => {
		const api = seedSelection(undefined, folderRow);

		useInspectorPanelActions().onCalculateSize();

		expect(api.calculateFolderSize).toHaveBeenCalledWith({
			connectionId,
			bucket: objectDetails.bucket,
			prefix: folderRow.key,
		});
	});

	it("retries detail loading for the requested key without loaded details", () => {
		const api = seedSelection();

		useInspectorPanelActions().onRetryDetails(objectDetails.key);

		expect(api.headObject).toHaveBeenCalledWith(connectionId, objectDetails.bucket, objectDetails.key, false);
	});

	it("copies inspector fields with the label and value bound at dispatch", async () => {
		seedSelection();

		useInspectorPanelActions().onCopyField("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"');
		await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("ETag copied"));
	});
});

/** Selects `row` in the active tab; with `inspector`, the inspector holds those details. */
function seedSelection(inspector?: HeadObjectDetails, row = selectedRow): BuckyApi {
	const snapshot = makeSnapshot(
		makeState({
			prefix: "docs/",
			loaded: true,
			selectedKeys: [row.key],
			selectedRowIds: [row.id],
		}),
	);
	setRendererSnapshot(snapshot);
	setObjectPage({ rows: [row], isTruncated: false, loading: false, status: "Ready.", fullyLoaded: true });
	setInspector(inspector);
	return installMockApi(snapshot, { headObject: vi.fn<BuckyApi["headObject"]>(async () => objectDetails) });
}
