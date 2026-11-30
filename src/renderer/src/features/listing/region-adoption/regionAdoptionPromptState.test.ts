/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionMetadata, NormalizedError } from "../../../../../shared/types.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import { promptForRegionAdoption } from "./regionAdoptionPromptState.js";

const loadingPage: ObjectPageState = {
	rows: [],
	isTruncated: false,
	loading: true,
	status: "Loading prefix.",
	fullyLoaded: false,
};

function retryTab(overrides: Partial<BrowseTabState> = {}): BrowseTabState {
	return {
		bucket: "example-backups",
		connectionId,
		filterText: "",
		id: tabId,
		loaded: true,
		prefix: "logs/",
		selectedKeys: [],
		...overrides,
	};
}

function connection(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
	return {
		...makeSnapshot(makeState()).config.connections[0]!,
		bucketRegions: { "archive-bucket": "us-west-1" },
		...overrides,
	};
}

function regionError(overrides: Partial<NormalizedError> = {}): NormalizedError {
	return {
		category: "region-mismatch",
		correctRegion: "eu-west-1",
		hint: "Adopt the detected bucket region.",
		message: "The bucket appears to live in a different region.",
		title: "Bucket region mismatch",
		...overrides,
	};
}

function setConnection(overrides: Partial<ConnectionMetadata> | undefined, tab: BrowseTabState): void {
	const snapshot = makeSnapshot(makeState(tab));
	setRendererSnapshot({
		...snapshot,
		config: { ...snapshot.config, connections: overrides ? [connection(overrides)] : [] },
	});
	setObjectPage(loadingPage);
}

describe("promptForRegionAdoption", () => {
	it("opens the region mismatch dialog and reports the mismatch in the page status", () => {
		const tab = retryTab();
		setConnection({}, tab);

		const prompted = promptForRegionAdoption(regionError(), tab, {
			feedbackTarget: "field",
			retryPath: "s3://example-backups/logs/",
		});

		expect(prompted).toBe(true);
		expect(getDialogState()).toEqual({
			kind: "region-mismatch",
			connectionId,
			bucket: "example-backups",
			currentRegion: "us-east-1",
			correctRegion: "eu-west-1",
			feedbackTarget: "field",
			retryTab: tab,
			retryPath: "s3://example-backups/logs/",
		});
		expect(getObjectPage()).toEqual({
			...loadingPage,
			loading: false,
			status: "The bucket appears to live in a different region.",
		});
	});

	it("prompts for the bucket named by a path jump, against that bucket's remembered region", () => {
		const tab = retryTab();
		setConnection({}, tab);

		promptForRegionAdoption(regionError(), tab, { bucket: "archive-bucket", retryPath: "s3://archive-bucket/logs/" });

		expect(getDialogState()).toMatchObject({
			kind: "region-mismatch",
			bucket: "archive-bucket",
			currentRegion: "us-west-1",
			correctRegion: "eu-west-1",
			retryPath: "s3://archive-bucket/logs/",
		});
	});

	it.each<{
		name: string;
		connection?: Partial<ConnectionMetadata>;
		error?: Partial<NormalizedError>;
		options?: Parameters<typeof promptForRegionAdoption>[2];
		tab?: Partial<BrowseTabState>;
	}>([
		{ name: "retried adoption attempts", connection: {}, options: { regionAdoptionAttempted: true } },
		{ name: "non-region errors", connection: {}, error: { category: "network" } },
		{ name: "Cloudflare R2", connection: { provider: "cloudflare-r2", region: "auto" } },
		{ name: "MinIO", connection: { provider: "minio" } },
		{ name: "already remembered bucket regions", connection: { bucketRegions: { "example-backups": "eu-west-1" } } },
		{ name: "regions that differ only in case", connection: { region: "EU-WEST-1" } },
		{ name: "blank detected regions", connection: {}, error: { correctRegion: "   " } },
		{ name: "missing detected regions", connection: {}, error: { correctRegion: undefined } },
		{ name: "unknown connections", connection: undefined },
		{ name: "tabs without a bucket", connection: {}, tab: { bucket: undefined } },
	])("leaves the dialog and page alone for $name", ({ connection: overrides, error, options, tab: tabOverrides }) => {
		const tab = retryTab(tabOverrides);
		setConnection(overrides, tab);

		const prompted = promptForRegionAdoption(regionError(error), tab, options);

		expect(prompted).toBe(false);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(loadingPage);
	});
});
