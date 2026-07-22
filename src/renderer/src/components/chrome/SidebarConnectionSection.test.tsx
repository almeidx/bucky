/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { SidebarConnectionSection } from "./SidebarConnectionSection.js";

afterEach(() => {
  cleanup();
});

describe("SidebarConnectionSection", () => {
  it("renders a count badge and preserves named connection actions", async () => {
    const activeConnection = makeConnection();
    const onEditConnection = vi.fn<(connection: ConnectionMetadata) => void>();
    const onNewConnection = vi.fn<() => void>();
    const onSelectConnection = vi.fn<(connectionId: ConnectionId) => void>();
    const user = userEvent.setup();

    render(
      <TooltipProvider>
        <SidebarConnectionSection
          activeConnection={activeConnection}
          connections={[activeConnection]}
          onEditConnection={onEditConnection}
          onNewConnection={onNewConnection}
          onSelectConnection={onSelectConnection}
        />
      </TooltipProvider>,
    );

    expect(screen.getByText("1 connection")).toHaveAttribute("data-slot", "badge");

    const edit = screen.getByRole("button", { name: "Edit active connection" });
    expect(edit).toHaveAttribute("data-slot", "button");
    expect(edit).toHaveAttribute("title", "Edit active connection");

    const create = screen.getByRole("button", { name: "New connection" });
    expect(create).toHaveAttribute("data-slot", "button");
    expect(create).toHaveAttribute("title", "New connection");

    await user.click(edit);
    await user.click(create);
    await user.click(screen.getByRole("button", { name: "Select connection AWS" }));

    expect(onEditConnection).toHaveBeenCalledWith(activeConnection);
    expect(onNewConnection).toHaveBeenCalledOnce();
    expect(onSelectConnection).toHaveBeenCalledWith(activeConnection.id);
  });
});
