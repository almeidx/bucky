import type {
  AppControllerStateModel,
  AppControllerStateModelOptions,
} from "./appControllerStateModelTypes.js";

export type {
  AppControllerStateModel,
  AppControllerStateModelOptions,
} from "./appControllerStateModelTypes.js";

export function buildAppControllerStateModel(
  options: AppControllerStateModelOptions,
): AppControllerStateModel {
  return {
    ready: options.snapshot !== undefined,
  };
}
