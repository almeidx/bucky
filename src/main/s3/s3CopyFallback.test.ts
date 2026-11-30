import { describe, expect, it } from "vitest";
import { isUnsupportedProviderOperationError, isUnsupportedServerSideCopyError } from "./s3CopyFallback.js";

describe("s3CopyFallback provider error classification", () => {
	it("classifies unsupported copy errors from nested and cyclic provider details", () => {
		const nested = {
			message: "Provider rejected",
			$response: {
				body: "<Error><Code>NotImplemented</Code><Header>x-amz-copy-source</Header></Error>",
			},
		};
		expect(isUnsupportedServerSideCopyError(nested)).toBe(true);

		const cyclic: Record<string, unknown> = {
			code: "NotImplemented",
			operation: "UploadPartCopy",
		};
		cyclic.self = cyclic;
		expect(isUnsupportedServerSideCopyError(cyclic)).toBe(true);
		expect(isUnsupportedProviderOperationError("tagging directive is not supported")).toBe(true);
		expect(isUnsupportedServerSideCopyError(new Error("AccessDenied"))).toBe(false);
	});
});
