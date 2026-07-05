import { type RefObject } from "react";
import { useThrottledCallback } from "@tanstack/react-pacer/throttler";

const OBJECT_TABLE_PREFETCH_THRESHOLD_PX = 320;
const OBJECT_TABLE_SCROLL_THROTTLE_MS = 50;

export interface ObjectTablePrefetchScrollOptions {
  canPrefetch: boolean;
  scrollElementRef: RefObject<HTMLElement | null>;
  onPrefetch(): void;
}

export function useObjectTablePrefetchScroll({
  canPrefetch,
  scrollElementRef,
  onPrefetch,
}: ObjectTablePrefetchScrollOptions): () => void {
  return useThrottledCallback(
    () => {
      const element = scrollElementRef.current;
      if (!element || !canPrefetch) {
        return;
      }
      if (
        element.scrollTop + element.clientHeight >
        element.scrollHeight - OBJECT_TABLE_PREFETCH_THRESHOLD_PX
      ) {
        onPrefetch();
      }
    },
    {
      leading: true,
      trailing: true,
      wait: OBJECT_TABLE_SCROLL_THROTTLE_MS,
    },
  );
}
