/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { SidebarBucketNotice } from "./SidebarBucketNotice.js";

afterEach(() => {
  cleanup();
});

describe("SidebarBucketNotice", () => {
  it("announces initial loading without duplicating the visible skeletons", () => {
    render(
      <SidebarBucketNotice
        notice={{
          kind: "loading",
          message: "Loading buckets.",
          refreshing: false,
          showRetry: false,
        }}
        onAddManualBucket={vi.fn<() => void>()}
        onEditConnection={vi.fn<(connection: ConnectionMetadata) => void>()}
        onRefreshBuckets={vi.fn<(connection: ConnectionMetadata) => void>()}
      />,
    );

    const notice = screen.getByRole("status");
    expect(notice).toHaveTextContent("Loading buckets.");
    expect(notice).toHaveClass("sr-only");
    expect(notice).not.toHaveAttribute("data-slot", "alert");
    expect(notice.querySelector('[data-slot="spinner"]')).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Retry bucket refresh" })).not.toBeInTheDocument();
  });

  it("renders retained refresh as one polite spinner status", () => {
    render(
      <SidebarBucketNotice
        notice={{
          kind: "loading",
          message: "Refreshing buckets; current results remain available.",
          refreshing: true,
          showRetry: false,
        }}
        onAddManualBucket={vi.fn<() => void>()}
        onEditConnection={vi.fn<(connection: ConnectionMetadata) => void>()}
        onRefreshBuckets={vi.fn<(connection: ConnectionMetadata) => void>()}
      />,
    );

    const notice = screen.getByRole("status");
    expect(within(notice).getByText(/Refreshing buckets/u)).toBeInTheDocument();
    expect(notice).not.toHaveClass("sr-only");
    expect(notice.querySelector('[data-slot="spinner"]')).toBeInTheDocument();
  });

  it("renders an assertive failure alert and retries the active connection", async () => {
    const activeConnection = makeConnection();
    const onAddManualBucket = vi.fn<() => void>();
    const onEditConnection = vi.fn<(connection: ConnectionMetadata) => void>();
    const onRefreshBuckets = vi.fn<(connection: ConnectionMetadata) => void>();
    const user = userEvent.setup();

    render(
      <>
        <button data-bucket-actions-trigger type="button">
          Bucket actions
        </button>
        <SidebarBucketNotice
          activeConnection={activeConnection}
          notice={{
            kind: "error",
            message: "Bucket discovery denied.",
            recovery: "Add a bucket manually when ListBuckets is unavailable.",
            refreshing: false,
            showRetry: true,
            title: "Bucket discovery failed",
          }}
          onAddManualBucket={onAddManualBucket}
          onEditConnection={onEditConnection}
          onRefreshBuckets={onRefreshBuckets}
        />
      </>,
    );

    const notice = screen.getByRole("alert");
    expect(within(notice).getByText("Bucket discovery failed")).toHaveAttribute(
      "data-slot",
      "alert-title",
    );
    expect(within(notice).getByText("Bucket discovery denied.").parentElement).toHaveAttribute(
      "data-slot",
      "alert-description",
    );
    expect(within(notice).getByText(/ListBuckets is unavailable/u)).toBeInTheDocument();
    expect(within(notice).getByText("Bucket discovery denied.").parentElement).toHaveClass(
      "break-words",
      "[overflow-wrap:anywhere]",
    );

    await user.click(within(notice).getByRole("button", { name: "Edit connection" }));
    expect(onEditConnection).toHaveBeenCalledWith(activeConnection);

    const retry = within(notice).getByRole("button", { name: "Retry bucket refresh" });
    expect(retry).toHaveAttribute("data-slot", "button");
    await user.click(retry);

    expect(onRefreshBuckets).toHaveBeenCalledWith(activeConnection);
    expect(screen.getByRole("button", { name: "Bucket actions" })).toHaveFocus();

    await user.click(within(notice).getByRole("button", { name: "Add manual bucket" }));
    expect(onAddManualBucket).toHaveBeenCalledOnce();
  });
});
