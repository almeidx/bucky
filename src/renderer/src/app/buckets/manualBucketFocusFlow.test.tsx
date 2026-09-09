/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { chooseSidebarBucketAction } from "../../components/chrome/sidebarBucketActionsTestHelpers.js";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import { resetRendererStores } from "../../test/rendererStateResets.js";
import { createHarness } from "./manualBucketActionRunnerHarness.js";
import { manualBucketDialog } from "./manualBucketActionRunnerTestFixtures.js";
import { manualBucketHeadingName } from "./manualBucketInputFlowTestHelpers.js";

describe("manual bucket focus restoration", () => {
  installAppTestHooks();

  it.each([false, true])(
    "does not move focus into a replacement workspace after saving (openAfterSave=%s)",
    async (openAfterSave) => {
      await renderWithMockApi();
      await screen.findByText("manifest.json");
      const pendingFrames: FrameRequestCallback[] = [];
      const captureFrame = (callback: FrameRequestCallback): number => pendingFrames.push(callback);
      const requestFrame = vi
        .spyOn(window, "requestAnimationFrame")
        .mockImplementation(captureFrame);
      const { actions } = createHarness({ dialog: manualBucketDialog("logs") });
      try {
        await actions.saveManualBucket(openAfterSave);
      } finally {
        requestFrame.mockRestore();
      }
      expect(pendingFrames).toHaveLength(1);

      // Keep the old action's pending frame while replacing the app, as happens
      // between tests sharing the renderer module registry.
      cleanup();
      resetRendererStores();
      await renderWithMockApi();
      await screen.findByText("manifest.json");
      const nextControl = openAfterSave
        ? screen.getByRole("button", { name: "Bucket actions" })
        : screen.getByRole("textbox", { name: "Path or S3 URI" });
      nextControl.focus();

      const nextFrame = vi.spyOn(window, "requestAnimationFrame").mockImplementation(captureFrame);
      try {
        await act(async () => pendingFrames.shift()?.(0));
        expect(nextControl).toHaveFocus();
        expect(pendingFrames).toHaveLength(0);
      } finally {
        nextFrame.mockRestore();
      }

      await chooseSidebarBucketAction(userEvent.setup(), "Add manual bucket");
      expect(
        await screen.findByRole("dialog", { name: manualBucketHeadingName }),
      ).toBeInTheDocument();
    },
  );
});
