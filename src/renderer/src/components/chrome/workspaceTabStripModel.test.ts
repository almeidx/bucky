import { describe, expect, it } from "vitest";
import type { BrowseTabState, TabId } from "../../../../shared/types.js";
import { buildWorkspaceTabStripModel } from "./workspaceTabStripModel.js";

describe("buildWorkspaceTabStripModel", () => {
  it("disambiguates visible labels while preserving full S3 identities and tooltips", () => {
    const firstNewTab = tab("new-one");
    const secondNewTab = tab("new-two");
    const hotArchive = tab("hot-archive", "logs", "hot/archive/");
    const coldArchive = tab("cold-archive", "logs", "cold/archive/");
    const duplicateHotArchive = tab("duplicate-hot-archive", "logs", "hot/archive/");

    expect(
      buildWorkspaceTabStripModel([
        firstNewTab,
        secondNewTab,
        hotArchive,
        coldArchive,
        duplicateHotArchive,
      ]),
    ).toEqual([
      {
        accessibleIdentity: "New tab",
        label: "New tab",
        location: "New tab",
        tab: firstNewTab,
        tooltip: "New tab",
      },
      {
        accessibleIdentity: "New tab (2)",
        label: "New tab (2)",
        location: "New tab",
        tab: secondNewTab,
        tooltip: "New tab (2)",
      },
      {
        accessibleIdentity: "s3://logs/hot/archive/",
        label: "logs / archive",
        location: "s3://logs/hot/archive/",
        tab: hotArchive,
        tooltip: "s3://logs/hot/archive/",
      },
      {
        accessibleIdentity: "s3://logs/cold/archive/",
        label: "logs / archive (2)",
        location: "s3://logs/cold/archive/",
        tab: coldArchive,
        tooltip: "s3://logs/cold/archive/",
      },
      {
        accessibleIdentity: "s3://logs/hot/archive/ (2)",
        label: "logs / archive (3)",
        location: "s3://logs/hot/archive/",
        tab: duplicateHotArchive,
        tooltip: "s3://logs/hot/archive/",
      },
    ]);
  });

  it("keeps generated suffixes unique when a natural label already contains one", () => {
    expect(
      buildWorkspaceTabStripModel([
        tab("logs-one", "logs"),
        tab("logs-two", "logs"),
        tab("logs-suffix", "logs (2)"),
      ]).map((item) => item.label),
    ).toEqual(["logs", "logs (2)", "logs (2) (2)"]);
  });
});

function tab(id: string, bucket?: string, prefix = ""): BrowseTabState {
  return {
    id: id as TabId,
    bucket,
    prefix,
    filterText: "",
    selectedKeys: [],
    selectedRowIds: [],
    loaded: true,
  };
}
