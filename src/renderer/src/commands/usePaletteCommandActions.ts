import type { ConnectionId } from "../../../shared/types.js";
import { completeCommandPaletteAction } from "../state/commandPaletteStore.js";
import type {
  PaletteCommandRunnerContext,
  PaletteCommandTarget,
} from "./paletteCommandRunnerTypes.js";
import { runPaletteObjectCommand } from "./paletteObjectCommandRunner.js";
import { runPaletteWorkspaceCommand } from "./paletteWorkspaceCommandRunner.js";
export type { PaletteCommandRunnerContext } from "./paletteCommandRunnerTypes.js";

type PaletteCommandActionsOptions = Omit<
  PaletteCommandRunnerContext,
  keyof PaletteCommandTarget
> & {
  latestPaletteTarget(): PaletteCommandTarget;
};

export interface PaletteCommandActions {
  runPaletteAction(value: string): Promise<void>;
}

export function usePaletteCommandActions(
  options: PaletteCommandActionsOptions,
): PaletteCommandActions {
  async function runPaletteAction(value: string): Promise<void> {
    completeCommandPaletteAction();
    // The palette closes as the command runs, so which connection, tab and rows
    // it acts on is a question about now, not about the render that built this.
    await runPaletteCommandAction({ ...options, ...options.latestPaletteTarget() }, value);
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
