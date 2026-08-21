/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import type { NormalizedError, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeManifestDetails,
  makeState,
  nextTick,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";

describe("object preview request flow", () => {
  installAppTestHooks();

  it("does not start object previews after active tab changes during detail preflight", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const detailsResult = Promise.withResolvers<Awaited<ReturnType<BuckyApi["headObject"]>>>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.preview).mockClear();
    vi.mocked(api.headObject).mockImplementationOnce(() => detailsResult.promise);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() =>
      expect(api.headObject).toHaveBeenCalledWith(
        connectionId,
        "example-backups",
        "manifest.json",
        false,
      ),
    );
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      detailsResult.resolve(makeManifestDetails());
      await detailsResult.promise;
    });

    expect(
      await screen.findByText("Preview selection changed. Select the object again to preview it."),
    ).toBeInTheDocument();
    expect(api.preview).not.toHaveBeenCalled();
    expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument();
  });

  it("does not render object preview results after active tab changes", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const previewResult = Promise.withResolvers<Preview>();
    const initialState = makeState();
    const switchedSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        preview: vi.fn(() => previewResult.promise),
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(switchedSnapshot);
    });
    await act(async () => {
      previewResult.resolve({
        kind: "text",
        title: "manifest.json",
        bytesFetched: 13,
        text: "stale preview",
      });
      await previewResult.promise;
    });

    await waitFor(() =>
      expect(screen.queryByRole("button", { name: "Cancel preview" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText("stale preview")).not.toBeInTheDocument();
  });

  it("does not update the object details store after unmounting during object preview", async () => {
    type Preview = Awaited<ReturnType<BuckyApi["preview"]>>;
    const previewResult = Promise.withResolvers<Preview>();
    const { api } = await renderWithMockApi({
      api: {
        preview: vi.fn(() => previewResult.promise),
      },
    });
    const { objectDetailsStore } = await import("../../state/objectDetailsStore.js");
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByRole("button", { name: "Preview object" }));
    await waitFor(() => expect(api.preview).toHaveBeenCalled());
    await waitFor(() => expect(objectDetailsStore.state.inspector?.key).toBe("manifest.json"));

    cleanup();
    expect(objectDetailsStore.state).toEqual({});

    await act(async () => {
      previewResult.resolve({
        bytesFetched: 12,
        kind: "text",
        text: "late preview",
        title: "manifest.json",
      });
      await previewResult.promise;
      await nextTick();
    });

    expect(objectDetailsStore.state).toEqual({});
  });

  it("stops object previews when the detail refresh fails", async () => {
    const detailsError: NormalizedError = {
      category: "access-denied",
      title: "Permission denied",
      message: "The provider denied head object.",
      hint: "Check that the credentials allow s3:GetObject for the object key.",
    };
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    await selectManifest(user);
    vi.mocked(api.headObject).mockClear();
    vi.mocked(api.headObject).mockRejectedValueOnce(detailsError);
    vi.mocked(api.preview).mockClear();

    await user.click(screen.getByRole("button", { name: "Preview object" }));

    expect(await screen.findByRole("alert")).toHaveTextContent("The provider denied head object.");
    expect(api.preview).not.toHaveBeenCalled();
    const inspectorPane = document.querySelector(".inspector");
    expect(inspectorPane).toBeInstanceOf(HTMLElement);
    const inspectorView = within(inspectorPane as HTMLElement);
    expect(inspectorView.queryByText("Raw key", { selector: "dt" })).not.toBeInTheDocument();
    expect(inspectorView.queryByRole("heading", { name: "manifest.json" })).not.toBeInTheDocument();
  });
});
