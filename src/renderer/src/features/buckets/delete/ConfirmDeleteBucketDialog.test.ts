import { describe, expect, it } from "vitest";
import type { BucketSummary, ConnectionId, TabId } from "../../../../../shared/types.js";
import type { DialogState } from "../../../state/dialogState.js";
import { isDeleteBucketDisabled } from "./ConfirmDeleteBucketDialog.js";

const bucket: BucketSummary = {
	manuallyPinned: false,
	name: "example-backups",
	status: "verified",
};

describe("bucket delete confirmation gating", () => {
	it("requires the bucket name before enabling bucket deletion", () => {
		expect(isDeleteBucketDisabled(confirmDeleteBucketDialog(""))).toBe(true);
		expect(isDeleteBucketDisabled(confirmDeleteBucketDialog("example-backups"))).toBe(false);
	});
});

function confirmDeleteBucketDialog(typed: string): Extract<DialogState, { kind: "confirm-delete-bucket" }> {
	return {
		bucket,
		kind: "confirm-delete-bucket",
		source: {
			connectionId: "connection-1" as ConnectionId,
			tabId: "tab-1" as TabId,
		},
		typed,
	};
}
