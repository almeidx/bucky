import { describe, expectTypeOf, it } from "vitest";
import type {
  AppControllerShellActions,
  AppControllerShellActionsInput,
} from "./appControllerShellActions.js";
import type {
  AppControllerShellActions as AppControllerShellActionsSource,
  AppControllerShellActionsInput as AppControllerShellActionsInputSource,
} from "./appControllerShellActionTypes.js";

describe("appControllerShellActions contracts", () => {
  it("re-exports shell action contracts", () => {
    expectTypeOf<AppControllerShellActions>().toEqualTypeOf<AppControllerShellActionsSource>();
    expectTypeOf<AppControllerShellActionsInput>().toEqualTypeOf<AppControllerShellActionsInputSource>();
  });
});
