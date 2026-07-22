/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { SidebarBucketSectionHeader } from "./SidebarBucketSectionHeader.js";

afterEach(() => {
  cleanup();
});

describe("SidebarBucketSectionHeader", () => {
  it("renders a count badge and named shadcn icon actions", async () => {
    const activeConnection = makeConnection();
    const onAddManualBucket = vi.fn<() => void>();
    const onRefreshBuckets = vi.fn<(connection: ConnectionMetadata) => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <SidebarBucketSectionHeader
          activeConnection={activeConnection}
          countLabel="2 buckets"
          onAddManualBucket={onAddManualBucket}
          onRefreshBuckets={onRefreshBuckets}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("2 buckets")).toHaveAttribute("data-slot", "badge");

    const add = screen.getByRole("button", { name: "Add manual bucket" });
    expect(add).toHaveAttribute("type", "button");
    expect(add).toHaveAttribute("title", "Add manual bucket");

    const refresh = screen.getByRole("button", { name: "Refresh buckets" });
    expect(refresh).toHaveAttribute("type", "button");
    expect(refresh).toHaveAttribute("title", "Refresh buckets");

    await user.click(add);
    await user.click(refresh);

    expect(onAddManualBucket).toHaveBeenCalledOnce();
    expect(onRefreshBuckets).toHaveBeenCalledWith(activeConnection);
  });

  it("omits connection-scoped actions when there is no active connection", () => {
    render(
      <TooltipProvider>
        <SidebarBucketSectionHeader
          countLabel="0 buckets"
          onAddManualBucket={vi.fn<() => void>()}
          onRefreshBuckets={vi.fn<(connection: ConnectionMetadata) => void>()}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("0 buckets")).toHaveAttribute("data-slot", "badge");
    expect(screen.queryByRole("button", { name: "Add manual bucket" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Refresh buckets" })).not.toBeInTheDocument();
  });
});
