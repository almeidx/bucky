import {
  isPlainF5RefreshShortcut,
  resolveAcceleratorShortcutCommands,
} from "./appKeyboardShortcutAcceleratorCommandPlan.js";
import { resolveObjectSelectionShortcutCommands } from "./appKeyboardShortcutObjectCommandPlan.js";
import { resolvePreviewShortcutCommands } from "./appKeyboardShortcutPreviewCommandPlan.js";
import { isAppTransientSurfaceOpen } from "./appKeyboardShortcutSurfaceGuards.js";
import type {
  AppKeyboardShortcutCommandPlan,
  AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";

export type {
  AppKeyboardShortcutCommand,
  AppKeyboardShortcutCommandPlan,
  AppKeyboardShortcutCommandPlanEvent,
  AppKeyboardShortcutCommandPlanOptions,
} from "./appKeyboardShortcutCommandTypes.js";

export function resolveAppKeyboardShortcutCommands(
  options: AppKeyboardShortcutCommandPlanOptions,
): AppKeyboardShortcutCommandPlan {
  if (options.transientSurfaceElementOpen || isAppTransientSurfaceOpen(options)) {
    return { commands: [], preventDefault: isPlainF5RefreshShortcut(options.event) };
  }

  const plans = [
    resolveObjectSelectionShortcutCommands(options),
    resolvePreviewShortcutCommands(options),
    resolveAcceleratorShortcutCommands(options),
  ];
  const commands = plans.flatMap((plan) => plan.commands);

  return {
    commands,
    preventDefault: plans.some((plan) => plan.preventDefault),
  };
}
