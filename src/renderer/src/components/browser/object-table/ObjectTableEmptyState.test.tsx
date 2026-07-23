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
        emptyRefreshLabel="Refresh objects"
        loading={false}
        loadingStatus="No objects found."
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
        emptyRefreshLabel="Refresh objects"
        loading
        loadingStatus="Loading objects."
        onRefresh={onRefresh}
      />,
    );

    expect(screen.queryByRole("button", { name: "Refresh objects" })).not.toBeInTheDocument();
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
  });
});
