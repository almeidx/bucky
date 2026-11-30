/* @vitest-environment happy-dom */
import { toast } from "sonner";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { ObjectRow } from "../../../../shared/types.js";
import { getDialogState } from "../../state/dialogStore.js";
import { type ObjectDetailsRequestState, setObjectDetailsRequest } from "../../state/requestLifecycleStore.js";
import { connectionId } from "../../test/appTestFixtures.js";
import {
	calculateSelectedFolderSize,
	copyBucketName,
	copyInspectorField,
	copyShownObjectKey,
	copyShownObjectS3Uri,
	openShownObjectMetadataDialog,
	openShownObjectPresignDialog,
	openShownObjectTagsDialog,
	previewShownObject,
} from "./inspectorActions.js";
import { objectDetails, seedSelection, selectedRow } from "./inspectorTestHelpers.js";

const otherRow: ObjectRow = { ...selectedRow, id: "object:README.md", key: "README.md" };

const folderRow: ObjectRow = {
	id: "prefix:docs/archive/",
	type: "prefix",
	key: "docs/archive/",
	displayName: "archive",
};

const guardedActions: Array<{
	name: string;
	dispatch: () => void;
	expectEffect: (api: BuckyApi) => void;
}> = [
	{
		name: "openShownObjectMetadataDialog",
		dispatch: openShownObjectMetadataDialog,
		expectEffect: () => expect(getDialogState()).toMatchObject({ kind: "metadata", key: objectDetails.key }),
	},
	{
		name: "openShownObjectPresignDialog",
		dispatch: openShownObjectPresignDialog,
		expectEffect: () => expect(getDialogState()).toMatchObject({ kind: "presign", key: objectDetails.key }),
	},
	{
		name: "previewShownObject",
		dispatch: previewShownObject,
		expectEffect: (api) =>
			expect(api.preview).toHaveBeenCalledWith(
				expect.objectContaining({ bucket: objectDetails.bucket, key: objectDetails.key }),
			),
	},
	{
		name: "openShownObjectTagsDialog",
		dispatch: openShownObjectTagsDialog,
		expectEffect: () => expect(getDialogState()).toMatchObject({ kind: "tags", key: objectDetails.key }),
	},
	{
		name: "copyShownObjectKey",
		dispatch: copyShownObjectKey,
		expectEffect: () => expect(navigator.clipboard.writeText).toHaveBeenCalledWith(objectDetails.key),
	},
	{
		name: "copyShownObjectS3Uri",
		dispatch: copyShownObjectS3Uri,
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

describe("inspector actions", () => {
	it.each(guardedActions)("$name runs only once inspector details are loaded", async ({ dispatch, expectEffect }) => {
		const absent = seedSelection();
		dispatch();

		expect(absent.headObject).not.toHaveBeenCalled();
		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();

		const loaded = seedSelection(objectDetails);
		dispatch();

		await vi.waitFor(() => expectEffect(loaded));
	});

	it.each([
		{
			name: "details that do not match the current selection",
			seed: () => seedSelection(objectDetails, otherRow),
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

		copyShownObjectKey();

		expect(navigator.clipboard.writeText).not.toHaveBeenCalled();
	});

	it("resolves the inspector against the selection when an action fires", () => {
		seedSelection(objectDetails);
		copyShownObjectKey();
		expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);

		seedSelection(objectDetails, otherRow);
		copyShownObjectKey();

		expect(navigator.clipboard.writeText).toHaveBeenCalledTimes(1);
	});

	it("copies a field value and names the field in the confirmation", async () => {
		seedSelection(objectDetails);

		copyInspectorField("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith('"d41d8cd98f00b204e9800998ecf8427e"');
		await vi.waitFor(() => expect(toast.success).toHaveBeenCalledWith("ETag copied"));
	});

	it("copies the active tab's bucket name", () => {
		seedSelection();

		copyBucketName();

		expect(navigator.clipboard.writeText).toHaveBeenCalledWith(objectDetails.bucket);
	});

	it("calculates the size of the selected folders", () => {
		const api = seedSelection(undefined, folderRow);

		calculateSelectedFolderSize();

		expect(api.calculateFolderSize).toHaveBeenCalledWith({
			connectionId,
			bucket: objectDetails.bucket,
			prefix: folderRow.key,
		});
	});
});
