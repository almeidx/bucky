import { useEffect, useRef } from "react";
import type { BuckyApi } from "../../../preload/api.js";
import {
  runNativeMenuCommand,
  type NativeMenuCommandRunnerContext,
} from "./commandActionRunners.js";

interface NativeMenuCommandOptions extends NativeMenuCommandRunnerContext {
  api: BuckyApi;
}

export function useNativeMenuCommands(options: NativeMenuCommandOptions): void {
  const optionsRef = useRef(options);
  optionsRef.current = options;

  useEffect(() => {
    return options.api.onNativeMenuCommand((command) => {
      void runNativeMenuCommand(optionsRef.current, command);
    });
  }, [options.api]);
}
