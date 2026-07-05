import { runPaletteConnectionCommand } from "./paletteConnectionCommandRunner.js";
import { runPaletteDynamicCommand } from "./paletteDynamicCommandRunner.js";
import { runPaletteObjectCommand } from "./paletteObjectCommandRunner.js";
import type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";
import { runPaletteWorkspaceCommand } from "./paletteWorkspaceCommandRunner.js";

export type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";

export async function runPaletteCommandAction(
  context: PaletteCommandRunnerContext,
  value: string,
): Promise<void> {
  if (await runPaletteWorkspaceCommand(context, value)) {
    return;
  }
  if (await runPaletteConnectionCommand(context, value)) {
    return;
  }
  if (await runPaletteObjectCommand(context, value)) {
    return;
  }
  await runPaletteDynamicCommand(context, value);
}
