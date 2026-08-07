/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { LoadAllReason } from "../../app/load-all/loadAllTypes.js";
import type { ObjectPageState } from "../../state/objectPageStore.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { WorkspaceToolbarLoadStatus } from "./WorkspaceToolbarLoadStatus.js";

describe("WorkspaceToolbarLoadStatus", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders the shadcn load action without changing its request reason", async () => {
    const onRequestLoadAll = vi.fn<(reason: LoadAllReason) => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <WorkspaceToolbarLoadStatus
          filterText=""
          onRequestLoadAll={onRequestLoadAll}
          page={objectPage({ fullyLoaded: false, isTruncated: true })}
          visibleRowCount={1}
        />
      </TooltipProvider>,
    );

    const loadAll = screen.getByRole("button", { name: "Load all rows" });
    expect(loadAll).not.toHaveAttribute("title");

    await user.click(loadAll);

    expect(onRequestLoadAll).toHaveBeenCalledWith("manual");
  });

  it("uses the shadcn status spinner while rows are loading", () => {
    render(
      <WorkspaceToolbarLoadStatus
        filterText=""
        onRequestLoadAll={vi.fn()}
        page={objectPage({ loading: true })}
        visibleRowCount={1}
      />,
    );

    expect(screen.getByRole("status", { name: "Loading rows" })).toHaveAttribute(
      "data-slot",
      "spinner",
    );
  });
});

function objectPage(patch: Partial<ObjectPageState> = {}): ObjectPageState {
  return {
    fullyLoaded: true,
    isTruncated: false,
    loading: false,
    rows: [
      {
        displayName: "item.txt",
        id: "object:item.txt",
        key: "item.txt",
        type: "object",
      },
    ],
    status: "End of prefix.",
    ...patch,
  };
}
