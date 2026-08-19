/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { ConnectionId, ConnectionMetadata } from "../../../../shared/types.js";
import { makeConnection } from "../app/appRenderPropsStateTestFixtures.js";
import { SidebarProvider } from "../ui/sidebar.js";
import { TooltipProvider } from "../ui/tooltip.js";
import { SidebarConnectionList } from "./SidebarConnectionList.js";
import { SidebarConnectionSection } from "./SidebarConnectionSection.js";

afterEach(() => {
  cleanup();
});

describe("SidebarConnectionList", () => {
  it("renders connection row status and dispatches selection by id", async () => {
    const onSelectConnection = vi.fn<(connectionId: ConnectionId) => void>();
    const onNewConnection = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <SidebarProvider>
        <SidebarConnectionList
          onNewConnection={onNewConnection}
          rows={[
            {
              active: true,
              credentialSummary: "B2...TEST",
              displayName: "Archive",
              id: "connection-archive" as ConnectionId,
              providerSummary: "Backblaze B2 S3 · us-west-004",
              status: "loading",
            },
            {
              active: false,
              credentialSummary: "AKIA...TEST",
              displayName: "Audit",
              errorDetail: "Provider denied validation.",
              id: "connection-audit" as ConnectionId,
              providerSummary: "AWS S3 · us-east-1",
              status: "error",
            },
          ]}
          onSelectConnection={onSelectConnection}
        />
      </SidebarProvider>,
    );

    const archive = screen.getByRole("button", { name: "Select connection Archive" });
    const audit = screen.getByRole("button", { name: "Select connection Audit" });
    expect(archive).toHaveAttribute("data-active", "");
    expect(archive).toHaveAttribute("data-size", "default");
    expect(archive).toHaveAttribute("aria-busy", "true");
    expect(archive).toHaveTextContent("Backblaze B2 S3 · us-west-004 · B2...TEST");
    expect(audit).toHaveTextContent("Provider denied validation.");
    expect(audit).toHaveAttribute("data-size", "lg");
    expect(screen.getByText("Testing")).toHaveAttribute("data-slot", "badge");
    expect(screen.getByText("Error")).toHaveAttribute("data-variant", "destructive");
    expect(archive).toHaveAccessibleDescription(
      "Backblaze B2 S3 · us-west-004 · B2...TEST Testing",
    );
    expect(audit).toHaveAccessibleDescription(
      "AWS S3 · us-east-1 · AKIA...TEST · Provider denied validation. Error",
    );
    const archiveDescriptionIds = archive.getAttribute("aria-describedby")?.split(" ") ?? [];
    expect(archiveDescriptionIds).toHaveLength(2);
    expect(document.getElementById(archiveDescriptionIds[0] ?? "")).toHaveTextContent(
      "Backblaze B2 S3 · us-west-004 · B2...TEST",
    );
    expect(document.getElementById(archiveDescriptionIds[1] ?? "")).toHaveTextContent("Testing");
    const create = screen.getByRole("button", { name: "New connection" });
    expect(create).toHaveAttribute("data-slot", "sidebar-menu-button");
    expect(create).toHaveAttribute("data-connection-dialog-opener", "sidebar");

    await user.click(create);
    await user.click(audit);

    expect(onNewConnection).toHaveBeenCalledOnce();
    expect(onSelectConnection).toHaveBeenCalledWith("connection-audit");
  });

  it("announces a pending switch, suppresses its repeat activation, and leaves alternatives usable", async () => {
    const onSelectConnection = vi.fn<(connectionId: ConnectionId) => void>();
    const user = userEvent.setup();

    render(
      <SidebarProvider>
        <SidebarConnectionList
          onNewConnection={vi.fn<() => void>()}
          rows={[
            {
              active: false,
              credentialSummary: "B2...TEST",
              displayName: "Archive",
              id: "connection-archive" as ConnectionId,
              providerSummary: "Backblaze B2 S3 · us-west-004",
              status: "verified",
              switching: true,
            },
            {
              active: true,
              credentialSummary: "AKIA...TEST",
              displayName: "AWS",
              id: "connection-aws" as ConnectionId,
              providerSummary: "AWS S3 · us-east-1",
              status: "verified",
            },
          ]}
          onSelectConnection={onSelectConnection}
        />
      </SidebarProvider>,
    );

    const pending = screen.getByRole("button", { name: "Select connection Archive" });
    expect(pending).toHaveAttribute("aria-busy", "true");
    expect(pending).toHaveAttribute("aria-disabled", "true");
    expect(screen.getByRole("status")).toHaveTextContent("Switching");

    pending.focus();
    await user.keyboard(" ");
    await user.keyboard("{Enter}");
    await user.click(pending);
    expect(onSelectConnection).not.toHaveBeenCalled();

    await user.click(screen.getByRole("button", { name: "Select connection AWS" }));
    expect(onSelectConnection).toHaveBeenCalledOnce();
    expect(onSelectConnection).toHaveBeenCalledWith("connection-aws");
  });

  it("exposes a full-width creation action when the connection list is empty", async () => {
    const onNewConnection = vi.fn<() => void>();
    const user = userEvent.setup();

    render(
      <SidebarProvider>
        <SidebarConnectionList
          rows={[]}
          onNewConnection={onNewConnection}
          onSelectConnection={vi.fn<(connectionId: ConnectionId) => void>()}
        />
      </SidebarProvider>,
    );

    const create = screen.getByRole("button", { name: "New connection" });
    expect(create).toHaveAttribute("data-slot", "sidebar-menu-button");
    expect(create).toHaveAttribute("data-size", "lg");
    await user.click(create);
    expect(onNewConnection).toHaveBeenCalledOnce();
  });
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
