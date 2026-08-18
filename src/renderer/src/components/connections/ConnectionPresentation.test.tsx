/* @vitest-environment happy-dom */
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

  it("distinguishes saved settings from unsaved edits without duplicating validation status", () => {
    render(
      <Dialog defaultOpen>
        <DialogContent>
          <ConnectionFormHeader
            connection={connectionMetadata({ status: "verified" })}
            hasUnsavedChanges={false}
            provider="aws-s3"
          />
        </DialogContent>
      </Dialog>,
    );

    expect(screen.getByRole("heading", { name: "Edit Connection" })).toBeInTheDocument();
    expect(screen.getByRole("dialog")).toHaveAccessibleDescription(
      "Editing saved AWS S3 settings. Blank credential fields keep the stored secret.",
    );
    expect(screen.getByText(/Editing saved AWS S3 settings/u)).toHaveClass("sr-only");
    expect(screen.getByText("Saved settings")).toHaveAttribute("data-slot", "badge");
    expect(screen.queryByText("Verified")).not.toBeInTheDocument();
  });

  it.each([
    ["verified", "Verified"],
    ["error", "Error"],
    ["unverified", "Not tested"],
  ] as const)(
    "shows the saved %s state when no recent validation result exists",
    (status, label) => {
      render(
        <ConnectionValidationResult connection={connectionMetadata({ status })} testing={false} />,
      );

      const idle = screen.getByRole("note");
      expect(idle).toHaveTextContent(label);
      expect(idle).toHaveTextContent("Tests saved settings; unsaved edits are excluded.");
    },
  );

  it("presents historical, pending, and completed validation without stealing focus", () => {
    const connection = connectionMetadata();
    const focusTarget = document.createElement("button");
    document.body.append(focusTarget);
    focusTarget.focus();
    const validation = {
      checkedAt: "2026-07-22T12:00:00.000Z",
      message: "Connection succeeded.",
      ok: true,
    };
    const { rerender } = render(
      <ConnectionValidationResult
        connection={connection}
        testing={false}
        validation={validation}
      />,
    );

    const historical = screen.getByRole("group", { name: "Last connection test result" });
    expect(historical).toHaveTextContent("Connection verified");
    expect(historical).toHaveTextContent("Connection succeeded.");
    expect(historical).toHaveTextContent("Saved settings checked 2026-07-22 12:00:00 UTC");
    expect(screen.getByText(/Saved settings checked/u).closest("time")).toHaveAttribute(
      "datetime",
      validation.checkedAt,
    );
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(focusTarget).toHaveFocus();

    rerender(
      <ConnectionValidationResult connection={connection} testing validation={validation} />,
    );

    const pending = screen.getByRole("status");
    expect(pending).toHaveTextContent("Testing saved connection");
    expect(
      screen.getByText(/Previous result: Verified/u).closest('[data-slot="alert-description"]'),
    ).toHaveClass("sr-only");
    expect(pending.querySelector('[data-slot="spinner"]')).toHaveAttribute("aria-hidden", "true");
    expect(focusTarget).toHaveFocus();

    rerender(
      <ConnectionValidationResult
        announceValidation
        connection={connection}
        testing={false}
        validation={validation}
      />,
    );

    expect(screen.getByRole("status")).toHaveTextContent("Connection verified");
    expect(focusTarget).toHaveFocus();
    focusTarget.remove();
  });

  it("shows normalized failure guidance and snapshot refresh errors", () => {
    render(
      <ConnectionValidationResult
        announceValidation
        connection={connectionMetadata()}
        testing={false}
        validation={{
          checkedAt: "2026-07-22T12:01:00.000Z",
          message: "Certificate rejected.",
          ok: false,
          error: {
            category: "tls",
            hint: "Check the custom CA bundle path.",
            message: "Certificate rejected.",
            title: "TLS validation failed",
          },
        }}
        validationRefreshError="Connection snapshot refresh failed: Snapshot unavailable."
      />,
    );

    const alerts = screen.getAllByRole("alert");
    expect(alerts).toHaveLength(2);
    expect(alerts[0]).toHaveTextContent("TLS validation failed");
    expect(alerts[0]).toHaveTextContent("Check the custom CA bundle path.");
    expect(alerts[1]).toHaveTextContent("Workspace refresh failed");
    expect(alerts[1]).toHaveTextContent("Connection snapshot refresh failed");
  });

  it("renders security and import warnings through shared alerts", () => {
    const { rerender } = render(
      <ConnectionSecurityWarnings
        acceptedHttpWarning={false}
        acceptedTlsWarning={false}
        requiresHttpWarning
        requiresTlsWarning
        skipTlsVerify
      />,
    );

    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByRole("alert", { name: "TLS verification disabled" })).toHaveTextContent(
      "Server certificates will not be verified",
    );
    expect(
      screen.getByRole("alert", { name: "Unencrypted credential transport" }),
    ).toHaveTextContent(
      "This HTTP endpoint sends credentials and data without transport encryption",
    );

    rerender(
      <ConnectionSecurityWarnings
        acceptedHttpWarning
        acceptedTlsWarning
        requiresHttpWarning
        requiresTlsWarning
        skipTlsVerify
      />,
    );
    expect(screen.getAllByRole("alert")).toHaveLength(2);
    expect(screen.getByRole("alert", { name: "TLS verification risk accepted" })).toHaveTextContent(
      "TLS verification risk accepted",
    );
    expect(
      screen.getByRole("alert", { name: "Unencrypted credential transport accepted" }),
    ).toHaveTextContent("HTTP credential risk accepted");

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
      <Dialog defaultOpen>
        <ConnectionFormActions
          canSubmit
          connection={connectionMetadata()}
          hasUnsavedChanges
          isSubmitting={false}
          testing
          onRemove={() => {}}
          onTest={async () => {}}
        />
      </Dialog>,
    );

    expect(screen.getByRole("button", { name: "Testing connection" })).toBeDisabled();
    expect(document.querySelector('[data-slot="spinner"]')).toHaveAttribute("aria-hidden", "true");
  });

  it("exposes connection-save progress and blocks competing actions", () => {
    render(
      <Dialog defaultOpen>
        <ConnectionFormActions
          canSubmit
          connection={connectionMetadata()}
          hasUnsavedChanges
          isSubmitting
          testing={false}
          onRemove={() => {}}
          onTest={async () => {}}
        />
      </Dialog>,
    );

    const save = screen.getByRole("button", { name: "Saving connection" });
    expect(save).toBeDisabled();
    expect(save).toHaveTextContent("Saving");
    expect(document.querySelector('[data-slot="spinner"]')).toHaveAttribute("aria-hidden", "true");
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
