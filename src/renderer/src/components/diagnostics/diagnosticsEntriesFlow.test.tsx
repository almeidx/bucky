/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { act, screen, waitFor, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import type { DiagnosticEntry, RendererSnapshot } from "../../../../shared/types.js";
import {
  connectionId,
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("diagnostics entries flow", () => {
  installAppTestHooks();

  it("shows redacted diagnostic transport details", async () => {
    const diagnostic: DiagnosticEntry = {
      id: "diag_1",
      at: "2026-06-06T00:00:00.000Z",
      connectionId,
      bucket: "example-backups",
      operation: "list-prefix",
      endpoint: "https://s3.amazonaws.com",
      region: "us-east-1",
      httpStatus: 403,
      providerRequestId: "REQ123",
      retryCount: 2,
      durationMs: 184,
      message: "The provider denied list prefix.",
      raw: '{"Authorization":"[REDACTED]","X-Amz-Signature":"[REDACTED]"}',
    };
    await renderWithMockApi({
      appState: makeState({}, { diagnosticsOpen: true }),
      diagnostics: [diagnostic],
    });

    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });
    const diagnostics = within(panel);
    const user = userEvent.setup();
    const entries = diagnostics.getByRole("list", { name: "Diagnostic entries" });
    expect(
      within(entries).getByRole("listitem", { name: /List prefix.+2026/u }),
    ).toBeInTheDocument();
    expect(diagnostics.getByText("List prefix")).toBeInTheDocument();
    expect(diagnostics.getByText(/2026/u).closest("time")).toHaveAttribute(
      "datetime",
      diagnostic.at,
    );
    expect(diagnostics.getByText("The provider denied list prefix.")).toBeInTheDocument();
    expect(diagnostics.queryByText("example-backups")).not.toBeInTheDocument();
    expect(diagnostics.queryByText("HTTP status")).not.toBeInTheDocument();
    expect(diagnostics.queryByText(/X-Amz-Signature/u)).not.toBeInTheDocument();

    const disclosure = diagnostics.getByRole("button", {
      name: /Toggle details for List prefix at/u,
    });
    disclosure.focus();
    await user.keyboard("{Enter}");

    expect(disclosure).toHaveAttribute("aria-expanded", "true");
    expect(diagnostics.getByText("example-backups")).toBeInTheDocument();
    expect(diagnostics.getByText("https://s3.amazonaws.com")).toBeInTheDocument();
    expect(diagnostics.getByText("us-east-1")).toBeInTheDocument();
    expect(diagnostics.getByText("HTTP status")).toBeInTheDocument();
    expect(diagnostics.getByText("403")).toBeInTheDocument();
    expect(diagnostics.getByText("REQ123")).toBeInTheDocument();
    expect(diagnostics.getByText("184 ms")).toBeInTheDocument();
    expect(diagnostics.getByText("2")).toBeInTheDocument();
    expect(diagnostics.getByText(/X-Amz-Signature/u)).toBeInTheDocument();
    expect(diagnostics.queryByText(/super-secret/u)).not.toBeInTheDocument();
  });

  it("updates open diagnostics when snapshot events arrive", async () => {
    let pushSnapshot: ((snapshot: RendererSnapshot) => void) | undefined;
    const initialState = makeState({}, { diagnosticsOpen: true });
    await renderWithMockApi({
      appState: initialState,
      api: {
        onSnapshotChanged: vi.fn((callback) => {
          pushSnapshot = callback;
          return () => undefined;
        }),
      },
    });
    await screen.findByRole("dialog", { name: "Diagnostics" });
    expect(screen.queryByText("Live provider failure.")).not.toBeInTheDocument();

    const nextSnapshot = makeSnapshot(initialState);
    nextSnapshot.diagnostics = [
      {
        id: "diag_live",
        at: "2026-06-06T00:00:01.000Z",
        connectionId,
        bucket: "example-backups",
        operation: "head-object",
        endpoint: "https://s3.amazonaws.com",
        region: "us-east-1",
        httpStatus: 404,
        providerRequestId: "REQ456",
        retryCount: 1,
        durationMs: 72,
        message: "Live provider failure.",
        raw: '{"secretAccessKey":"[REDACTED]"}',
      },
    ];

    await waitFor(() => expect(pushSnapshot).toBeDefined());
    act(() => {
      pushSnapshot?.(nextSnapshot);
    });

    const panel = await screen.findByRole("dialog", { name: "Diagnostics" });
    const diagnostics = within(panel);
    const entries = diagnostics.getByRole("list", { name: "Diagnostic entries" });
    expect(
      within(entries).getByRole("listitem", { name: /Head object.+2026/u }),
    ).toBeInTheDocument();
    expect(diagnostics.getByText("Head object")).toBeInTheDocument();
    expect(diagnostics.getByText("Live provider failure.")).toBeInTheDocument();
    await userEvent
      .setup()
      .click(diagnostics.getByRole("button", { name: /Toggle details for Head object at/u }));
    expect(diagnostics.getByText("404")).toBeInTheDocument();
    expect(diagnostics.getByText("REQ456")).toBeInTheDocument();
    expect(diagnostics.getByText("72 ms")).toBeInTheDocument();
    expect(diagnostics.queryByText(/RAW_SECRET/u)).not.toBeInTheDocument();
  });
});
