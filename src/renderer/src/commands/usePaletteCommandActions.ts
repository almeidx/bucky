import { runPaletteCommandAction } from "./paletteCommandRunner.js";
import { type PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";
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
    if (value === "new-tab") {
      window.setTimeout(() => {
        const activeTab = document.querySelector<HTMLElement>('[role="tab"][aria-selected="true"]');
        activeTab?.focus();
        activeTab?.scrollIntoView({ block: "nearest", inline: "nearest" });
      });
    }
  }

  return { runPaletteAction };
}
