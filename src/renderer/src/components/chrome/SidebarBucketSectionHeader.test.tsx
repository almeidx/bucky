/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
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
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <SidebarBucketSectionHeader
          activeConnection={activeConnection}
          countLabel="2 buckets"
          onAddManualBucket={onAddManualBucket}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("2 buckets")).toHaveAttribute("data-slot", "badge");

    const add = screen.getByRole("button", { name: "Add manual bucket" });
    expect(add).toHaveAttribute("type", "button");
    expect(add).not.toHaveAttribute("title");

    await user.click(add);

    expect(onAddManualBucket).toHaveBeenCalledOnce();
  });

  it("omits connection-scoped actions when there is no active connection", () => {
    render(
      <TooltipProvider>
        <SidebarBucketSectionHeader
          countLabel="0 buckets"
          onAddManualBucket={vi.fn<() => void>()}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("0 buckets")).toHaveAttribute("data-slot", "badge");
    expect(screen.queryByRole("button", { name: "Add manual bucket" })).not.toBeInTheDocument();
  });
});
