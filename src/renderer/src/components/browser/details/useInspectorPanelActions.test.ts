import { describe, expect, it, vi } from "vitest";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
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

const guardedActions: Array<{
	name: keyof InspectorPanelActions;
	dispatch: (actions: InspectorPanelActions) => void;
	target: (options: InspectorPanelActionsOptions) => unknown;
	expectedArgs: unknown[];
}> = [
	{
		name: "onMetadata",
		dispatch: (actions) => actions.onMetadata(),
		target: (options) => options.openMetadataDialog,
		expectedArgs: [objectDetails.key],
	},
	{
		name: "onPresign",
		dispatch: (actions) => actions.onPresign(),
		target: (options) => options.openPresignDialog,
		expectedArgs: [objectDetails.key],
	},
	{
		name: "onPreview",
		dispatch: (actions) => actions.onPreview(),
		target: (options) => options.previewObject,
		expectedArgs: [objectDetails.key],
	},
	{
		name: "onTags",
		dispatch: (actions) => actions.onTags(),
		target: (options) => options.openTagsDialog,
		expectedArgs: [objectDetails.key],
	},
	{
		name: "onCopyRawKey",
		dispatch: (actions) => actions.onCopyRawKey(),
		target: (options) => options.copyInspectorRawKey,
		expectedArgs: [],
	},
	{
		name: "onCopyS3Uri",
		dispatch: (actions) => actions.onCopyS3Uri(),
		target: (options) => options.copyInspectorS3Uri,
		expectedArgs: [],
	},
];

describe("useInspectorPanelActions", () => {
	it.each(guardedActions)("$name runs only once inspector details are loaded", ({ dispatch, target, expectedArgs }) => {
		const loaded = inspectorOptions({ inspector: objectDetails });
		dispatch(useInspectorPanelActions(loaded));

		expect(target(loaded)).toHaveBeenCalledWith(...expectedArgs);

		const absent = inspectorOptions();
		dispatch(useInspectorPanelActions(absent));

		expect(target(absent)).not.toHaveBeenCalled();
	});

	it("retries detail loading for the requested key without loaded details", () => {
		const options = inspectorOptions();

		useInspectorPanelActions(options).onRetryDetails(objectDetails.key);

		expect(options.loadInspector).toHaveBeenCalledWith(objectDetails.key);
	});

	it("copies inspector fields with the label and value bound at dispatch", () => {
		const options = inspectorOptions();

		useInspectorPanelActions(options).onCopyField("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');

		expect(options.copyInspectorField).toHaveBeenCalledWith("ETag", '"d41d8cd98f00b204e9800998ecf8427e"');
	});
});

function inspectorOptions({
	inspector,
}: {
	inspector?: HeadObjectDetails;
} = {}): InspectorPanelActionsOptions {
	return {
		inspector: () => inspector,
		calculateFolderSize: vi.fn<InspectorPanelActionsOptions["calculateFolderSize"]>(),
		copyBucketName: vi.fn<() => void>(),
		copyInspectorField: vi.fn<InspectorPanelActionsOptions["copyInspectorField"]>(),
		copyInspectorRawKey: vi.fn<() => void>(),
		copyInspectorS3Uri: vi.fn<() => void>(),
		copySelection: vi.fn<InspectorPanelActionsOptions["copySelection"]>(),
		loadInspector: vi.fn<(key: string) => void>(),
		openMetadataDialog: vi.fn<(key: string) => void>(),
		openPresignDialog: vi.fn<(key: string) => void>(),
		openRenameDialog: vi.fn<() => void>(),
		openTagsDialog: vi.fn<(key: string) => void>(),
		previewObject: vi.fn<(key: string) => void>(),
		requestDelete: vi.fn<() => void>(),
		requestDownload: vi.fn<() => void>(),
	};
}
