import { describe, expect, it } from "vitest";
import { themeModeFromValue, themeModeLabel } from "./themeModeStore.js";

describe("themeModeStore", () => {
	it("labels theme modes for toolbar and palette surfaces", () => {
		expect(themeModeLabel("system")).toBe("System");
		expect(themeModeLabel("light")).toBe("Light");
		expect(themeModeLabel("dark")).toBe("Dark");
	});

	it("accepts only supported theme values", () => {
		expect(themeModeFromValue("system")).toBe("system");
		expect(themeModeFromValue("light")).toBe("light");
		expect(themeModeFromValue("dark")).toBe("dark");
		expect(themeModeFromValue("contrast")).toBeUndefined();
		expect(themeModeFromValue(null)).toBeUndefined();
	});
});
