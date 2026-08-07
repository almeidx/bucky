/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import { resetRendererSnapshot, setRendererSnapshot } from "../../state/rendererSnapshotStore.js";
import { makeConnection, makeSnapshot, makeTab } from "../app/appRenderPropsStateTestFixtures.js";
import { SidebarRuntimeCapabilities } from "./SidebarRuntimeCapabilities.js";

describe("SidebarRuntimeCapabilities", () => {
  afterEach(() => {
    cleanup();
    resetRendererSnapshot();
  });

  it("renders runtime capability labels from the renderer snapshot store", () => {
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

    const capabilities = screen.getByLabelText("Runtime capabilities");
    expect(within(capabilities).getByText("portal")).toHaveAttribute(
      "aria-label",
      "Desktop integration: portal",
    );
    const warning = within(capabilities).getByLabelText(
      "Secret storage: plaintext consent required",
    );
    expect(warning).toHaveAttribute("data-slot", "alert");
    expect(warning).toHaveTextContent("Plaintext storage requires consent");
    expect(warning).toHaveTextContent("only after you explicitly accept it.");
    expect(capabilities.querySelectorAll('[data-slot="badge"]')).toHaveLength(1);
  });

  it("omits capability badges before the renderer snapshot is ready", () => {
    render(<SidebarRuntimeCapabilities />);

    expect(screen.queryByLabelText("Runtime capabilities")).not.toBeInTheDocument();
  });
});
