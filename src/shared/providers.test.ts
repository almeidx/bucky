import { describe, expect, it } from "vitest";
import { CUSTOM_PROVIDER_TEMPLATE, getProviderTemplate } from "./providerTemplates.js";

describe("provider templates", () => {
	it("falls back to the custom provider without depending on template order", () => {
		expect(getProviderTemplate("unknown-provider")).toBe(CUSTOM_PROVIDER_TEMPLATE);
		expect(CUSTOM_PROVIDER_TEMPLATE.id).toBe("custom");
	});
});
