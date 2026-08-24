/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { ObjectTableEmptyState } from "./ObjectTableEmptyState.js";

describe("ObjectTableEmptyState", () => {
  it("uses the shared empty state and preserves the conditional refresh action", async () => {
    const onRefresh = vi.fn<() => void>();
    const user = userEvent.setup();
    const { rerender } = render(
      <ObjectTableEmptyState
        canRefreshEmptyState
        emptyState={{ description: "No objects found.", kind: "prefix" }}
        emptyRefreshLabel="Refresh objects"
        loading={false}
        onRefresh={onRefresh}
      />,
    );

    expect(screen.getByText("No objects found.")).toHaveAttribute("data-slot", "empty-description");
    expect(
      screen.getByText("No objects found.").closest('[data-slot="empty"]'),
    ).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Refresh objects" }));

    expect(onRefresh).toHaveBeenCalledOnce();

    rerender(
      <ObjectTableEmptyState
        canRefreshEmptyState={false}
        emptyState={{ description: "Loading objects.", kind: "prefix" }}
        emptyRefreshLabel="Refresh objects"
        loading
        onRefresh={onRefresh}
      />,
    );

    expect(screen.queryByRole("button", { name: "Refresh objects" })).not.toBeInTheDocument();
    expect(
      document.querySelector('[data-slot="empty-icon"] [data-slot="spinner"]'),
    ).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("status", { name: "Loading objects" })).not.toBeInTheDocument();
    expect(screen.getByText("Loading objects")).toHaveAttribute("data-slot", "empty-title");
  });

  it("uses the stock empty title and description for zero loaded-row filter matches", () => {
    render(
      <ObjectTableEmptyState
        canRefreshEmptyState={false}
        emptyState={{
          description:
            "Filtering applies only to loaded rows. Clear the filter to show the rows currently loaded.",
          kind: "filtered",
          title: "No matches in loaded rows",
        }}
        emptyRefreshLabel="Retry refresh"
        loading={false}
        onRefresh={vi.fn<() => void>()}
      />,
    );

    expect(screen.getByText("No matches in loaded rows")).toHaveAttribute(
      "data-slot",
      "empty-title",
    );
    expect(
      screen.getByText(
        "Filtering applies only to loaded rows. Clear the filter to show the rows currently loaded.",
      ),
    ).toHaveAttribute("data-slot", "empty-description");
  });

  it("keeps the manual refresh action focused and inert while the request is pending", async () => {
    const onRefresh = vi.fn<() => void>();
    const user = userEvent.setup();
    const { rerender } = render(
      <ObjectTableEmptyState
        canRefreshEmptyState
        emptyState={{ description: "No objects found.", kind: "prefix" }}
        emptyRefreshLabel="Refresh to load"
        loading={false}
        onRefresh={onRefresh}
      />,
    );

    const refresh = screen.getByRole("button", { name: "Refresh to load" });
    await user.click(refresh);
    expect(refresh).toHaveFocus();

    rerender(
      <ObjectTableEmptyState
        canRefreshEmptyState
        emptyState={{ description: "Refreshing objects.", kind: "prefix" }}
        emptyRefreshLabel="Refresh to load"
        loading
        onRefresh={onRefresh}
      />,
    );

    const pendingRefresh = screen.getByRole("button", { name: "Refresh to load" });
    expect(pendingRefresh).toBe(refresh);
    expect(pendingRefresh).toHaveFocus();
    expect(pendingRefresh).toHaveAttribute("aria-busy", "true");
    expect(pendingRefresh).toHaveAttribute("aria-disabled", "true");
    expect(pendingRefresh).not.toHaveAttribute("disabled");
    expect(pendingRefresh.querySelector('[data-slot="spinner"]')).toHaveAttribute(
      "aria-hidden",
      "true",
    );
    expect(pendingRefresh).toHaveTextContent("Refreshing objects");

    await user.click(pendingRefresh);
    expect(onRefresh).toHaveBeenCalledOnce();
  });

  it("uses stock icon media, a title, and sidebar guidance for an unbound tab", () => {
    render(
      <ObjectTableEmptyState
        canRefreshEmptyState={false}
        emptyState={{
          description: "Select a connection in the sidebar to browse its buckets and objects.",
          kind: "unbound",
          title: "Choose a connection.",
        }}
        emptyRefreshLabel="Retry refresh"
        loading={false}
        onRefresh={vi.fn<() => void>()}
      />,
    );

    const title = screen.getByText("Choose a connection.");
    const emptyState = title.closest('[data-slot="empty"]');

    expect(title).toHaveAttribute("data-slot", "empty-title");
    expect(
      screen.getByText("Select a connection in the sidebar to browse its buckets and objects."),
    ).toHaveAttribute("data-slot", "empty-description");
    expect(emptyState?.querySelector('[data-slot="empty-icon"]')).toHaveAttribute(
      "data-variant",
      "icon",
    );
    expect(emptyState?.querySelector(".lucide-database")).toHaveAttribute("aria-hidden", "true");
    expect(screen.queryByRole("button", { name: "Retry refresh" })).not.toBeInTheDocument();
  });
});
