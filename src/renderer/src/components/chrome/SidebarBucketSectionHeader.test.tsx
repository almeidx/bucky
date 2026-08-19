/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { SidebarBucketSectionHeader } from "./SidebarBucketSectionHeader.js";

afterEach(() => {
  cleanup();
});

describe("SidebarBucketSectionHeader", () => {
  it("renders a numeric count badge and dispatches bucket refresh from grouped actions", async () => {
    const activeConnection = makeConnection();
    const onAddManualBucket = vi.fn<() => void>();
    const onRefreshBuckets = vi.fn<(connection: ConnectionMetadata) => void>();
    const user = userEvent.setup();

    render(
      <SidebarBucketSectionHeader
        activeConnection={activeConnection}
        announceCount
        countLabel="2"
        refreshing={false}
        onAddManualBucket={onAddManualBucket}
        onRefreshBuckets={onRefreshBuckets}
      />,
    );

    expect(screen.getByLabelText("Bucket count: 2")).toHaveAttribute("data-slot", "badge");
    expect(screen.getByLabelText("Bucket count: 2")).toHaveTextContent("2");

    const actions = screen.getByRole("button", { name: "Bucket actions" });
    expect(actions).toHaveAttribute("type", "button");

    await user.click(actions);
    await screen.findByRole("menu");
    expect(
      screen.getByText("Bucket actions", { selector: '[data-slot="dropdown-menu-label"]' }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("menuitem", { name: "Refresh buckets" }));
    expect(onRefreshBuckets).toHaveBeenCalledWith(activeConnection);
  });

  it("dispatches manual bucket creation from grouped actions", async () => {
    const activeConnection = makeConnection();
    const onAddManualBucket = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <SidebarBucketSectionHeader
        activeConnection={activeConnection}
        announceCount
        countLabel="1"
        refreshing={false}
        onAddManualBucket={onAddManualBucket}
        onRefreshBuckets={vi.fn<(connection: ConnectionMetadata) => void>()}
      />,
    );

    screen.getByRole("button", { name: "Bucket actions" }).focus();
    await user.keyboard("{ArrowDown}");
    await user.click(await screen.findByRole("menuitem", { name: "Add manual bucket" }));
    expect(onAddManualBucket).toHaveBeenCalledOnce();
  });

  it("omits connection-scoped actions when there is no active connection", () => {
    render(
      <SidebarBucketSectionHeader
        announceCount
        countLabel="0"
        refreshing={false}
        onAddManualBucket={vi.fn<() => void>()}
        onRefreshBuckets={vi.fn<(connection: ConnectionMetadata) => void>()}
      />,
    );

    expect(screen.getByLabelText("Bucket count: 0")).toHaveAttribute("data-slot", "badge");
    expect(screen.queryByRole("button", { name: "Bucket actions" })).not.toBeInTheDocument();
  });

  it("hides an unknown count and disables repeated refresh while refreshing", async () => {
    const activeConnection = makeConnection();
    const onRefreshBuckets = vi.fn<(connection: ConnectionMetadata) => void>();
    const user = userEvent.setup();

    render(
      <SidebarBucketSectionHeader
        activeConnection={activeConnection}
        announceCount={false}
        refreshing
        onAddManualBucket={vi.fn<() => void>()}
        onRefreshBuckets={onRefreshBuckets}
      />,
    );

    expect(screen.queryByLabelText(/Bucket count:/u)).not.toBeInTheDocument();
    const actions = screen.getByRole("button", { name: "Bucket actions" });
    expect(actions).toHaveClass("size-7");

    await user.click(actions);
    const refresh = screen.getByRole("menuitem", { name: "Refresh buckets" });
    expect(refresh).toHaveAttribute("data-disabled");
    expect(refresh.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
    expect(refresh.closest('[data-slot="dropdown-menu-content"]')).toHaveClass("min-w-44");
    await user.click(refresh);
    expect(onRefreshBuckets).not.toHaveBeenCalled();
  });
});
