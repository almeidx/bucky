import {
  runPaletteCommandAction,
  type PaletteCommandRunnerContext,
} from "./commandActionRunners.js";
import { completeCommandPaletteAction } from "../state/commandPaletteStore.js";

type PaletteCommandActionsOptions = PaletteCommandRunnerContext;

export interface PaletteCommandActions {
  runPaletteAction(value: string): Promise<void>;
}

export function usePaletteCommandActions(
  options: PaletteCommandActionsOptions,
): PaletteCommandActions {
  async function runPaletteAction(value: string): Promise<void> {
    completeCommandPaletteAction();
    await runPaletteCommandAction(options, value);
  }

  return { runPaletteAction };
}
