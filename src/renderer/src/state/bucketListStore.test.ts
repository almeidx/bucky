import { describe, expect, it } from "vitest";
import type { BucketSummary } from "../../../shared/types.js";
import { bucketListStore, resetBucketList, setBucketListNotice, setBuckets } from "./bucketListStore.js";

const bucketSummary: BucketSummary = {
	manuallyPinned: false,
	name: "example-backups",
	status: "verified",
};

function seedBucketList(): void {
	setBuckets([bucketSummary]);
	setBucketListNotice({ kind: "loading", message: "Loading buckets." });
}

describe("bucketListStore", () => {
	it("preserves the current state object for no-op functional updates", () => {
		seedBucketList();
		const previous = bucketListStore.state;

		setBuckets((current) => current);
		setBucketListNotice((current) => current);

		expect(bucketListStore.state).toBe(previous);
	});

	it("updates and resets bucket list state", () => {
		seedBucketList();

		expect(bucketListStore.state).toEqual({
			bucketListNotice: { kind: "loading", message: "Loading buckets." },
			buckets: [bucketSummary],
		});

		setBuckets((current) => [...current, { manuallyPinned: true, name: "manual-archive", status: "unverified" }]);
		setBucketListNotice({
			kind: "error",
			message: "ListBuckets denied.",
			title: "Bucket refresh failed",
		});

		expect(bucketListStore.state.buckets.map((item) => item.name)).toEqual(["example-backups", "manual-archive"]);
		expect(bucketListStore.state.bucketListNotice?.title).toBe("Bucket refresh failed");

		resetBucketList();

		expect(bucketListStore.state).toEqual({ buckets: [] });
	});
});
