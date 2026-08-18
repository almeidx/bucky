import { toast } from "sonner";
import {
  createConnectionImportActions,
  type ConnectionImportActionRunnerOptions,
  type ConnectionImportActions,
} from "./connectionImportActionRunner.js";

type ConnectionImportActionsOptions = ConnectionImportActionRunnerOptions;

export type { ConnectionImportActions } from "./connectionImportActionRunner.js";

export function useConnectionImportActions({
  api,
  applyConfigSnapshot,
  latestSnapshot,
  setDialog,
  setObjectPage,
}: ConnectionImportActionsOptions): ConnectionImportActions {
  return createConnectionImportActions({
    api,
    applyConfigSnapshot,
    latestSnapshot,
    notifyImportSuccess: (candidate) => {
      toast.success(`Imported ${candidate.displayName}`, {
        description: `Source: ${candidate.source === "aws" ? "AWS CLI" : "rclone"}.`,
      });
    },
    setDialog,
    setObjectPage,
  });
}
