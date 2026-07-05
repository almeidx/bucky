import { useBrowserHistoryNavigation } from "../components/browser/useBrowserHistoryNavigation.js";
import type { AppInteractionEffectsOptions } from "./appInteractionEffectTypes.js";

type AppHistoryInteractionEffectsOptions = Pick<
  AppInteractionEffectsOptions,
  "cleanupActions" | "navigationActions"
>;

export function useAppHistoryInteractionEffects({
  cleanupActions,
  navigationActions,
}: AppHistoryInteractionEffectsOptions): void {
  useBrowserHistoryNavigation({
    cleanupActions,
    navigateHistory: navigationActions.navigateHistory,
  });
}
