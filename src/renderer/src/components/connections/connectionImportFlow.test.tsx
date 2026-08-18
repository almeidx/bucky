/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { ConnectionId } from "../../../../shared/types.js";
import {
  installAppTestHooks,
  makeActiveTabSwitchSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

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

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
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
    expect(await screen.findByText("Only warnings are written.")).toBeInTheDocument();

    await user.click(screen.getByLabelText("Verbose logging"));

    expect(api.setVerboseLogging).toHaveBeenCalledWith(true);
    expect(await screen.findByText("Debug log lines are enabled.")).toBeInTheDocument();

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

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));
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

    await user.click(await screen.findByLabelText("New connection"));
    await user.click(await screen.findByLabelText("Import connections"));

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
});
