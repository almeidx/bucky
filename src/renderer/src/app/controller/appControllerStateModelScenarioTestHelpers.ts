import type { AppControllerStateModelOptions } from "./appControllerStateModel.js";
import { rendererSnapshot } from "./appControllerStateModelTestFixtures.js";

export function modelOptions(
  overrides: Partial<AppControllerStateModelOptions> = {},
): AppControllerStateModelOptions {
  return {
    ...overrides,
  };
}

export function readyStateModelScenario() {
  const snapshot = rendererSnapshot({
    capabilities: { importAwsReadable: true, importRcloneReadable: false },
  });
  const options = modelOptions({
    snapshot,
  });

  return {
    options,
    snapshot,
  };
}
