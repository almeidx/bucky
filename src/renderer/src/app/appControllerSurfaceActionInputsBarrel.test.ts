import { describe, expect, it } from "vitest";
import {
  buildSurfaceInteractionEffectsOptions,
  buildSurfaceWorkspaceTopBarActionsOptions,
} from "./appControllerSurfaceActionInputs.js";
import { buildSurfaceInteractionEffectsOptions as buildSurfaceInteractionEffectsOptionsSource } from "./appControllerSurfaceInteractionActionInputs.js";
import { buildSurfaceWorkspaceTopBarActionsOptions as buildSurfaceWorkspaceTopBarActionsOptionsSource } from "./appControllerSurfaceTopBarActionInputs.js";

describe("app controller surface action input barrel", () => {
  it("preserves the legacy surface action input export path", () => {
    expect(buildSurfaceInteractionEffectsOptions).toBe(buildSurfaceInteractionEffectsOptionsSource);
    expect(buildSurfaceWorkspaceTopBarActionsOptions).toBe(
      buildSurfaceWorkspaceTopBarActionsOptionsSource,
    );
  });
});
