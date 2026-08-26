/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { connectionId, installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  chooseDownloadDestination,
  chooseExactDownloadFile,
  downloadDialogName,
  expectManifestDownloadStarted,
  expectManifestFileDownloadStarted,
  expectNoUnhandledRejection,
  openManifestDownloadDialog,
  submitDownload,
} from "./downloadRequestFlowTestHelpers.js";

describe("download request flow", () => {
  installAppTestHooks();

  describe("exact-file destinations", () => {
    it("reopens exact-file download picking from the selected file path", async () => {
      const chooseSavePath = vi
        .fn()
        .mockResolvedValueOnce("/tmp/downloads/manifest.json")
        .mockResolvedValueOnce("/tmp/downloads/manifest-copy.json");
      const { api } = await renderWithMockApi({ api: { chooseSavePath } });
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await chooseExactDownloadFile(user);
      expect(screen.getByLabelText("Download destination")).toHaveValue(
        "/tmp/downloads/manifest.json",
      );

      await chooseExactDownloadFile(user);

      expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
      expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "/tmp/downloads/manifest.json");
      expect(screen.getByLabelText("Download destination")).toHaveValue(
        "/tmp/downloads/manifest-copy.json",
      );
    });

    it("starts single-object downloads to an exact file path", async () => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await chooseExactDownloadFile(user);

      expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json");
      expect(screen.getByLabelText("Download destination")).toHaveValue(
        "/tmp/bucky-downloads/custom-manifest.json",
      );
      expect(
        screen.getByText("This object will be saved to the exact file path shown."),
      ).toBeInTheDocument();
      expect(
        screen.queryByRole("checkbox", { name: "Remember as default download directory" }),
      ).not.toBeInTheDocument();

      await submitDownload(user);

      await expectManifestFileDownloadStarted(api, "/tmp/bucky-downloads/custom-manifest.json");
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    });

    it("re-prompts for an exact file path when starting with a blank file destination", async () => {
      const chooseSavePath = vi
        .fn()
        .mockResolvedValueOnce("/tmp/downloads/manifest.json")
        .mockResolvedValueOnce("/tmp/downloads/final-manifest.json");
      const { api } = await renderWithMockApi({ api: { chooseSavePath } });
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await chooseExactDownloadFile(user);
      await user.clear(screen.getByLabelText("Download destination"));
      expect(screen.getByLabelText("Download destination")).toHaveAttribute(
        "placeholder",
        "Choose an exact file path",
      );
      expect(
        screen.queryByText("This object will be saved to the exact file path shown."),
      ).not.toBeInTheDocument();
      await submitDownload(user);

      await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledTimes(2));
      expect(api.chooseSavePath).toHaveBeenNthCalledWith(1, "manifest.json");
      expect(api.chooseSavePath).toHaveBeenNthCalledWith(2, "manifest.json");
      await expectManifestFileDownloadStarted(api, "/tmp/downloads/final-manifest.json");
      expect(api.chooseDirectory).not.toHaveBeenCalled();
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    });

    it("keeps the download dialog in directory mode when exact-file picking is canceled", async () => {
      const { api } = await renderWithMockApi({
        api: {
          chooseSavePath: vi.fn(async () => undefined),
        },
      });
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await chooseExactDownloadFile(user);

      await waitFor(() => expect(api.chooseSavePath).toHaveBeenCalledWith("manifest.json"));
      expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(screen.queryByText("Exact file path selected.")).not.toBeInTheDocument();
      expect(screen.queryByText(/Download destination selection failed/u)).not.toBeInTheDocument();
      expect(api.chooseDirectory).not.toHaveBeenCalled();
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("surfaces exact-file picker failures without closing the dialog", async () => {
      const { api } = await renderWithMockApi({
        api: {
          chooseSavePath: vi.fn(async () => {
            throw new Error("Save picker unavailable.");
          }),
        },
      });
      const user = userEvent.setup();

      await expectNoUnhandledRejection(async () => {
        const dialog = await openManifestDownloadDialog(user);
        await chooseExactDownloadFile(user);

        expect(
          await within(dialog).findByRole("alert", { name: "Action failed" }),
        ).toHaveTextContent("Download destination selection failed: Save picker unavailable.");
        expect(screen.getByLabelText("Download destination")).toHaveValue("");
        expect(api.startDownload).not.toHaveBeenCalled();
      });
    });
  });

  describe("directory destinations", () => {
    it("shows one frozen preparation state and restores Browse focus after picker cancellation", async () => {
      const directoryPick = Promise.withResolvers<string | undefined>();
      const { api } = await renderWithMockApi({
        api: { chooseDirectory: vi.fn(() => directoryPick.promise) },
      });
      const user = userEvent.setup();

      const dialog = await openManifestDownloadDialog(user);
      const browse = within(dialog).getByRole("button", { name: "Browse" });
      await user.click(browse);

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      expect(within(dialog).getByRole("button", { name: "Choosing folder" })).toBeDisabled();
      expect(within(dialog).getByLabelText("Download destination")).toBeDisabled();
      expect(within(dialog).getByLabelText("Local conflict policy")).toBeDisabled();
      expect(
        within(dialog).getByRole("checkbox", { name: "Always ask before downloads" }),
      ).toHaveAttribute("aria-disabled", "true");
      expect(within(dialog).getByRole("button", { name: "Cancel" })).toBeDisabled();
      expect(within(dialog).getByLabelText("Start download")).toBeDisabled();
      expect(screen.getByRole("status", { name: "Download status" })).toHaveTextContent(
        "Choosing download folder.",
      );

      await act(async () => {
        directoryPick.resolve(undefined);
        await directoryPick.promise;
      });
      const restoredBrowse = within(dialog).getByRole("button", { name: "Browse" });
      await waitFor(() => expect(restoredBrowse).toHaveFocus());
      expect(within(dialog).getByLabelText("Download destination")).toHaveValue("");
      expect(within(dialog).getByLabelText("Local conflict policy")).toHaveValue("rename");
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("surfaces download dialog start failures without closing the dialog", async () => {
      const { api } = await renderWithMockApi({
        api: {
          startDownload: vi.fn(async () => {
            throw new Error("Download queue unavailable.");
          }),
        },
      });
      const user = userEvent.setup();

      await expectNoUnhandledRejection(async () => {
        const dialog = await openManifestDownloadDialog(user);
        await chooseDownloadDestination(user);
        await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
        await submitDownload(user);

        await expectManifestDownloadStarted(api, {
          destination: "/tmp/bucky-downloads",
          conflictPolicy: "overwrite",
        });
        expect(
          await within(dialog).findByRole("alert", { name: "Action failed" }),
        ).toHaveTextContent("Download start failed: Download queue unavailable.");
        expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
        expect(screen.getByLabelText("Download destination")).toHaveValue("/tmp/bucky-downloads");
        expect(screen.getByLabelText("Start download")).toBeEnabled();
        expect(screen.getByLabelText("Start download")).toHaveFocus();
      });
    });

    it("uses a manually typed one-off download destination without storing it", async () => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await user.clear(screen.getByLabelText("Download destination"));
      await user.type(screen.getByLabelText("Download destination"), "/tmp/one-off-downloads");
      await user.click(
        screen.getByRole("checkbox", { name: "Remember as default download directory" }),
      );
      await user.selectOptions(screen.getByLabelText("Local conflict policy"), "overwrite");
      await submitDownload(user);

      await expectManifestDownloadStarted(api, {
        destination: "/tmp/one-off-downloads",
        conflictPolicy: "overwrite",
      });
      expect(api.chooseDirectory).not.toHaveBeenCalled();
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
    });

    it("keeps the download dialog open when the start-time directory picker is canceled", async () => {
      const { api } = await renderWithMockApi({
        api: {
          chooseDirectory: vi.fn(async () => undefined),
        },
      });
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await submitDownload(user);

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      expect(screen.getByRole("dialog", { name: downloadDialogName })).toBeInTheDocument();
      expect(screen.getByLabelText("Download destination")).toHaveValue("");
      expect(screen.queryByText(/Download destination selection failed/u)).not.toBeInTheDocument();
      await waitFor(() => expect(screen.getByLabelText("Start download")).toHaveFocus());
      expect(api.setDownloadPreferences).not.toHaveBeenCalled();
      expect(api.startDownload).not.toHaveBeenCalled();
    });

    it("establishes the first default download directory from the start-time picker", async () => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();

      await openManifestDownloadDialog(user);
      await submitDownload(user);

      await waitFor(() => expect(api.chooseDirectory).toHaveBeenCalledWith(undefined));
      await waitFor(() =>
        expect(api.setDownloadPreferences).toHaveBeenCalledWith("/tmp/bucky-downloads", false),
      );
      await expectManifestDownloadStarted(api, {
        destination: "/tmp/bucky-downloads",
        conflictPolicy: "rename",
      });
      await waitFor(() =>
        expect(screen.queryByRole("dialog", { name: downloadDialogName })).not.toBeInTheDocument(),
      );
    });

    it.each([
      { reachedVia: "Browse", openPicker: chooseDownloadDestination },
      { reachedVia: "Start download", openPicker: submitDownload },
    ])(
      "surfaces download directory picker failures reached via $reachedVia without starting a transfer",
      async ({
        openPicker,
        reachedVia,
      }: {
        openPicker: (user: UserEvent) => Promise<void>;
        reachedVia: string;
      }) => {
        const { api } = await renderWithMockApi({
          api: {
            chooseDirectory: vi.fn(async () => {
              throw new Error("Portal picker unavailable.");
            }),
          },
        });
        const user = userEvent.setup();

        await expectNoUnhandledRejection(async () => {
          const dialog = await openManifestDownloadDialog(user);
          await openPicker(user);

          expect(
            await within(dialog).findByRole("alert", { name: "Action failed" }),
          ).toHaveTextContent("Download destination selection failed: Portal picker unavailable.");
          expect(screen.getByLabelText("Download destination")).toHaveValue("");
          await waitFor(() =>
            expect(
              reachedVia === "Browse"
                ? screen.getByRole("button", { name: "Browse" })
                : screen.getByLabelText("Start download"),
            ).toHaveFocus(),
          );
          expect(api.setDownloadPreferences).not.toHaveBeenCalled();
          expect(api.startDownload).not.toHaveBeenCalled();
        });
      },
    );
  });

  describe("prefix selections", () => {
    it("selects all loaded rows and starts batch downloads with prefixes", async () => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      await screen.findByText("manifest.json");
      vi.mocked(api.updateTab).mockClear();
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
      expect(
        await screen.findByText(/the total is still being discovered until enumeration finishes/u),
      ).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Save as file" })).not.toBeInTheDocument();
      await user.click(await screen.findByRole("button", { name: "Browse" }));
      await user.click(screen.getByLabelText("Start download"));

      await waitFor(() =>
        expect(api.startDownload).toHaveBeenCalledWith({
          connectionId,
          bucket: "example-backups",
          keys: ["manifest.json", "README.md"],
          prefixes: ["configs/"],
          destination: "/tmp/bucky-downloads",
          destinationKind: "directory",
          conflictPolicy: "rename",
        }),
      );
      expect(api.chooseSavePath).not.toHaveBeenCalled();
    });
  });
});
