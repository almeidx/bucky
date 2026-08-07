/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks } from "../../test/appTestHarness.js";
import {
  renderInProgressPreview,
  textPreview,
} from "./objectPreviewCancellationFlowTestHelpers.js";

describe("object preview overlay cancellation flow", () => {
  installAppTestHooks();

  it("cancels in-flight object previews when the overlay closes", async () => {
    const { api, previewResult, requestId, user } = await renderInProgressPreview();

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);

    await act(async () => {
      previewResult.resolve(textPreview("late preview"));
      await previewResult.promise;
    });

    expect(screen.queryByText("late preview")).not.toBeInTheDocument();
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
  });
});
