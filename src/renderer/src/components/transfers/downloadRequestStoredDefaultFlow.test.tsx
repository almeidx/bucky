/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import {
  connectionId,
  installAppTestHooks,
  renderWithMockApi,
  selectManifest,
} from "../../test/appTestHarness.js";
import { expectNoUnhandledRejection } from "./downloadRequestFlowTestHelpers.js";

describe("download request stored-default flow", () => {
  installAppTestHooks();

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
    expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json"],
        prefixes: [],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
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
    expect(
      screen.getByText(/the total is still being discovered until enumeration finishes/u),
    ).toBeInTheDocument();
    expect(api.localPathExists).not.toHaveBeenCalled();
    expect(api.startDownload).not.toHaveBeenCalled();

    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "skip");
    await user.click(screen.getByLabelText("Start download"));

    await waitFor(() =>
      expect(api.startDownload).toHaveBeenCalledWith({
        connectionId,
        bucket: "example-backups",
        keys: ["manifest.json", "README.md"],
        prefixes: ["configs/"],
        destination: "/tmp/default-downloads",
        destinationKind: "directory",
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
    await user.selectOptions(screen.getByLabelText("Local conflict policy"), "skip");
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
      expect(
        await screen.findByText("Download target check failed: Path probe unavailable."),
      ).toBeInTheDocument();
      expect(screen.getByRole("dialog", { name: "Download" })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/default-downloads");
      expect(screen.getByLabelText("Local conflict policy")).toHaveValue("rename");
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
          conflictPolicy: "ask",
        }),
      );
      expect(
        await screen.findByText("Download start failed: Download queue unavailable."),
      ).toBeInTheDocument();
      expect(screen.queryByRole("dialog", { name: "Download" })).not.toBeInTheDocument();
    });
  });
});
