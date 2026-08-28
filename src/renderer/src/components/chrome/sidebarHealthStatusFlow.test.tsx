/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BucketSummary } from "../../../../shared/types.js";
import { SidebarProvider } from "../ui/sidebar.js";
import { SidebarBucketList } from "./SidebarBucketList.js";
import type { SidebarBucketRowModel } from "./sidebarBucketRowModel.js";

afterEach(() => {
  cleanup();
});

const buckets: BucketSummary[] = [
  { manuallyPinned: true, name: "manual-archive", status: "unverified" },
  {
    error: {
      category: "access-denied",
      hint: "Check the bucket policy.",
      message: "Access denied while validating bucket.",
      title: "Access denied",
    },
    manuallyPinned: false,
    name: "blocked-data",
    status: "error",
  },
  { manuallyPinned: false, name: "plain-data", status: "verified" },
];

const rows: SidebarBucketRowModel[] = [
  { active: false, name: "manual-archive", statusSummary: "pinned" },
  {
    active: false,
    name: "blocked-data",
    statusSummary: "",
  },
  { active: false, name: "plain-data", statusSummary: "" },
];

describe("sidebar bucket health descriptions", () => {
  it("composes the supporting summary and status badge into one description", () => {
    renderBucketList();

    const pinnedBucket = screen.getByRole("button", { name: "Open bucket manual-archive" });
    expect(pinnedBucket).toHaveTextContent("pinned");
    expect(pinnedBucket).toHaveAccessibleDescription("pinned not verified");
    const pinnedDescriptionIds = pinnedBucket.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(pinnedDescriptionIds).toHaveLength(2);
    expect(document.getElementById(pinnedDescriptionIds[0] ?? "")).toHaveTextContent("pinned");
    const unverifiedStatus = within(menuItemOf(pinnedBucket)).getByLabelText(
      "Bucket status: not verified",
    );
    expect(unverifiedStatus).toHaveTextContent("not verified");
    expect(unverifiedStatus.querySelector('[data-bucket-status-icon="unverified"]')).toBeVisible();

    const errorBucket = screen.getByRole("button", { name: "Open bucket blocked-data" });
    expect(errorBucket).not.toHaveTextContent("Access denied while validating bucket.");
    expect(errorBucket).toHaveAccessibleDescription("error");
    const errorStatus = within(menuItemOf(errorBucket)).getByLabelText("Bucket status: error");
    expect(errorStatus).toHaveTextContent("error");
    expect(errorStatus.querySelector('[data-bucket-status-icon="error"]')).toBeVisible();
  });

  it("describes a bucket with no supporting summary by status alone", () => {
    renderBucketList();

    const bucketRow = screen.getByRole("button", { name: "Open bucket plain-data" });
    expect(bucketRow).toHaveAccessibleDescription("verified");
    expect(bucketRow.getAttribute("aria-describedby")?.split(" ")).toHaveLength(1);
    expect(
      within(menuItemOf(bucketRow))
        .getByLabelText("Bucket status: verified")
        .querySelector('[data-bucket-status-icon="verified"]'),
    ).toBeVisible();
  });
});

function renderBucketList(): void {
  render(
    <SidebarProvider>
      <SidebarBucketList
        buckets={buckets}
        loading={false}
        rows={rows}
        onBucketAuxClick={vi.fn<() => void>()}
        onBucketContextMenu={vi.fn<() => void>()}
        onBucketFocus={vi.fn<(name: string) => void>()}
        onChooseBucket={vi.fn<(name: string) => void>()}
      />
    </SidebarProvider>,
  );
}

function menuItemOf(trigger: HTMLElement): HTMLElement {
  return trigger.closest('[data-slot="sidebar-menu-item"]') as HTMLElement;
}
