import { describe, expect, it } from "vitest";
import type { ImportCandidate } from "../../../../../shared/types.js";
import { buildConnectionImportSectionModel } from "./connectionImportSectionModel.js";

describe("connectionImportSectionModel", () => {
	it("disables scanning when no import source is readable", () => {
		expect(buildConnectionImportSectionModel({ importAvailable: false, importLoading: false }).scanButton).toEqual({
			ariaLabel: "Import connections",
			disabled: true,
			label: "Import unavailable",
			loading: false,
		});
	});

	it("builds a redacted HTTP import warning", () => {
		expect(
			buildConnectionImportSectionModel({
				importAvailable: true,
				importHttpWarningCandidate: candidate({
					displayName: "Local object store",
					endpoint:
						"HTTP://AKIA_IMPORT:RAW_IMPORT_SECRET@127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE&safe=1",
					id: "rclone:local",
				}),
				importLoading: false,
				importingCandidateId: "rclone:local",
			}).httpWarning,
		).toEqual({
			endpointPreview: "http://127.0.0.1:9000",
			message:
				"Local object store uses an unencrypted HTTP endpoint. Imported credentials may be sent without TLS when this connection is used.",
		});
	});
});

function candidate(patch: Partial<ImportCandidate> = {}): ImportCandidate {
	return {
		displayName: "AWS prod",
		hasSecret: true,
		id: "aws:prod",
		profileName: "prod",
		region: "us-east-1",
		source: "aws",
		...patch,
	};
}
