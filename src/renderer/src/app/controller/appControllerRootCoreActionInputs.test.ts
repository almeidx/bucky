import { describe, expect, it } from "vitest";
import { buildAppControllerCoreActionsOptions } from "./appControllerActionInputs.js";
import { controllerOptions } from "./appControllerActionInputsTestHelpers.js";

describe("app controller root core action input builder", () => {
  it("projects root controller dependencies into core action options", () => {
    const options = controllerOptions();
    const rootOptions: Parameters<typeof buildAppControllerCoreActionsOptions>[0] = {
      api: options.api,
      browserRequests: options.browserRequests,
      refs: options.refs,
      store: options.store,
    };

    const input = buildAppControllerCoreActionsOptions(rootOptions);

    expect(input.api).toBe(options.api);
    expect(input.browserRequests).toBe(options.browserRequests);
    expect(input.refs).toEqual({ tableRef: options.refs.tableRef });
    expect(Object.keys(input.refs)).toEqual(["tableRef"]);
    expect(input.store).toBe(options.store);
    expect(input).not.toHaveProperty("state");
  });
});
