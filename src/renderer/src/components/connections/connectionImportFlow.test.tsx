/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { render, screen, waitFor, within } from "@testing-library/react";
import { userEvent, type UserEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  nextTick,
  renderWithMockApi,
} from "../../test/appTestHarness.js";
import { ConnectionImportSection } from "./ConnectionImportSection.js";

describe("connection import flow", () => {
  installAppTestHooks();

  it("imports discovered connections and toggles diagnostics", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:prod",
        source: "aws",
        profileName: "prod",
        displayName: "AWS prod",
        region: "us-east-1",
        hasSecret: true,
      },
    ]);

    await openImportDialog(user);
    expect(
      await screen.findByRole("button", {
        name: "Select AWS prod from AWS CLI, AWS S3",
      }),
    ).toHaveFocus();
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: AWS prod from AWS CLI",
      }),
    );

    expect(api.importConnection).toHaveBeenCalledWith("aws:prod", false, false);

    await user.click(screen.getByLabelText("Open diagnostics"));
    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ diagnosticsOpen: true }),
    );
    expect(await screen.findByText("File logging includes warnings only.")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Verbose logging"));

    expect(api.setVerboseLogging).toHaveBeenCalledWith(true);
    expect(await screen.findByText("File logging includes debug details.")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: "Close" }));

    expect(api.setLayout).toHaveBeenLastCalledWith(
      expect.objectContaining({ diagnosticsOpen: false }),
    );
    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "Diagnostics" })).not.toBeInTheDocument(),
    );
    expect(screen.getByLabelText("Open diagnostics")).toBeInTheDocument();
  });

  it("does not restore stale active tabs after import connection snapshots", async () => {
    const initialState = makeState();
    const staleSnapshot = makeActiveTabSwitchSnapshot(initialState);
    const baseConnection = staleSnapshot.config.connections[0]!;
    staleSnapshot.config.connections = [
      ...staleSnapshot.config.connections,
      {
        ...baseConnection,
        id: "conn_imported" as ConnectionId,
        displayName: "Imported Account",
        provider: "aws-s3",
        endpoint: "https://s3.amazonaws.com",
        region: "us-east-1",
        maskedAccessKeyId: "IMPO...TEST",
        pinnedBuckets: [],
        status: "unverified",
      },
    ];
    const { api } = await renderWithMockApi({
      appState: initialState,
      api: {
        importCandidates: vi.fn(async () => [
          {
            id: "aws:imported",
            source: "aws" as const,
            profileName: "imported",
            displayName: "Imported Account",
            region: "us-east-1",
            hasSecret: true,
          },
        ]),
        importConnection: vi.fn(async () => staleSnapshot),
      },
    });
    const user = userEvent.setup();

    await openImportDialog(user);
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Imported Account from AWS CLI",
      }),
    );

    expect(api.importConnection).toHaveBeenCalledWith("aws:imported", false, false);
    const importedConnection = await screen.findByLabelText("Select connection Imported Account");
    expect(importedConnection).toBeInTheDocument();
    await waitFor(() => expect(importedConnection).toHaveFocus());
    expect(screen.getByText("Imported Imported Account")).toBeInTheDocument();
    expect(screen.getByText("Source: AWS CLI.")).toBeInTheDocument();
    expect(screen.getByLabelText("Path or S3 URI")).toHaveValue("");
  });

  it("shows only masked material in import previews", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:default",
        source: "aws",
        profileName: "default",
        displayName: "AWS default",
        endpoint: "https://s3.amazonaws.com/?X-Amz-Signature=RAW_IMPORT_SECRET",
        region: "us-east-1",
        maskedAccessKeyId: "AKIA...VIEW",
        hasSecret: true,
      },
    ]);

    await openImportDialog(user);

    const candidateButton = await screen.findByRole("button", {
      name: "Select AWS default from AWS CLI, AWS S3",
    });
    const candidateItem = candidateButton.closest('[data-slot="item"]');
    expect(candidateItem).toBeInstanceOf(HTMLElement);
    const candidateView = within(candidateItem as HTMLElement);
    expect(candidateView.getByText("AWS default")).toBeInTheDocument();
    expect(candidateView.getByText("AWS CLI")).toBeInTheDocument();
    expect(candidateView.getByText("AWS S3")).toBeInTheDocument();
    expect(candidateView.getByText("Access key AKIA...VIEW")).toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SECRET/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/X-Amz-Signature/u)).not.toBeInTheDocument();
  });

  it("disables connection import when host config sources are unavailable", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
      },
    });
    const user = userEvent.setup();

    await user.click(await screen.findByLabelText("New connection"));
    const importButton = await screen.findByLabelText("Import connections");

    expect(importButton).toBeDisabled();
    expect(importButton).toHaveTextContent("Import unavailable");
    expect(
      screen.getByText("AWS CLI and rclone import files are unreadable or absent in this runtime."),
    ).toBeInTheDocument();

    await user.click(importButton);

    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("keeps unavailable import guidance scoped to the new connection dialog", async () => {
    const { api } = await renderWithMockApi({
      capabilities: {
        importAwsReadable: false,
        importRcloneReadable: false,
        warnings: [
          "AWS CLI import files are unreadable or absent.",
          "rclone import file is unreadable or absent.",
        ],
      },
    });
    const user = userEvent.setup();
    const importUnavailable =
      "AWS CLI and rclone import files are unreadable or absent in this runtime.";

    expect(screen.queryByText(importUnavailable)).not.toBeInTheDocument();
    expect(document.querySelector(".warning-stack")).toBeNull();

    await user.click(await screen.findByLabelText("New connection"));

    const dialog = await screen.findByRole("dialog", { name: "New Connection" });
    expect(within(dialog).getByText(importUnavailable)).toBeInTheDocument();
    expect(document.querySelector(".warning-stack")).toBeNull();

    await user.click(within(dialog).getByRole("button", { name: "Cancel" }));

    await waitFor(() =>
      expect(screen.queryByRole("dialog", { name: "New Connection" })).not.toBeInTheDocument(),
    );
    expect(screen.queryByText(importUnavailable)).not.toBeInTheDocument();
    expect(api.importCandidates).not.toHaveBeenCalled();
  });

  it("surfaces import discovery failures without unhandled rejection", async () => {
    await withoutUnhandledRejections(async () => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      vi.mocked(api.importCandidates).mockRejectedValueOnce(new Error("Import scan failed."));

      await openImportDialog(user);

      const dialog = await screen.findByRole("dialog", { name: "Import Connections" });
      expect(await within(dialog).findByText("Couldn’t scan profiles")).toBeInTheDocument();
      expect(within(dialog).getByText(/Import scan failed/u)).toBeInTheDocument();
      expect(within(dialog).getByRole("button", { name: "Retry scan" })).toHaveFocus();
      expect(within(dialog).queryByText("No importable profiles found")).not.toBeInTheDocument();
    });
  });

  it("surfaces import submission failures without clearing the candidate list", async () => {
    await withoutUnhandledRejections(async () => {
      const { api } = await renderWithMockApi();
      const user = userEvent.setup();
      vi.mocked(api.importCandidates).mockResolvedValueOnce([
        {
          id: "aws:prod",
          source: "aws",
          profileName: "prod",
          displayName: "AWS prod",
          region: "us-east-1",
          hasSecret: true,
        },
      ]);
      vi.mocked(api.importConnection).mockRejectedValueOnce(new Error("Import write failed."));

      await openImportDialog(user);
      await user.click(
        await screen.findByRole("button", {
          name: "Import selected: AWS prod from AWS CLI",
        }),
      );

      const dialog = await screen.findByRole("dialog", { name: "Import Connections" });
      expect(await within(dialog).findByText("Import failed")).toBeInTheDocument();
      expect(within(dialog).getByText(/Import write failed/u)).toBeInTheDocument();
      expect(
        within(dialog).getByRole("button", {
          name: "Select AWS prod from AWS CLI, AWS S3",
        }),
      ).toBeInTheDocument();
    });
  });

  it("requires explicit acceptance before importing HTTP connections with secrets", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "rclone:local",
        source: "rclone",
        profileName: "local",
        displayName: "Local object store",
        endpoint:
          "HTTP://AKIA_IMPORT:RAW_IMPORT_SECRET@127.0.0.1:9000/private?X-Amz-Signature=RAW_IMPORT_SIGNATURE&safe=1",
        hasSecret: true,
      },
    ]);

    await openImportDialog(user);
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Local object store from rclone",
      }),
    );

    expect(
      await screen.findByText(/Local object store uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(screen.getByText("http://127.0.0.1:9000")).toBeInTheDocument();
    expect(screen.queryByText(/AKIA_IMPORT/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SECRET/u)).not.toBeInTheDocument();
    expect(screen.queryByText(/RAW_IMPORT_SIGNATURE/u)).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();

    const acceptButton = screen.getByRole("button", {
      name: "Accept HTTP risk and import: Local object store from rclone",
    });
    expect(acceptButton).toHaveFocus();

    await user.click(screen.getByRole("button", { name: "Review profiles" }));
    expect(
      screen.getByRole("button", {
        name: "Select Local object store from rclone, Custom S3-compatible",
      }),
    ).toHaveFocus();

    await user.click(
      screen.getByRole("button", {
        name: "Import selected: Local object store from rclone",
      }),
    );
    await user.click(
      screen.getByRole("button", {
        name: "Accept HTTP risk and import: Local object store from rclone",
      }),
    );

    await waitFor(() =>
      expect(api.importConnection).toHaveBeenCalledWith("rclone:local", true, false),
    );
  });

  it("preflights plaintext storage and focuses its candidate-specific gate", async () => {
    const { api } = await renderWithMockApi({
      capabilities: { keyringAvailable: false },
    });
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:plaintext",
        source: "aws",
        profileName: "plaintext",
        displayName: "Plaintext import",
        hasSecret: true,
      },
    ]);

    await openImportDialog(user);
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Plaintext import from AWS CLI",
      }),
    );

    expect(api.importConnection).not.toHaveBeenCalled();
    expect(screen.getByText("Plaintext credential storage")).toBeInTheDocument();
    expect(screen.getByText(/plaintext config file/u)).toBeInTheDocument();
    const acceptButton = screen.getByRole("button", {
      name: "Allow plaintext and import: Plaintext import from AWS CLI",
    });
    expect(acceptButton).toHaveFocus();

    await user.click(acceptButton);

    await waitFor(() =>
      expect(api.importConnection).toHaveBeenCalledWith("aws:plaintext", false, true),
    );
  });

  it("keeps HTTP import warning endpoints blank when import metadata omits them", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();
    vi.mocked(api.importCandidates).mockResolvedValueOnce([
      {
        id: "aws:blank",
        source: "aws",
        profileName: "blank",
        displayName: "Blank endpoint import",
        endpoint: "   ",
        hasSecret: true,
        requiresHttpWarning: true,
      },
    ]);

    await openImportDialog(user);
    await user.click(
      await screen.findByRole("button", {
        name: "Import selected: Blank endpoint import from AWS CLI",
      }),
    );

    expect(
      await screen.findByText(/Blank endpoint import uses an unencrypted HTTP endpoint/u),
    ).toBeInTheDocument();
    expect(
      screen
        .getByText("Endpoint", { exact: true, selector: '[data-slot="item-title"]' })
        .closest('[data-slot="item"]'),
    ).toHaveTextContent("Endpoint unavailable");
    expect(screen.queryByText("undefined")).not.toBeInTheDocument();
    expect(api.importConnection).not.toHaveBeenCalled();
  });

  it("opens the dedicated import flow from the manual form", async () => {
    const onLoadImports = vi.fn<() => Promise<void>>(async () => undefined);
    const user = userEvent.setup();
    render(
      <ConnectionImportSection
        importAvailable={true}
        importUnavailableMessage=""
        onLoadImports={onLoadImports}
      />,
    );

    const importButton = screen.getByRole("button", { name: "Import connections" });
    expect(importButton).toBeEnabled();
    expect(importButton).toHaveAttribute("id", "connection-import-launcher");

    await user.click(importButton);

    expect(onLoadImports).toHaveBeenCalledOnce();
  });

  it("keeps unavailable capability guidance associated with the launcher", () => {
    render(
      <ConnectionImportSection
        importAvailable={false}
        importUnavailableMessage="AWS CLI and rclone files are unavailable."
        onLoadImports={vi.fn<() => Promise<void>>()}
      />,
    );

    expect(screen.getByRole("button", { name: "Import connections" })).toHaveTextContent(
      "Import unavailable",
    );
    expect(screen.getByRole("button", { name: "Import connections" })).toBeDisabled();
    expect(screen.getByRole("alert")).toHaveTextContent(
      "AWS CLI and rclone files are unavailable.",
    );
  });
});

async function openImportDialog(user: UserEvent): Promise<void> {
  await user.click(await screen.findByLabelText("New connection"));
  await user.click(await screen.findByLabelText("Import connections"));
}

async function withoutUnhandledRejections(run: () => Promise<void>): Promise<void> {
  const unhandled: unknown[] = [];
  const onUnhandled = (reason: unknown): void => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  try {
    await run();
    await nextTick();
    expect(unhandled).toEqual([]);
  } finally {
    process.off("unhandledRejection", onUnhandled);
  }
}
