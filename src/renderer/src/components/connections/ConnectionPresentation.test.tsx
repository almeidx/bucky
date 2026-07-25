/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it } from "vitest";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { Dialog, DialogContent } from "#components/ui/dialog";
import { makeSnapshot, makeState } from "../../test/appTestFixtures.js";
import { ConnectionFieldError } from "./ConnectionFieldError.js";
import { ConnectionFormActions } from "./ConnectionFormActions.js";
import { ConnectionFormHeader } from "./ConnectionFormHeader.js";
import { ConnectionImportWarningMessage } from "./ConnectionImportWarningMessage.js";
import { ConnectionSecurityWarnings } from "./ConnectionSecurityWarnings.js";
import { ConnectionValidationResult } from "./ConnectionValidationResult.js";

describe("connection presentation", () => {
  afterEach(() => {
    cleanup();
  });

  it("renders connection state through the shared badge", () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <ConnectionFormHeader
            connection={connectionMetadata({ status: "verified" })}
            provider="aws-s3"
          />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByText("verified").closest('[data-slot="badge"]')).toBeInTheDocument();
  });

  it("uses shared alerts with the right live-region semantics for validation", () => {
    const connection = connectionMetadata();
    const { rerender } = render(
      <ConnectionValidationResult
        connection={connection}
        validation={{
          checkedAt: "2026-07-22T12:00:00.000Z",
          message: "Connection succeeded.",
          ok: true,
        }}
      />,
    );

    expect(screen.getByRole("status")).toHaveAttribute("data-slot", "alert");
    expect(screen.getByText("Verified")).toHaveAttribute("data-slot", "alert-title");

    rerender(
      <ConnectionValidationResult
        connection={connection}
        validation={{
          checkedAt: "2026-07-22T12:01:00.000Z",
          message: "Connection failed.",
          ok: false,
        }}
      />,
    );

    expect(screen.getByRole("alert")).toHaveAttribute("data-slot", "alert");
    expect(screen.getByText("Error")).toHaveAttribute("data-slot", "alert-title");
  });

  it("renders security and import warnings through shared alerts", () => {
    const { rerender } = render(
      <ConnectionSecurityWarnings acceptedHttpWarning={false} requiresHttpWarning skipTlsVerify />,
    );

    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByText("Credentials will be sent over unencrypted HTTP.")).toHaveAttribute(
      "data-slot",
      "alert-description",
    );

    rerender(<ConnectionImportWarningMessage>Import unavailable.</ConnectionImportWarningMessage>);

    expect(screen.getByRole("alert")).toHaveAttribute("data-slot", "alert");
    expect(screen.getByText("Import unavailable.")).toHaveAttribute(
      "data-slot",
      "alert-description",
    );
  });

  it("renders field validation through the shared field error", () => {
    render(<ConnectionFieldError errors={["Endpoint is required."]} id="endpoint-error" />);

    expect(screen.getByRole("alert")).toHaveAttribute("data-slot", "field-error");
    expect(screen.getByRole("alert")).toHaveAttribute("id", "endpoint-error");
  });

  it("exposes connection-test progress while replacing the action icon with a spinner", () => {
    render(
      <ConnectionFormActions
        canSubmit
        connection={connectionMetadata()}
        isSubmitting={false}
        testing
        onRemove={() => {}}
        onTest={async () => {}}
      />,
    );

    expect(screen.getByRole("button", { name: "Testing connection" })).toBeDisabled();
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
  });

  it("exposes connection-save progress and blocks competing actions", () => {
    render(
      <ConnectionFormActions
        canSubmit
        connection={connectionMetadata()}
        isSubmitting
        testing={false}
        onRemove={() => {}}
        onTest={async () => {}}
      />,
    );

    const save = screen.getByRole("button", { name: "Saving connection" });
    expect(save).toBeDisabled();
    expect(save).toHaveTextContent("Saving");
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
    expect(screen.getByRole("button", { name: "Test connection" })).toBeDisabled();
    expect(screen.getByRole("button", { name: "Remove connection" })).toBeDisabled();
  });
});

function connectionMetadata(overrides: Partial<ConnectionMetadata> = {}): ConnectionMetadata {
  return {
    ...makeSnapshot(makeState()).config.connections[0]!,
    ...overrides,
  };
}
