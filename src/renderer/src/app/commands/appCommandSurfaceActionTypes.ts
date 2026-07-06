import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";

export type AppCommandSurfaceActionsOptions = Pick<
  AppInteractionEffectsOptions,
  "api" | "commandActions" | "navigationActions" | "objectActions" | "objectSelection"
> & {
  activeTab?: BrowseTabState;
  focusPathInput(): void;
  selectedRows: ObjectRow[];
};
