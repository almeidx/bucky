import { describe, expect, it } from "vitest";
import { areMetadataDialogValuesEqual } from "../../../state/dialogState.js";
import { makeMetadataDialog, metadataDialogSource } from "./metadataDialogStateTestFixtures.js";
import {
	metadataDialogHasChanges,
	metadataDialogHasDuplicateUserMetadata,
	metadataDialogHasInvalidUserMetadata,
	metadataDialogOperationalWarnings,
	metadataDialogUserMetadataWarnings,
	metadataDialogWarnings,
	metadataDialogWithFormValues,
	metadataValuesFromDetails,
	metadataValuesFromDialog,
} from "./metadataRewriteValues.js";

describe("metadataRewriteValues", () => {
	it("normalizes metadata dialog values", () => {
		expect(
			metadataValuesFromDialog(
				makeMetadataDialog({
					contentType: " application/json ",
					userMetadata: "Owner=ops\nproject=bucky",
				}),
			),
		).toEqual({
			contentType: "application/json",
			contentDisposition: undefined,
			contentEncoding: undefined,
			cacheControl: undefined,
			userMetadata: { Owner: "ops", project: "bucky" },
		});
	});

	it("builds metadata values from object details", () => {
		expect(
			metadataValuesFromDetails({
				bucket: metadataDialogSource.bucket,
				key: "logs/app.json",
				escapedKey: "logs/app.json",
				s3Uri: "s3://example-backups/logs/app.json",
				size: 10,
				contentType: " text/plain ",
				metadata: { Owner: "ops" },
			}),
		).toEqual({
			contentType: "text/plain",
			contentDisposition: undefined,
			contentEncoding: undefined,
			cacheControl: undefined,
			userMetadata: { Owner: "ops" },
		});
	});

	it("compares metadata values with stable user-metadata key ordering", () => {
		expect(
			areMetadataDialogValuesEqual(
				{
					contentType: "application/json",
					userMetadata: { owner: "ops", project: "bucky" },
				},
				{
					contentType: "application/json",
					userMetadata: { project: "bucky", owner: "ops" },
				},
			),
		).toBe(true);
		expect(
			areMetadataDialogValuesEqual(
				{ contentType: "application/json", userMetadata: { owner: "ops" } },
				{ contentType: "text/plain", userMetadata: { owner: "ops" } },
			),
		).toBe(false);
	});
});

describe("metadata rewrite validation", () => {
	it("detects unchanged metadata without presenting it as a validation warning", () => {
		const dialog = makeMetadataDialog({
			contentType: " application/json ",
			userMetadata: "Owner=ops\nproject=bucky",
			original: {
				contentType: "application/json",
				userMetadata: { Owner: "ops", project: "bucky" },
			},
		});

		expect(metadataDialogHasChanges(dialog)).toBe(false);
		expect(metadataDialogWarnings(dialog)).toEqual([]);
	});

	it("allows metadata rewrites that clear existing values", () => {
		const dialog = makeMetadataDialog({
			original: {
				contentType: "application/json",
				userMetadata: { owner: "ops" },
			},
		});

		expect(metadataDialogHasChanges(dialog)).toBe(true);
		expect(metadataDialogWarnings(dialog)).toEqual([]);
	});

	it("detects duplicate and invalid metadata keys", () => {
		const duplicateDialog = makeMetadataDialog({ userMetadata: "Owner=ops\nowner=dev" });
		const invalidDialog = makeMetadataDialog({ userMetadata: "=missing" });

		expect(metadataDialogHasDuplicateUserMetadata(duplicateDialog)).toBe(true);
		expect(metadataDialogWarnings(duplicateDialog)).toContain(
			"User metadata keys are case-insensitive and must be unique.",
		);
		expect(metadataDialogHasInvalidUserMetadata(invalidDialog)).toBe(true);
		expect(metadataDialogUserMetadataWarnings(duplicateDialog)).toEqual([
			"User metadata keys are case-insensitive and must be unique.",
		]);
		expect(metadataDialogUserMetadataWarnings(invalidDialog)).toEqual(["User metadata keys cannot be empty."]);
		expect(metadataDialogOperationalWarnings(duplicateDialog)).not.toContain(
			"User metadata keys are case-insensitive and must be unique.",
		);
		expect(metadataDialogOperationalWarnings(duplicateDialog)).toEqual([]);
	});
});

describe("metadata rewrite form values", () => {
	it("projects form values back into a metadata dialog shape", () => {
		expect(
			metadataDialogWithFormValues(makeMetadataDialog(), {
				cacheControl: "max-age=3600",
				contentDisposition: "attachment",
				contentEncoding: "br",
				contentType: "application/vnd.bucky+json",
				userMetadata: "team=platform",
			}),
		).toMatchObject({
			cacheControl: "max-age=3600",
			contentDisposition: "attachment",
			contentEncoding: "br",
			contentType: "application/vnd.bucky+json",
			userMetadata: "team=platform",
		});
	});
});
