import type { ConflictPolicy, DownloadRequest } from "../../../../shared/types.js";
import type { DownloadDialogState } from "../../state/dialogStore.js";

export type DownloadDestinationKind = NonNullable<DownloadRequest["destinationKind"]>;
export type DownloadConflictPolicy = Exclude<ConflictPolicy, "ask">;

export interface DownloadConflictPolicyOption {
  label: string;
  value: DownloadConflictPolicy;
}

export interface DownloadDialogModel {
  conflictPolicyOptions: DownloadConflictPolicyOption[];
  destinationPlaceholder: string;
  exactFilePathMessage?: string;
  hasSingleObjectSelection: boolean;
  prefixDiscoveryMessage?: string;
  prefixCount: number;
  showRememberDefault: boolean;
  showSaveAsFileButton: boolean;
  startButton: {
    ariaLabel: string;
    label: string;
  };
  summary: string;
  selectedItemCount: number;
}

export function downloadDialogModel(dialog: DownloadDialogState): DownloadDialogModel {
  const selectedItemCount = dialog.keys.length + dialog.prefixes.length;
  const prefixCount = dialog.prefixes.length;
  const hasSingleObjectSelection = dialog.keys.length === 1 && prefixCount === 0;

  return {
    conflictPolicyOptions: [
      { value: "rename", label: "Rename conflicting files" },
      { value: "overwrite", label: "Overwrite conflicting files" },
      { value: "skip", label: "Skip conflicting files" },
      { value: "cancel", label: "Cancel conflicting files" },
    ],
    destinationPlaceholder:
      dialog.destinationKind === "file"
        ? "Choose an exact file path"
        : "Choose a download directory",
    exactFilePathMessage:
      dialog.destinationKind === "file" && dialog.destination.trim()
        ? "This object will be saved to the exact file path shown."
        : undefined,
    hasSingleObjectSelection,
    prefixDiscoveryMessage:
      prefixCount > 0
        ? "Prefix objects are discovered as the download runs; the total is still being discovered until enumeration finishes."
        : undefined,
    prefixCount,
    showRememberDefault: dialog.destinationKind === "directory",
    showSaveAsFileButton: hasSingleObjectSelection,
    startButton: {
      ariaLabel: "Start download",
      label: "Start",
    },
    summary: `${selectedItemCount} selected item(s). Prefix downloads preserve the directory tree under the destination.`,
    selectedItemCount,
  };
}
