import { describe, expect, it } from "vitest";
import { NO_COMMAND_FACTS, parseCommandFacts } from "./commands.js";

describe("command facts from the renderer", () => {
	it("accepts a complete renderer state", () => {
		const state = {
			...NO_COMMAND_FACTS,
			ready: true,
			activeTab: true,
			selectedRowCount: 2,
		};

		expect(parseCommandFacts(state)).toEqual(state);
	});

	it.each([
		{ name: "a missing payload", state: undefined },
		{ name: "a non-boolean flag", state: { ...NO_COMMAND_FACTS, ready: "yes" } },
		{ name: "a missing fact", state: { ...NO_COMMAND_FACTS, folderSizePending: undefined } },
		{ name: "a negative row count", state: { ...NO_COMMAND_FACTS, selectedRowCount: -1 } },
		{
			name: "a fractional row count",
			state: { ...NO_COMMAND_FACTS, loadedRowCount: 1.5 },
		},
	])("rejects renderer state with $name", ({ state }) => {
		expect(parseCommandFacts(state)).toBeUndefined();
	});
});
