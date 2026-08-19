/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { TabId } from "../../../../shared/types.js";
import {
  connectionId,
  getObjectTableScrollElement,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("workspace active tab recovery flow", () => {
  installAppTestHooks();

  it("recovers connection selection when restored active tab state is missing", async () => {
    const restoredState = makeState();
    restoredState.activeTabId = "tab_missing" as TabId;
    const { api } = await renderWithMockApi({ appState: restoredState });
    const user = userEvent.setup();

    await screen.findByLabelText("Select connection AWS");
    expect(api.listPrefix).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Select connection AWS"));

    await waitFor(() =>
      expect(api.updateTab).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: undefined,
          prefix: "",
          filterText: "",
          selectedKeys: [],
          selectedRowIds: [],
          loaded: false,
          historyBack: [],
          historyForward: [],
        }),
      ),
    );
    const objectList = screen.getByLabelText("Object list");
    expect(
      within(getObjectTableScrollElement(objectList)).getByText(
        "Choose a bucket from Navigation to browse its objects.",
      ),
    ).toBeInTheDocument();
    expect(await screen.findByLabelText("Open bucket example-backups")).toBeInTheDocument();
    expect(api.listPrefix).not.toHaveBeenCalled();
  });
});
