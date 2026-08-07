/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { installAppTestHooks, renderWithMockApi } from "../../../test/appTestHarness.js";
import {
  parentNavigationListPrefix,
  parentNavigationState,
} from "./browserNavigationFlowTestHelpers.js";

describe("browser navigation flow", () => {
  installAppTestHooks();

  it("navigates to the parent prefix from the toolbar Up button", async () => {
    const listPrefix = parentNavigationListPrefix();
    const state = parentNavigationState();
    const { api } = await renderWithMockApi({ appState: state, api: { listPrefix } });
    const user = userEvent.setup();

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(
        expect.objectContaining({ prefix: "configs/database/" }),
      ),
    );
    const upButton = screen.getByLabelText("Up");
    expect(upButton).toBeEnabled();

    vi.mocked(api.updateTab).mockClear();
    listPrefix.mockClear();
    await user.click(upButton);

    await waitFor(() =>
      expect(listPrefix).toHaveBeenCalledWith(expect.objectContaining({ prefix: "configs/" })),
    );
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          prefix: "configs/",
          sort: undefined,
          selectedKeys: [],
          loaded: true,
        }),
      ),
    );
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("configs/");
  });

  it("keeps the toolbar Up button disabled at bucket root", async () => {
    await renderWithMockApi();

    await screen.findByText("manifest.json");

    expect(screen.getByLabelText("Up")).toHaveAttribute("aria-disabled", "true");
  });
});
