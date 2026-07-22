/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { fireEvent, screen, waitFor } from "@testing-library/react";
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

    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Object preview" })).toBeInTheDocument(),
    );

    await user.keyboard("{Escape}");

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
  });

  it("closes the preview overlay from the backdrop without clearing selection", async () => {
    await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);

    await user.keyboard(" ");
    await waitFor(() =>
      expect(screen.getByRole("dialog", { name: "Object preview" })).toBeInTheDocument(),
    );
    const backdrop = document.querySelector("[data-slot='dialog-overlay']");
    expect(backdrop).toBeInstanceOf(HTMLElement);

    fireEvent.click(backdrop as HTMLElement);

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Object preview" })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole("rowheader", { name: "manifest.json" }).closest("tr")).toHaveAttribute(
      "aria-selected",
      "true",
    );
    expect(screen.getByText("s3://example-backups/manifest.json")).toBeInTheDocument();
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

    const inspectorPane = document.querySelector("aside.inspector");
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");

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
    expect(inspectorPane).toHaveAttribute("aria-hidden", "true");
    expectPreviewOverlay();
  });
});
