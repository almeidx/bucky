import type { BrowseTabState, ObjectRow } from "../../../../shared/types.js";
import type { AppInteractionEffectsOptions } from "../effects/appInteractionEffectTypes.js";

export type AppCommandSurfaceActionsOptions = Pick<
  AppInteractionEffectsOptions,
  "commandActions" | "navigationActions" | "objectActions" | "objectSelection"
> & {
  focusPathInput(): void;
};

// The native menu still renders from these: it pushes command enablement to the
// main process, so it needs them as values rather than as a call-time read.
export type AppNativeMenuSurfaceCommandsOptions = AppCommandSurfaceActionsOptions &
  Pick<AppInteractionEffectsOptions, "api"> & {
    activeTab?: BrowseTabState;
    selectedRows: ObjectRow[];
  };
