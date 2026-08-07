/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, fireEvent, screen, waitFor } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { installAppTestHooks, makeState } from "../../../test/appTestHarness.js";
import { renderPendingFilterUpdate } from "./objectListFilterFlowTestHelpers.js";

describe("object list filter stale persistence flow", () => {
  installAppTestHooks();

  it("does not apply loaded-row filters after active tab changes during persistence", async () => {
    const { api, filterUpdate, pushSnapshot, switchedSnapshot } = await renderPendingFilterUpdate();

    fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
      target: { value: "readme" },
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
    await waitFor(() => expect(pushSnapshot()).toBeDefined());
    act(() => {
      pushSnapshot()?.(switchedSnapshot);
    });
    await act(async () => {
      filterUpdate.resolve(makeState({ filterText: "readme" }));
      await filterUpdate.promise;
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).toHaveBeenCalledTimes(1);
  });

  it("does not surface filter persistence failures after active tab changes", async () => {
    const { api, filterUpdate, pushSnapshot, switchedSnapshot } = await renderPendingFilterUpdate();

    fireEvent.change(screen.getByLabelText("Toolbar filter loaded rows"), {
      target: { value: "readme" },
    });

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({ filterText: "readme" }),
      ),
    );
    await waitFor(() => expect(pushSnapshot()).toBeDefined());
    act(() => {
      pushSnapshot()?.(switchedSnapshot);
    });
    await act(async () => {
      filterUpdate.reject(new Error("State store unavailable."));
      await filterUpdate.promise.catch(() => undefined);
    });

    expect(
      await screen.findByText("View state changed. Repeat the action to continue."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("Filter update failed: State store unavailable."),
    ).not.toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("archive/");
    expect(api.updateTab).toHaveBeenCalledTimes(1);
  });
});
