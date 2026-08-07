/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
} from "../../test/appTestHarness.js";
import {
  directJumpPrefixResult,
  renderDirectJumpPathInput,
} from "./directJumpStaleFlowTestHelpers.js";

describe("direct jump active-tab stale flow", () => {
  installAppTestHooks();

  it("does not apply direct path jumps after active tab changes during resolution", async () => {
    const pathJump = deferred<Awaited<ReturnType<BuckyApi["directJump"]>>>();
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const directJump = vi.fn<BuckyApi["directJump"]>(() => pathJump.promise);
    const { api, pathInput, user } = await renderDirectJumpPathInput({
      appState: initialState,
      api: {
        directJump,
        onSnapshotChanged: vi.fn<BuckyApi["onSnapshotChanged"]>((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    vi.mocked(api.updateTab).mockClear();

    await user.type(pathInput, "logs/{Enter}");

    await waitFor(() =>
      expect(directJump).toHaveBeenCalledWith(connectionId, "example-backups", "logs/"),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      pathJump.resolve(directJumpPrefixResult("logs/", "run.log", 32));
      await pathJump.promise;
    });

    expect(
      await screen.findByText("Path context changed. Submit the path again to continue."),
    ).toBeInTheDocument();
    expect(api.updateTab).not.toHaveBeenCalled();
    expect(screen.queryByText("run.log")).not.toBeInTheDocument();
  });
});
