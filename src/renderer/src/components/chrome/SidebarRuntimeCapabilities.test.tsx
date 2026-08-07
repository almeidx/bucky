/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "../app/appRenderPropsStateTestFixtures.js";
import { SidebarRuntimeCapabilities } from "./SidebarRuntimeCapabilities.js";

const tabbableSelector = [
  "a[href]",
  "button:not([disabled])",
  "input:not([disabled])",
  "select:not([disabled])",
  "textarea:not([disabled])",
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex^="-"])',
].join(", ");

describe("SidebarRuntimeCapabilities", () => {
  afterEach(() => {
    cleanup();
    resetRendererSnapshot();
  });

  it.each([
    ["portal", "Desktop portal", "Preferred"],
    ["xdg-open", "XDG desktop opener", "Fallback"],
    ["electron-shell", "Electron shell", "Fallback"],
  ] as const)(
    "presents the %s desktop integration mode in user-facing language",
    (desktopIntegration, label, status) => {
      const connection = makeConnection();
      const snapshot = makeSnapshot(connection, makeTab(connection.id));
      setRendererSnapshot({
        ...snapshot,
        capabilities: {
          ...snapshot.capabilities,
          desktopIntegration,
          keyringAvailable: true,
        },
      });

      render(<SidebarRuntimeCapabilities />);

      const region = screen.getByRole("region", { name: "Runtime status" });
      const capabilities = within(region).getByRole("list", { name: "Runtime capabilities" });
      expect(
        within(capabilities).getByRole("listitem", {
          name: `Desktop integration: ${label}, ${status.toLowerCase()}`,
        }),
      ).toHaveTextContent(`Desktop actions${status}${label}`);
    },
  );

  it("names the safeStorage-backed secure credential state without relying on color", () => {
    const connection = makeConnection();
    const snapshot = makeSnapshot(connection, makeTab(connection.id));
    setRendererSnapshot({
      ...snapshot,
      capabilities: {
        ...snapshot.capabilities,
        desktopIntegration: "electron-shell",
        keyringAvailable: true,
      },
    });

    render(<SidebarRuntimeCapabilities />);

    const region = screen.getByRole("region", { name: "Runtime status" });
    const storage = within(region).getByRole("listitem", {
      name: "Credential storage: encrypted with Electron safeStorage, secure",
    });
    expect(storage).toHaveTextContent("Credentials");
    expect(storage).toHaveTextContent("Encrypted with Electron safeStorage");
    expect(within(storage).getByText("Secure")).toHaveAttribute("data-slot", "badge");
  });

  it("explains the explicit-consent plaintext fallback without adding focusable controls", () => {
    const connection = makeConnection();
    const snapshot = makeSnapshot(connection, makeTab(connection.id));
    setRendererSnapshot({
      ...snapshot,
      capabilities: {
        ...snapshot.capabilities,
        desktopIntegration: "portal",
        keyringAvailable: false,
      },
    });

    render(<SidebarRuntimeCapabilities />);

    const region = screen.getByRole("region", { name: "Runtime status" });
    const storage = within(region).getByRole("listitem", {
      name: "Credential storage: safeStorage unavailable, plaintext consent required",
    });
    expect(storage).toHaveTextContent("safeStorage unavailable; plaintext requires consent");
    expect(within(storage).getByText("Consent required")).toHaveAttribute("data-slot", "badge");
    expect(region.querySelectorAll(tabbableSelector)).toHaveLength(0);
  });

  it("omits capability badges before the renderer snapshot is ready", () => {
    render(<SidebarRuntimeCapabilities />);

    expect(screen.queryByLabelText("Runtime capabilities")).not.toBeInTheDocument();
  });
});
