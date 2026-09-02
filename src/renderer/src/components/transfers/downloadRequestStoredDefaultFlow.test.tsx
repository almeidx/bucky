/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { BuckyApi } from "../../../../preload/api.js";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import { expectNoUnhandledRejection } from "./downloadRequestFlowTestHelpers.js";

describe("download request stored-default flow", () => {
  installAppTestHooks();

  it("coalesces shortcut activation while one saved-default target check is pending", async () => {
    const targetCheck = Promise.withResolvers<boolean>();
    const startDownload = Promise.withResolvers<Awaited<ReturnType<BuckyApi["startDownload"]>>>();
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(() => targetCheck.promise),
        startDownload: vi.fn(() => startDownload.promise),
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));
    await waitFor(() => expect(api.localPathExists).toHaveBeenCalledOnce());
    expect(screen.getByRole("button", { name: "Preparing download" })).toBeDisabled();
    expect(screen.getByRole("status", { name: "Download status" })).toHaveTextContent(
      "Checking download location.",
    );
    await waitFor(() =>
      expect(api.setNativeMenuState).toHaveBeenLastCalledWith(
        expect.objectContaining({ downloadPending: true }),
      ),
    );

    screen.getByLabelText("Object list").focus();
    await user.keyboard("{Control>}d{/Control}");
    expect(api.localPathExists).toHaveBeenCalledOnce();
    expect(api.startDownload).not.toHaveBeenCalled();

    await act(async () => {
      targetCheck.resolve(false);
      await targetCheck.promise;
    });
    await waitFor(() => expect(api.startDownload).toHaveBeenCalledOnce());
    expect(screen.getByRole("status", { name: "Download status" })).toHaveTextContent(
      "Starting download.",
    );
    await act(async () => {
      startDownload.resolve({} as Awaited<ReturnType<BuckyApi["startDownload"]>>);
      await startDownload.promise;
    });
    await waitFor(() => expect(screen.getByLabelText("Download")).toBeEnabled());
  });

  it.each([
    {
      scenario: "a stored default download directory",
      defaultDownloadDirectory: "/tmp/default-downloads",
      probedPath: "/tmp/default-downloads/manifest.json",
    },
    {
      scenario: "a stored root directory without a double slash",
      defaultDownloadDirectory: "/",
      probedPath: "/manifest.json",
    },
  ])("quick-starts downloads with $scenario", async ({ defaultDownloadDirectory, probedPath }) => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    await waitFor(() => expect(api.localPathExists).toHaveBeenCalledWith(probedPath));
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: defaultDownloadDirectory,
        destinationKind: "directory",
        pathLayout: "selection",
        conflictPolicy: "ask",
      }),
    );
    expect(api.chooseDirectory).not.toHaveBeenCalled();
  });

  it("opens download options when a stored-default single-object target exists", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: { localPathExists: vi.fn(async () => true) },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByLabelText("If a file already exists")).toHaveValue("rename");
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("If a file already exists"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        pathLayout: "selection",
        conflictPolicy: "skip",
      }),
    );
  });

  it("opens download options for stored-default batch downloads before choosing a policy", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
    });
    const user = userEvent.setup();
    await screen.findByText("manifest.json");

    screen.getByLabelText("Object list").focus();
    await user.keyboard("{Control>}a{/Control}");
    await waitFor(() =>
      expect(api.updateTab).toHaveBeenLastCalledWith(
        expect.objectContaining({
          selectedKeys: ["configs/", "manifest.json", "README.md"],
        }),
      ),
    );
    await user.click(screen.getByLabelText("Download"));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByText("2 files and 1 folder")).toBeInTheDocument();
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("If a file already exists"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: ["configs/"],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        pathLayout: "selection",
        conflictPolicy: "skip",
      }),
    );
  });

  it("opens download options when always-ask is enabled despite a stored default", async () => {
    const { api } = await renderWithMockApi({
      config: {
        defaultDownloadDirectory: "/tmp/default-downloads",
        alwaysAskDownloadDirectory: true,
      },
    });
    const user = userEvent.setup();
    await selectManifest(user);

    await user.click(screen.getByLabelText("Download"));

    expect(await screen.findByLabelText("Download destination")).toHaveValue(
      "/tmp/default-downloads",
    );
    expect(screen.getByRole("checkbox", { name: "Always ask before downloads" })).toBeChecked();
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.click(screen.getByRole("checkbox", { name: "Always ask before downloads" }));
    await user.selectOptions(screen.getByLabelText("If a file already exists"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/default-downloads", false),
    );
    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
        pathLayout: "selection",
        conflictPolicy: "skip",
      }),
    );
  });

  it("opens download options when the stored-default target check fails", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        localPathExists: vi.fn(async () => {
          throw new Error("Path probe unavailable.");
        }),
      },
    });
    const user = userEvent.setup();

    await expectNoUnhandledRejection(async () => {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));

      await waitFor(() =>
        expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
      );
      const dialog = screen.getByRole("dialog", { name: "Download" });
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Download target check failed: Path probe unavailable.",
      );
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/default-downloads");
      expect(screen.getByLabelText("If a file already exists")).toHaveValue("rename");
      expect(screen.getByLabelText("Download destination")).toHaveFocus();
      expect(api.startDownload).not.toHaveBeenCalled();
    });
  });

  it("surfaces stored-default download start failures without unhandled rejection", async () => {
    const { api } = await renderWithMockApi({
      config: { defaultDownloadDirectory: "/tmp/default-downloads" },
      api: {
        startDownload: vi.fn(async () => {
          throw new Error("Download queue unavailable.");
        }),
      },
    });
    const user = userEvent.setup();

    await expectNoUnhandledRejection(async () => {
      await selectManifest(user);

      await user.click(screen.getByLabelText("Download"));

      await waitFor(() =>
        expect(api.localPathExists).toHaveBeenCalledWith("/tmp/default-downloads/manifest.json"),
      );
      await waitFor(() =>
        expect(api.startDownload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json"],
          prefixes: [],
          destination: "/tmp/default-downloads",
          destinationKind: "directory",
          pathLayout: "selection",
          conflictPolicy: "ask",
        }),
      );
      const dialog = screen.getByRole("dialog", { name: "Download" });
      expect(await within(dialog).findByRole("alert", { name: "Action failed" })).toHaveTextContent(
        "Download start failed: Download queue unavailable.",
      );
      expect(screen.getByLabelText("Download destination")).toHaveFocus();
    });
  });
});
