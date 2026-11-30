/* @vitest-environment happy-dom */
import { describe, expect, it } from "vitest";
import type { BrowseTabState, ConnectionMetadata, NormalizedError } from "../../../../../shared/types.js";
import { getDialogState } from "../../../state/dialogStore.js";
import { getObjectPage, type ObjectPageState, setObjectPage } from "../../../state/objectPageStore.js";
import { setRendererSnapshot } from "../../../state/rendererSnapshotStore.js";
import { connectionId, makeSnapshot, makeState, tabId } from "../../../test/appTestFixtures.js";
import {
	promptForRegionAdoption,
	regionAdoptionPromptState,
	shouldOfferRegionAdoption,
} from "./regionAdoptionPromptState.js";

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

describe("regionAdoptionPromptState", () => {
	it("builds prompt dialog state for adoptable region mismatch errors", () => {
		const tab = retryTab();

		expect(
			regionAdoptionPromptState({
				connections: [connection()],
				error: regionError(),
				retryTab: tab,
				options: { bucket: "archive-bucket", retryPath: "s3://archive-bucket/logs/" },
			}),
		).toEqual({
			dialog: {
				kind: "region-mismatch",
				connectionId,
				bucket: "archive-bucket",
				currentRegion: "us-west-1",
				correctRegion: "eu-west-1",
				retryTab: tab,
				retryPath: "s3://archive-bucket/logs/",
			},
			objectPageStatus: "The bucket appears to live in a different region.",
		});
	});

	it.each([
		{
			name: "retried adoption attempts",
			connections: () => [connection()],
			error: () => regionError(),
			options: { regionAdoptionAttempted: true },
		},
		{
			name: "non-region errors",
			connections: () => [connection()],
			error: () => regionError({ category: "network" }),
			options: undefined,
		},
		{
			name: "provider-inert regions",
			connections: () => [connection({ provider: "cloudflare-r2", region: "auto" })],
			error: () => regionError(),
			options: undefined,
		},
		{
			name: "already remembered bucket regions",
			connections: () => [connection({ bucketRegions: { "example-backups": "eu-west-1" } })],
			error: () => regionError(),
			options: undefined,
		},
		{
			name: "blank detected regions",
			connections: () => [connection()],
			error: () => regionError({ correctRegion: "   " }),
			options: undefined,
		},
	])("suppresses prompts for $name", ({ connections, error, options }) => {
		expect(
			regionAdoptionPromptState({
				connections: connections(),
				error: error(),
				retryTab: retryTab(),
				options,
			}),
		).toBeUndefined();
	});
});

describe("shouldOfferRegionAdoption", () => {
	it("suppresses adoption for missing inputs, regions that differ only in case, and MinIO", () => {
		expect(shouldOfferRegionAdoption(undefined, "reports", "eu-west-1")).toBe(false);
		expect(shouldOfferRegionAdoption(connection(), "", "eu-west-1")).toBe(false);
		expect(shouldOfferRegionAdoption(connection({ region: "EU-WEST-1" }), "reports", "eu-west-1")).toBe(false);
		expect(shouldOfferRegionAdoption(connection({ provider: "minio" }), "reports", "eu-west-1")).toBe(false);
	});
});

describe("promptForRegionAdoption", () => {
	it("opens the region mismatch dialog and reports the mismatch in the page status", () => {
		const tab = retryTab();
		setRendererSnapshot(makeSnapshot(makeState(tab)));
		setObjectPage(loadingPage);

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

	it("leaves the dialog and page alone when the error cannot be adopted", () => {
		const tab = retryTab();
		setRendererSnapshot(makeSnapshot(makeState(tab)));
		setObjectPage(loadingPage);

		const prompted = promptForRegionAdoption(regionError(), tab, { regionAdoptionAttempted: true });

		expect(prompted).toBe(false);
		expect(getDialogState()).toEqual({ kind: "none" });
		expect(getObjectPage()).toEqual(loadingPage);
	});
});
