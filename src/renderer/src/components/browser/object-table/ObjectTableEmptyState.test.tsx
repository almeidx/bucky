/* @vitest-environment jsdom */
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
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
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
});
