import { describe, expect, it } from "vitest";
import type { ConnectionId, TabId } from "../../../../../shared/types.js";
import type { DialogState } from "../../../state/dialogState.js";
import { isConfirmDeleteDisabled } from "./ConfirmDeleteDialog.js";

describe("delete confirmation gating", () => {
	it("enables plain delete confirmations and gates typed delete confirmations", () => {
		expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "plain" }))).toBe(false);
		expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "plain", versioningStatus: "checking" }))).toBe(true);
		expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "typed", typed: "wrong/" }))).toBe(true);
		expect(isConfirmDeleteDisabled(confirmDeleteDialog({ level: "typed", typed: "logs/" }))).toBe(false);
	});
});

function confirmDeleteDialog({
	level,
	typed = "",
	versioningStatus = "unversioned",
}: {
	level: "plain" | "typed";
	typed?: string;
	versioningStatus?: "checking" | "unversioned";
}): Extract<DialogState, { kind: "confirm-delete" }> {
	return {
		kind: "confirm-delete",
		attemptId: 1,
		keys: [],
		plan: {
			level,
			message: "Delete logs?",
			objectCount: 0,
			prefixCount: 1,
			preview: [{ key: "logs/", type: "Prefix" }],
			remainingCount: 0,
			typedValue: level === "typed" ? "logs/" : undefined,
			versioningStatus,
		},
		prefixes: ["logs/"],
		rows: [{ id: "prefix:logs/", key: "logs/", type: "prefix", displayName: "logs" }],
		source: {
			bucket: "example-backups",
			connectionId: "connection-1" as ConnectionId,
			prefix: "",
			tabId: "tab-1" as TabId,
		},
		typed,
		versioningStatus,
	};
}
