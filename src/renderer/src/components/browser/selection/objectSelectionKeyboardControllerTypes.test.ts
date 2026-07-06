import { describe, expectTypeOf, it } from "vitest";
import { createObjectSelectionKeyboardController } from "./objectSelectionKeyboardController.js";
import type {
  ObjectSelectionKeyboardContext,
  ObjectSelectionKeyboardController,
} from "./objectSelectionKeyboardControllerTypes.js";

describe("object selection keyboard controller types", () => {
  it("matches the public controller factory contract", () => {
    expectTypeOf<
      Parameters<typeof createObjectSelectionKeyboardController>[0]
    >().toEqualTypeOf<ObjectSelectionKeyboardContext>();
    expectTypeOf<
      ReturnType<typeof createObjectSelectionKeyboardController>
    >().toEqualTypeOf<ObjectSelectionKeyboardController>();
  });
});
