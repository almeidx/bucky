import { describe, expect, it } from "vitest";
import { themeModeFromValue } from "./themeModeStore.js";

describe("themeModeStore", () => {
	it("accepts only supported theme values", () => {
		expect(themeModeFromValue("system")).toBe("system");
		expect(themeModeFromValue("light")).toBe("light");
		expect(themeModeFromValue("dark")).toBe("dark");
		expect(themeModeFromValue("contrast")).toBeUndefined();
		expect(themeModeFromValue(null)).toBeUndefined();
	});
});
