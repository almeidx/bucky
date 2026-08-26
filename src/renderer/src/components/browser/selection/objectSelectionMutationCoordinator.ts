import type { ConnectionSelectionSource } from "../../../state/dialogSources.js";

export interface ObjectSelectionMutationCoordinator {
  committedSelection?: {
    effectsApplied: boolean;
    rowIds: string[];
    source: ConnectionSelectionSource;
  };
  mutationQueue: Promise<void>;
  selectionIntent?: {
    rowIds: string[];
    source: ConnectionSelectionSource;
    version: number;
  };
  selectionIntentVersion: number;
}

export function createObjectSelectionMutationCoordinator(): ObjectSelectionMutationCoordinator {
  return {
    mutationQueue: Promise.resolve(),
    selectionIntentVersion: 0,
  };
}
