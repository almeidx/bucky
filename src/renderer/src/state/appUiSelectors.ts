import { useSelector } from "@tanstack/react-store";
import type { ConnectionId } from "../../../shared/types.js";
import { appUiStore, type AppUiState, type OpeningBucketTarget } from "./appUiStoreCore.js";

export function useAppUiState(): AppUiState {
  return useSelector(appUiStore);
}

export function useDraggingUpload(): boolean {
  return useSelector(appUiStore, (state) => state.draggingUpload);
}

export function useOpeningBucket(): OpeningBucketTarget | undefined {
  return useSelector(appUiStore, (state) => state.openingBucket);
}

export function useStartupError(): string | undefined {
  return useSelector(appUiStore, (state) => state.startupError);
}

export function useSwitchingConnectionId(): ConnectionId | undefined {
  return useSelector(appUiStore, (state) => state.switchingConnectionId);
}

export function useTestingConnectionId(): ConnectionId | undefined {
  return useSelector(appUiStore, (state) => state.testingConnectionId);
}
