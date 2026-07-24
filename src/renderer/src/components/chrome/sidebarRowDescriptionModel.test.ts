import { describe, expect, it } from "vitest";
import { buildSidebarRowDescriptionModel } from "./sidebarRowDescriptionModel.js";

describe("sidebarRowDescriptionModel", () => {
  it("builds stable DOM-safe IDs and combines visible summaries with status", () => {
    const first = buildSidebarRowDescriptionModel("bucket", "reports/2026 🗃️", [
      " pinned ",
      undefined,
      "us-east-1",
    ]);
    const second = buildSidebarRowDescriptionModel("bucket", "reports/2026 🗃️", [
      "pinned",
      "us-east-1",
    ]);

    expect(second).toEqual(first);
    expect(first.summary?.text).toBe("pinned · us-east-1");
    expect(first.summary?.id).toMatch(/^[a-z0-9-]+$/u);
    expect(first.statusId).toMatch(/^[a-z0-9-]+$/u);
    expect(first.ariaDescribedBy).toBe(`${first.summary?.id} ${first.statusId}`);
  });

  it("uses only the status target when the visible summary is empty", () => {
    const model = buildSidebarRowDescriptionModel("connection", "", [undefined, "", "   "]);

    expect(model).toEqual({
      ariaDescribedBy: "sidebar-connection-empty-status",
      statusId: "sidebar-connection-empty-status",
    });
  });

  it("does not collide for raw identifiers that resemble encoded values", () => {
    const slash = buildSidebarRowDescriptionModel("bucket", "a/b", []);
    const encodedLooking = buildSidebarRowDescriptionModel("bucket", "a_u2fb", []);

    expect(slash.statusId).not.toBe(encodedLooking.statusId);
  });
});
