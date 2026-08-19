import type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";

export async function runPaletteConnectionCommand(
  context: PaletteCommandRunnerContext,
  value: string,
): Promise<boolean> {
  if (value === "new-connection") {
    context.openNewConnectionDialog();
    return true;
  }
  if (value === "add-manual-bucket") {
    context.openManualBucketDialog("command-palette");
    return true;
  }
  if (value === "edit-active-connection") {
    if (context.activeConnection) {
      context.openConnectionEditor(context.activeConnection);
    }
    return true;
  }
  if (value === "test-active-connection") {
    if (context.activeConnection) {
      context.openConnectionEditor(context.activeConnection);
      await context.testConnectionFromEditor(context.activeConnection);
    }
    return true;
  }
  if (value === "import-connections") {
    if (context.importAvailable) {
      await context.loadImportCandidates();
    }
    return true;
  }
  if (value === "refresh-buckets") {
    if (context.activeConnection) {
      await context.refreshBuckets(context.activeConnection);
    }
    return true;
  }
  return false;
}
