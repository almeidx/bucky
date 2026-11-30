import { describe, expect, it } from "vitest";
import type { HeadObjectDetails } from "../../../../../shared/types.js";
import { buildInspectorDetailsModel, type InspectorDetailsSection } from "./inspectorDetailsModel.js";

describe("inspectorDetailsModel", () => {
	it("builds ordered fields for complete object details", () => {
		const model = buildInspectorDetailsModel(
			headDetails({
				cacheControl: "max-age=3600",
				checksum: { sha256: "abc123" },
				contentDisposition: "attachment",
				contentEncoding: "gzip",
				detectedRegion: "us-east-1",
				etag: '"abc-2"',
				lastModified: "2026-06-21T12:34:56.000Z",
				metadata: { owner: "ops" },
				storageClass: "STANDARD",
				tags: { env: "prod" },
				versioningWarning: "This bucket is versioned.",
			}),
		);

		expect(model.title).toBe("manifest.json");
		expect(model.kindLabel).toBe("JSON file");
		expect(model.versioningWarning).toBe("This bucket is versioned.");
		expect(fieldsOf(model)).toEqual([
			{ label: "Bucket", value: "example-backups" },
			{ label: "Size", value: "3.40 KiB" },
			{ label: "Last modified", value: "2026-06-21 12:34:56" },
			{ label: "Content type", value: "application/json" },
			{ label: "Storage class", value: "STANDARD" },
			{ label: "Key", value: "manifest.json" },
			{ label: "S3 URI", value: "s3://example-backups/manifest.json" },
			{ label: "Content disposition", value: "attachment" },
			{ label: "Content encoding", value: "gzip" },
			{ label: "Cache control", value: "max-age=3600" },
			{ label: "ETag", value: '"abc-2"' },
			{ copyable: false, label: "ETag note", value: "Multipart ETag; not a whole-file MD5 checksum." },
			{ label: "Checksums", value: "SHA256=abc123" },
			{ label: "Bucket region", value: "us-east-1" },
			{ label: "User metadata", value: "owner=ops" },
			{ label: "Tags", value: "env=prod" },
		]);
		expect(model.sections.map((section) => section.title)).toEqual([
			"Overview",
			"Object address",
			"HTTP metadata",
			"Integrity",
			"Provider data",
		]);
	});

	it("omits optional fields and empty integrity or provider sections", () => {
		const model = buildInspectorDetailsModel(
			headDetails({
				size: undefined,
				lastModified: undefined,
				contentType: undefined,
				storageClass: undefined,
				contentDisposition: undefined,
				contentEncoding: undefined,
				cacheControl: undefined,
				etag: undefined,
				checksum: undefined,
				metadata: {},
				detectedRegion: undefined,
				tags: undefined,
			}),
		);

		expect(fieldsOf(model)).toEqual([
			{ label: "Bucket", value: "example-backups" },
			{ label: "Key", value: "manifest.json" },
			{ label: "S3 URI", value: "s3://example-backups/manifest.json" },
		]);
		expect(model.sections.map((section) => section.title)).toEqual(["Overview", "Object address"]);
	});

	it("shows empty tag objects as None", () => {
		const model = buildInspectorDetailsModel(headDetails({ tags: {} }));

		expect(fieldValue(model, "Tags")).toBe("None");
	});

	it("uses the basename for the title and parent prefix for context", () => {
		const model = buildInspectorDetailsModel(
			headDetails({
				key: "backups/database/manifest.json",
				escapedKey: "backups/database/manifest.json",
			}),
		);

		expect(model.title).toBe("manifest.json");
		expect(model.subtitle).toBe("example-backups · backups/database/");
	});

	it("uses escaped display text without adding a redundant escaped-key row", () => {
		const model = buildInspectorDetailsModel(
			headDetails({
				key: " \u001b[31m\nreport.txt ",
				escapedKey: "\\u0020\\u001b[31m\\nreport.txt\\u0020",
			}),
		);

		expect(model.title).toBe("\\u0020\\u001b[31m\\nreport.txt\\u0020");
		expect(fieldValue(model, "Key")).toBe("\\u0020\\u001b[31m\\nreport.txt\\u0020");
		expect(fieldsOf(model).map((field) => field.label)).not.toContain("Escaped key");
	});

	it("keeps data fields copyable and excludes the multipart ETag note", () => {
		const multipart = buildInspectorDetailsModel(headDetails({ etag: '"3fb17d47-1"' }));
		const note = fieldsOf(multipart).find((field) => field.label === "ETag note");
		expect(note?.copyable).toBe(false);
		for (const field of fieldsOf(multipart).filter((candidate) => candidate !== note)) {
			expect(field.copyable ?? true).toBe(true);
		}

		const singlePart = buildInspectorDetailsModel(headDetails({ etag: '"d41d8cd98f00b204e9800998ecf8427e"' }));
		expect(fieldsOf(singlePart).find((field) => field.label === "ETag note")).toBeUndefined();
		expect(fieldsOf(singlePart).find((field) => field.label === "ETag")?.copyable ?? true).toBe(true);
	});
});

function headDetails(patch: Partial<HeadObjectDetails> = {}): HeadObjectDetails {
	return {
		bucket: "example-backups",
		contentType: "application/json",
		escapedKey: "manifest.json",
		key: "manifest.json",
		metadata: {},
		s3Uri: "s3://example-backups/manifest.json",
		size: 3481,
		...patch,
	};
}

function fieldsOf(model: { sections: InspectorDetailsSection[] }): InspectorDetailsSection["fields"] {
	return model.sections.flatMap((section) => section.fields);
}

function fieldValue(model: { sections: InspectorDetailsSection[] }, label: string): string {
	return fieldsOf(model).find((field) => field.label === label)?.value ?? "";
}
