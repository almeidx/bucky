/* @vitest-environment jsdom */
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
  it("renders a polite loading alert with a decorative spinner", () => {
    render(
      <SidebarBucketNotice
        notice={{
          ariaLive: "polite",
          className: "bucket-status loading",
          kind: "loading",
          message: "Loading buckets.",
          role: "status",
          showRetry: false,
        }}
        onRefreshBuckets={vi.fn<(connection: ConnectionMetadata) => void>()}
      />,
    );

    const notice = screen.getByRole("status");
    expect(notice).toHaveAttribute("aria-live", "polite");
    expect(notice).toHaveAttribute("data-slot", "alert");
    expect(within(notice).getByText("Loading buckets.")).toHaveAttribute(
      "data-slot",
      "alert-description",
    );

    const spinner = notice.querySelector('[data-slot="spinner"]');
    expect(spinner).toHaveAttribute("aria-hidden", "true");
    expect(spinner).not.toHaveAttribute("aria-label");
    expect(spinner).toHaveAttribute("role", "presentation");
    expect(screen.queryByRole("button", { name: "Retry bucket refresh" })).not.toBeInTheDocument();
  });

  it("renders an assertive failure alert and retries the active connection", async () => {
    const activeConnection = makeConnection();
    const onRefreshBuckets = vi.fn<(connection: ConnectionMetadata) => void>();
    const user = userEvent.setup();

    render(
      <SidebarBucketNotice
        activeConnection={activeConnection}
        notice={{
          ariaLive: "assertive",
          className: "bucket-status error",
          kind: "error",
          message: "Bucket discovery denied.",
          role: "alert",
          showRetry: true,
          title: "Bucket discovery failed",
        }}
        onRefreshBuckets={onRefreshBuckets}
      />,
    );

    const notice = screen.getByRole("alert");
    expect(notice).toHaveAttribute("aria-live", "assertive");
    expect(within(notice).getByText("Bucket discovery failed")).toHaveAttribute(
      "data-slot",
      "alert-title",
    );
    expect(within(notice).getByText("Bucket discovery denied.")).toHaveAttribute(
      "data-slot",
      "alert-description",
    );

    const retry = within(notice).getByRole("button", { name: "Retry bucket refresh" });
    expect(retry).toHaveAttribute("data-slot", "button");
    await user.click(retry);

    expect(onRefreshBuckets).toHaveBeenCalledWith(activeConnection);
  });
});
