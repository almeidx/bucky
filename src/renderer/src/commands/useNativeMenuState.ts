import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { BuckyApi } from "../../../preload/api.js";
import { buildNativeMenuState, type NativeMenuStateContext } from "./nativeMenuState.js";

interface NativeMenuStateOptions extends NativeMenuStateContext {
  api: Pick<BuckyApi, "setNativeMenuState">;
}

export function useNativeMenuState(options: NativeMenuStateOptions): void {
  const optionsRef = useRef(options);
  const lastStateKeyRef = useRef("");
  useLayoutEffect(() => {
    optionsRef.current = options;
  });

  const syncState = useCallback((): void => {
    const current = optionsRef.current;
    const root = typeof document === "undefined" ? null : document;
    const state = buildNativeMenuState(current, root?.activeElement ?? null, root);
    const stateKey = JSON.stringify(state);
    if (lastStateKeyRef.current !== stateKey) {
      lastStateKeyRef.current = stateKey;
      current.api.setNativeMenuState(state);
    }
  }, []);

  useEffect(syncState);

  useEffect(() => {
    if (typeof document === "undefined") {
      return;
    }
    let mounted = true;
    const syncAfterFocusChange = (): void => {
      queueMicrotask(() => {
        if (mounted) {
          syncState();
        }
      });
    };
    document.addEventListener("focusin", syncAfterFocusChange);
    document.addEventListener("focusout", syncAfterFocusChange);
    return () => {
      mounted = false;
      document.removeEventListener("focusin", syncAfterFocusChange);
      document.removeEventListener("focusout", syncAfterFocusChange);
    };
  }, [syncState]);
}
