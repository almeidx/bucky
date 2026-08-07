/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { RendererSnapshot } from "../../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../../test/appTestHarness.js";

describe("object selection context-menu guard flow", () => {
  installAppTestHooks();

  it("does not run row context menu actions after active tab changes", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();

    fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });
    await screen.findByRole("menu", { name: "Selection actions" });
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ selectedKeys: ["configs/"] }),
      ),
    );

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });

    const currentMenu = await screen.findByRole("menu", { name: "Selection actions" });
    await user.click(within(currentMenu).getByRole("menuitem", { name: "Copy S3 URIs" }));

    expect(
      await screen.findByText(
        "Context menu selection changed. Open the menu again to act on items.",
      ),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument(),
    );
    expect(writeText).not.toHaveBeenCalled();
  });

  it("surfaces context-menu selection persistence failures without opening the menu", async () => {
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown): void => {
      unhandled.push(reason);
    };
    const { api } = await renderWithMockApi();
    await screen.findByText("configs");
    vi.mocked(api.updateTab).mockClear();
    vi.mocked(api.updateTab).mockRejectedValueOnce(new Error("State store unavailable."));
    process.on("unhandledRejection", onUnhandled);
    try {
      fireEvent.contextMenu(screen.getByText("configs"), { clientX: 96, clientY: 128 });

      await waitFor(() =>
        expect(api.updateTab).toHaveBeenLastCalledWith(
          expect.objectContaining({
            selectedKeys: ["configs/"],
            selectedRowIds: ["prefix:configs/"],
          }),
        ),
      );
      expect(
        screen.getAllByText("Selection update failed: State store unavailable.").length,
      ).toBeGreaterThan(0);
      expect(screen.queryByRole("menu", { name: "Selection actions" })).not.toBeInTheDocument();
      await nextTick();
      expect(unhandled).toEqual([]);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
  });
});
