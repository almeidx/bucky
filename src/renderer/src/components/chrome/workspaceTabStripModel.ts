import type { BrowseTabState } from "../../../../shared/types.js";

export interface WorkspaceTabStripItemModel {
  accessibleIdentity: string;
  label: string;
  location: string;
  tab: BrowseTabState;
  tooltip: string;
}

interface WorkspaceTabStripItemCandidate {
  label: string;
  location: string;
  tab: BrowseTabState;
}

export function buildWorkspaceTabStripModel(tabs: BrowseTabState[]): WorkspaceTabStripItemModel[] {
  const candidates = tabs.map(workspaceTabStripItemCandidate);
  const labels = uniqueLabels(candidates.map((item) => item.label));
  const accessibleIdentities = uniqueLabels(candidates.map((item) => item.location));

  return candidates.map((item, index) => ({
    accessibleIdentity: accessibleIdentities[index]!,
    label: labels[index]!,
    location: item.location,
    tab: item.tab,
    tooltip: item.tab.bucket ? item.location : labels[index]!,
  }));
}

function workspaceTabStripItemCandidate(tab: BrowseTabState): WorkspaceTabStripItemCandidate {
  if (!tab.bucket) {
    return {
      label: "New tab",
      location: "New tab",
      tab,
    };
  }

  const prefixSegment = tab.prefix.split("/").filter(Boolean).at(-1);
  return {
    label: prefixSegment ? `${tab.bucket} / ${prefixSegment}` : tab.bucket,
    location: `s3://${tab.bucket}/${tab.prefix}`,
    tab,
  };
}

function uniqueLabels(labels: string[]): string[] {
  const usedLabels = new Set<string>();

  return labels.map((label) => {
    let candidate = label;
    let ordinal = 2;
    while (usedLabels.has(candidate)) {
      candidate = `${label} (${ordinal})`;
      ordinal += 1;
    }
    usedLabels.add(candidate);
    return candidate;
  });
}
