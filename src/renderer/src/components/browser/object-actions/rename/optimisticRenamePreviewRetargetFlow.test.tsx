/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../../../preload/api.js";
import {
  connectionId,
  deferred,
  installAppTestHooks,
  makeManifestDetails,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";

describe("optimistic rename preview retarget flow", () => {
  installAppTestHooks();

  it("clears an in-flight object preview request after optimistic rename updates its key", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    type Details = Awaited<ReturnType<BuckyApi["headObject"]>>;
    const manifestDetails = makeManifestDetails();
    const previewDetails = deferred<Details>();
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        headObject: vi
          .fn()
          .mockResolvedValueOnce(manifestDetails)
          .mockImplementationOnce(() => previewDetails.promise),
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    await user.click(
      within(inspectorPane as HTMLElement).getByRole("button", { name: "Preview object" }),
    );

    screen.getByRole("grid", { name: "Object list" }).focus();
    await user.keyboard("{F2}");
    const dialog = await screen.findByRole("dialog", { name: "Rename File" });
    const nameInput = within(dialog).getByLabelText("New file name");
    await user.clear(nameInput);
    await user.type(nameInput, "renamed.json");

    await act(async () => {
      previewDetails.resolve(manifestDetails);
      await previewDetails.promise;
    });
    await waitFor(() => expect(api.preview).toHaveBeenCalledTimes(1));
    expect(
      await screen.findByRole("button", { hidden: true, name: "Cancel preview" }),
    ).toBeInTheDocument();

    await user.click(within(dialog).getByLabelText("Rename file"));
    await waitFor(() =>
      expect(api.startRename).toHaveBeenCalledWith(
        connectionId,
        expect.objectContaining({
          items: [
            expect.objectContaining({
              destinationKey: "renamed.json",
              sourceKey: "manifest.json",
            }),
          ],
        }),
      ),
    );

    await act(async () => {
      previewResult.resolve({
        bytesFetched: 12,
        kind: "text",
        text: "preview finished",
        title: "manifest.json",
      });
      await previewResult.promise;
      await nextTick();
    });

    expect(await screen.findByText("preview finished")).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument(),
    );
  });
});
