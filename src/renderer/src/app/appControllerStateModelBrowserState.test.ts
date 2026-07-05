import { describe, expect, it } from "vitest";
import { buildAppControllerStateModel } from "./appControllerStateModel.js";
import { readyStateModelScenario } from "./appControllerStateModelTestHelpers.js";

describe("appControllerStateModel browser state", () => {
  it("leaves browser render state out of the readiness marker", () => {
    const { options } = readyStateModelScenario();

    const model = buildAppControllerStateModel(options);

    expect(model.ready).toBe(true);
    expect(model).not.toHaveProperty("browserState");
  });
});
