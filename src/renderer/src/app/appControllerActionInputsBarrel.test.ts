import { describe, expect, it } from "vitest";
import {
  buildAppControllerCoreActionsOptions,
  buildAppControllerDomainActionsOptions,
  buildAppControllerShellActionsInput,
  buildAppControllerSurfaceActionsOptions,
} from "./appControllerActionInputs.js";
import { buildAppControllerCoreActionsOptions as buildAppControllerCoreActionsOptionsSource } from "./appControllerRootCoreActionInputs.js";
import { buildAppControllerDomainActionsOptions as buildAppControllerDomainActionsOptionsSource } from "./appControllerRootDomainActionInputs.js";
import { buildAppControllerShellActionsInput as buildAppControllerShellActionsInputSource } from "./appControllerRootShellActionInputs.js";
import { buildAppControllerSurfaceActionsOptions as buildAppControllerSurfaceActionsOptionsSource } from "./appControllerRootSurfaceActionInputs.js";

describe("appControllerActionInputs barrel", () => {
  it("re-exports the root action input builders", () => {
    expect(buildAppControllerCoreActionsOptions).toBe(buildAppControllerCoreActionsOptionsSource);
    expect(buildAppControllerDomainActionsOptions).toBe(
      buildAppControllerDomainActionsOptionsSource,
    );
    expect(buildAppControllerShellActionsInput).toBe(buildAppControllerShellActionsInputSource);
    expect(buildAppControllerSurfaceActionsOptions).toBe(
      buildAppControllerSurfaceActionsOptionsSource,
    );
  });
});
