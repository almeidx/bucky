import type { ConnectionId } from "../../../shared/types.js";
import type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";

export async function runPaletteDynamicCommand(
  context: PaletteCommandRunnerContext,
  value: string,
): Promise<boolean> {
  if (value.startsWith("connection:")) {
    await context.selectConnection(value.slice("connection:".length) as ConnectionId);
    return true;
  }
  if (value.startsWith("bucket:")) {
    await context.chooseBucket(value.slice("bucket:".length));
    return true;
  }
  if (value.startsWith("jump:")) {
    await context.jumpPath(value.slice("jump:".length));
    return true;
  }
  return false;
}
