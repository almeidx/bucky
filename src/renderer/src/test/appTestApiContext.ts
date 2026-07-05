import type { AppState, RendererSnapshot } from "../../../shared/types.js";

export interface AppTestApiContext {
  readonly snapshot: RendererSnapshot;
  currentSnapshot(): RendererSnapshot;
  getCurrentState(): AppState;
  setCurrentState(next: AppState): void;
}

export function createAppTestApiContext(snapshot: RendererSnapshot): AppTestApiContext {
  let currentState = snapshot.state;
  return {
    snapshot,
    currentSnapshot: () => ({
      ...snapshot,
      state: currentState,
    }),
    getCurrentState: () => currentState,
    setCurrentState: (next) => {
      currentState = next;
    },
  };
}
