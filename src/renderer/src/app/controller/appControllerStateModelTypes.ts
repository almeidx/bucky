import type { RendererSnapshot } from "../../../../shared/types.js";

export interface AppControllerStateModel {
  ready: boolean;
}

export interface AppControllerStateModelOptions {
  snapshot?: RendererSnapshot;
}
