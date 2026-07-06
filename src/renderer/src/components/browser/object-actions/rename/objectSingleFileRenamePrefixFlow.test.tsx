/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { connectionId, installAppTestHooks } from "../../../../test/appTestHarness.js";
import {
  clearRenameMocks,
  findObjectList,
  openRenameFileDialogWithF2,
  renderSingleFileRenameRows,
  selectSourceRow,
  sourceObjectRow,
  submitRenameFile,
  typeRenameTarget,
} from "./objectSingleFileRenameFlowTestHelpers.js";

describe("single-file object rename prefix flow", () => {
  installAppTestHooks();

  it("uses the visible file name when a single-file rename row is outside the current prefix", async () => {
    const row = sourceObjectRow({ key: "external/meta.json", prefix: "api/" });
    const { api } = await renderSingleFileRenameRows([row]);
    const user = userEvent.setup();

    const objectList = await findObjectList();
    await selectSourceRow(user, objectList);
    clearRenameMocks(api);

    const dialog = await openRenameFileDialogWithF2(user);
    const nameInput = within(dialog).getByLabelText("New file name");

    expect(nameInput).toHaveValue("meta.json");

    await typeRenameTarget(user, dialog, "renamed.json");
    await submitRenameFile(user, dialog);

    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          sourceBucket: "example-backups",
          destinationBucket: "example-backups",
          destinationPrefix: "api/",
          items: [
            expect.objectContaining({
              sourceKey: "external/meta.json",
              destinationKey: "api/renamed.json",
            }),
          ],
        }),
      ),
    );
  });
});
