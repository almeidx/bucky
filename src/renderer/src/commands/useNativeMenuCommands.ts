import { useEffect, useRef } from "react";
import type { BuckyApi } from "../../../preload/api.js";
import { hasOpenAppTransientSurfaceElement } from "../shortcuts/appKeyboardShortcutSurfaceGuards.js";
import {
  type NativeMenuCommandRunnerContext,
  runNativeMenuCommand,
} from "./nativeMenuCommandRunner.js";

interface NativeMenuCommandOptions extends NativeMenuCommandRunnerContext {
  api: BuckyApi;
}

export function useNativeMenuCommands(options: NativeMenuCommandOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    return options.api.onNativeMenuCommand((command) => {
      const current = optionsRef.current;
      void runNativeMenuCommand(
        {
          ...current,
          transientSurfaceOpen:
            current.transientSurfaceOpen ||
            hasOpenAppTransientSurfaceElement(typeof document === "undefined" ? null : document),
        },
        command,
      );
    });
  }, [options.api]);
}
