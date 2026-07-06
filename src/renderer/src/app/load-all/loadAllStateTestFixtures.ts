import type { ObjectRow } from "../../../../shared/types.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";

export function objectPage(patch: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    rows: objectRows(1),
    continuationToken: "next",
    isTruncated: true,
    loading: false,
    status: "Loaded.",
    fullyLoaded: false,
    ...patch,
  };
}

export function objectRows(count: number): ObjectRow[] {
  return Array.from({ length: count }, (_item, index) => ({
    displayName: `row-${index}.txt`,
    id: `object:row-${index}.txt`,
    key: `row-${index}.txt`,
    type: "object" as const,
  }));
}
