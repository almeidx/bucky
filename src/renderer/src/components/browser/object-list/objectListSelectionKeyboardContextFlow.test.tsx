/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks } from "../../../test/appTestHarness.js";
import { renderFocusedObjectList } from "./objectListSelectionKeyboardFlowTestHelpers.js";

describe("object list selection keyboard context flow", () => {
  installAppTestHooks();

  it("supports reverse row navigation, enter, and keyboard context menu", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();

    await user.keyboard("{ArrowUp}");

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["README.md"] }),
      ),
    );
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "README.md",
        false,
      ),
    );

    vi.mocked(api.headObject).mockClear();
    await user.keyboard("{Enter}");

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "README.md",
        true,
      ),
    );

    objectList.focus();
    fireEvent.keyDown(objectList, { key: "ContextMenu" });

    expect(await screen.findByRole("menu", { name: "Selection actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Preview" })).toBeInTheDocument();
  });

  it("opens the object-list context menu with Shift-F10 when no row is selected", async () => {
    const { api, objectList, user } = await renderFocusedObjectList();

    fireEvent.keyDown(objectList, { key: "F10", shiftKey: true });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );
    expect(await screen.findByRole("menu", { name: "Selection actions" })).toBeInTheDocument();
    expect(screen.getByRole("menuitem", { name: "Copy S3 URIs" })).toBeInTheDocument();
    expect(screen.queryByRole("menuitem", { name: "Preview" })).not.toBeInTheDocument();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );
  });
});
