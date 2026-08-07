/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { SidebarProvider } from "../ui/sidebar.js";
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
        <SidebarProvider>
          <SidebarConnectionSection
            activeConnection={activeConnection}
            connections={[activeConnection]}
            onEditConnection={onEditConnection}
            onNewConnection={onNewConnection}
            onSelectConnection={onSelectConnection}
          />
        </SidebarProvider>
      </TooltipProvider>,
    );

    expect(screen.getByLabelText("Connection count: 1")).toHaveAttribute("data-slot", "badge");
    expect(screen.getByLabelText("Connection count: 1")).toHaveTextContent("1");

    const edit = screen.getByRole("button", { name: "Edit active connection" });
    expect(edit).toHaveAttribute("type", "button");
    expect(edit).not.toHaveAttribute("title");

    const create = screen.getByRole("button", { name: "New connection" });
    expect(create).toHaveAttribute("type", "button");
    expect(create).not.toHaveAttribute("title");

    await user.click(edit);
    await user.click(create);
    await user.click(screen.getByRole("button", { name: "Select connection AWS" }));

    expect(onEditConnection).toHaveBeenCalledWith(activeConnection);
    expect(onNewConnection).toHaveBeenCalledOnce();
    expect(onSelectConnection).toHaveBeenCalledWith(activeConnection.id);
  });
});
