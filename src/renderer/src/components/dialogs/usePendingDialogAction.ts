import { useCallback, useRef, useState } from "react";

export function usePendingDialogAction(action: () => void | Promise<void>): {
  pending: boolean;
  run(): Promise<void>;
} {
  const pendingRef = useRef(false);
  const [pending, setPending] = useState(false);

  const run = useCallback(async (): Promise<void> => {
    if (pendingRef.current) {
      return;
    }
    pendingRef.current = true;
    setPending(true);
    try {
      await action();
    } finally {
      pendingRef.current = false;
      setPending(false);
    }
  }, [action]);

  return { pending, run };
}
