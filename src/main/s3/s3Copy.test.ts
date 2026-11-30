import { describe, expect, it } from "vitest";
import { encodeCopySource, sdkStorageClass } from "./s3Copy.js";

describe("s3Copy request encoding", () => {
	it("normalizes storage classes and copy sources", () => {
		expect(sdkStorageClass(" deep-archive ")).toBe("DEEP_ARCHIVE");
		expect(sdkStorageClass("not-a-storage-class")).toBeUndefined();
		expect(encodeCopySource("bucket name", "folder/a b+c.txt")).toBe("bucket name/folder/a%20b%2Bc.txt");
	});
});
