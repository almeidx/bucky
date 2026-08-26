import { describe, expect, it } from "vitest";
import { objectRowElementId } from "../object-table/ObjectTableRow.js";
import { buildBrowserViewModel } from "./browserViewModelState.js";
import {
  browserConnection,
  browserObjectPage,
  browserTab,
  browserViewConnectionId,
  browserViewObjectRows,
} from "./browserViewModelStateTestHelpers.js";

describe("browser view model row state", () => {
  it("derives active connection, selected rows, visible rows, and active row element ids", () => {
    const model = buildBrowserViewModel({
      activeTab: browserTab({
        filterText: "text",
        selectedRowIds: ["object:alpha.txt"],
        sort: { column: "name", direction: "asc", complete: true },
      }),
      connections: [
        browserConnection({
          bucketRegions: { "example-backups": "eu-west-1" },
          region: "us-east-1",
        }),
      ],
      navigationRowId: "object:alpha.txt",
      page: browserObjectPage(browserViewObjectRows()),
    });

    expect(model.activeConnection?.id).toBe(browserViewConnectionId);
    expect(model.browserStatusLocation).toBe("AWS · eu-west-1");
    expect(model.selectedRows.map((selectedRow) => selectedRow.id)).toEqual(["object:alpha.txt"]);
    expect([...model.selectedRowIdSet]).toEqual(["object:alpha.txt"]);
    expect(model.visibleRows.map((visibleRow) => visibleRow.displayName)).toEqual([
      "alpha.txt",
      "beta.txt",
    ]);
    expect(model.tableSort).toEqual({ column: "name", direction: "asc" });
    expect(model.activeRowElementId).toBe(objectRowElementId("object:alpha.txt"));
    expect(model.navigationRowId).toBe("object:alpha.txt");
  });

  it("falls back to connection regions and the first visible navigation row", () => {
    const model = buildBrowserViewModel({
      activeTab: browserTab({
        bucket: "logs",
        filterText: "gamma",
        selectedKeys: ["beta.txt"],
      }),
      connections: [browserConnection({ bucketRegions: {}, region: "us-east-1" })],
      navigationRowId: "object:beta.txt",
      page: browserObjectPage(browserViewObjectRows()),
    });

    expect(model.browserStatusLocation).toBe("AWS · us-east-1");
    expect(model.selectedRows.map((selectedRow) => selectedRow.id)).toEqual(["object:beta.txt"]);
    expect(model.visibleRows.map((visibleRow) => visibleRow.id)).toEqual(["object:gamma.json"]);
    expect(model.activeRowElementId).toBe(objectRowElementId("object:gamma.json"));
    expect(model.navigationRowId).toBe("object:gamma.json");
  });

  it("omits connection-derived values when the active tab has no matching connection", () => {
    const model = buildBrowserViewModel({
      activeTab: browserTab(),
      connections: [],
      navigationRowId: "object:beta.txt",
      page: browserObjectPage(browserViewObjectRows()),
    });

    expect(model.activeConnection).toBeUndefined();
    expect(model.browserStatusLocation).toBeUndefined();
    expect(model.activeRowElementId).toBe(objectRowElementId("object:beta.txt"));
    expect(model.navigationRowId).toBe("object:beta.txt");
  });
});
