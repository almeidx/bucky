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
  renderWithMockApi,
  selectManifest,
} from "../../../../test/appTestHarness.js";

describe("optimistic delete preview cleanup flow", () => {
  installAppTestHooks();

  it("cancels in-flight previews for objects removed by optimistic delete cleanup", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const previewResult = deferred<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    const requestId = vi.mocked(api.preview).mock.calls[0]?.[0].requestId;
    expect(await screen.findByRole("dialog", { name: "manifest.json" })).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { hidden: true, name: "Delete Selection" }));
    expect(await screen.findByText("Delete manifest.json?")).toBeInTheDocument();
    await user.click(screen.getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    expect(api.cancelPreviewRequest).toHaveBeenCalledWith(requestId);
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();

    await act(async () => {
      previewResult.resolve({
        kind: "text",
        title: "manifest.json",
        bytesFetched: 20,
        text: "late deleted preview",
      });
      await previewResult.promise;
    });

    expect(screen.queryByText("late deleted preview")).not.toBeInTheDocument();
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "manifest.json" })).toBeNull();
  });

  it("clears completed previews for objects removed by optimistic delete cleanup", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.updateTab).mockClear();

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    const previewDialog = await screen.findByRole("dialog", { name: "manifest.json" });
    expect(within(previewDialog).getByText(/"ok": true/u)).toBeInTheDocument();

    await user.keyboard("{Control>}k{/Control}");
    await user.click(screen.getByRole("option", { hidden: true, name: "Delete Selection" }));
    const deleteDialog = await screen.findByRole("alertdialog", { name: "Delete" });
    await user.click(within(deleteDialog).getByLabelText("Confirm delete"));

    await waitFor(() =>
      expect(api.startDelete).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
      }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(/"ok": true/u)).not.toBeInTheDocument();
    expect(api.cancelPreviewRequest).not.toHaveBeenCalled();
    expect(screen.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
    const objectList = screen.getByRole("grid", { name: "Object list" });
    expect(within(objectList).queryByRole("rowheader", { name: "manifest.json" })).toBeNull();
  });
});
