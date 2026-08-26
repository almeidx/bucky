/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  expectPreviewOverlay,
  installAppTestHooks,
  makeState,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("object preview flow integration", () => {
  installAppTestHooks();

  it("opens the selected object preview from Space", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expectPreviewOverlay();
  });

  it("closes the preview overlay with Escape without clearing selection", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    const objectList = screen.getByRole("grid", { name: "Object list" });

    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "manifest.json" })).toBeInTheDocument(),
    );

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(objectList).toHaveFocus();
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
  });

  it("closes the preview from its singular close action and restores grid focus", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    const objectList = screen.getByRole("grid", { name: "Object list" });

    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "manifest.json" })).toBeInTheDocument(),
    );
    await user.click(screen.getByRole("button", { name: "Close preview" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "manifest.json" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(objectList).toHaveFocus();
    expect(screen.getByRole("heading", { name: "manifest.json" })).toBeInTheDocument();
  });

  it("shows the selected object preview in an overlay without opening the inspector from Space", async () => {
    const { api } = await renderWithMockApi({
      appState: makeState({}, { inspectorOpen: false }),
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");
    await user.click(screen.getByText("manifest.json"));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    vi.mocked(api.setLayout).mockClear();
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();

    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();

    await user.keyboard(" ");

    await waitFor(() =>
      expect(api.preview).toHaveBeenCalledWith(
        expect.objectContaining({
          connectionId,
          bucket: "example-backups",
          key: "manifest.json",
          requestId: expect.stringMatching(/^preview-/u),
        }),
      ),
    );
    expect(api.setLayout).not.toHaveBeenCalled();
    expect(document.querySelector("aside.inspector")).not.toBeInTheDocument();
    expectPreviewOverlay();
  });
});
