/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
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

  it("reveals formatted validation alerts without stealing focus", () => {
    const connection = connectionMetadata();
    const scrollIntoView = vi.fn<(arg?: boolean | ScrollIntoViewOptions) => void>();
    const originalScrollIntoView = Element.prototype.scrollIntoView;
    Object.defineProperty(Element.prototype, "scrollIntoView", {
      configurable: true,
      value: scrollIntoView,
    });
    const focusTarget = document.createElement("button");
    document.body.append(focusTarget);
    focusTarget.focus();
    const { rerender } = render(<ConnectionValidationResult connection={connection} />);

    expect(scrollIntoView).not.toHaveBeenCalled();

    try {
      rerender(
        <ConnectionValidationResult
          connection={connection}
          validation={{
            checkedAt: "2026-07-22T12:00:00.000Z",
            message: "Connection succeeded.",
            ok: true,
          }}
        />,
      );

      const success = screen.getByRole("status");
      expect(success).toHaveAttribute("data-slot", "alert");
      expect(success).toHaveTextContent("Connection succeeded. · Checked 2026-07-22 12:00:00");
      expect(success).not.toHaveTextContent("2026-07-22T12:00:00.000Z");
      expect(screen.getByText("Verified")).toHaveAttribute("data-slot", "alert-title");
      expect(scrollIntoView).toHaveBeenLastCalledWith({ block: "nearest" });
      expect(focusTarget).toHaveFocus();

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
      expect(screen.getByRole("alert")).toHaveTextContent(
        "Connection failed. · Checked 2026-07-22 12:01:00",
      );
      expect(screen.getByText("Error")).toHaveAttribute("data-slot", "alert-title");
      expect(scrollIntoView).toHaveBeenCalledTimes(2);
      expect(focusTarget).toHaveFocus();
    } finally {
      if (originalScrollIntoView) {
        Object.defineProperty(Element.prototype, "scrollIntoView", {
          configurable: true,
          value: originalScrollIntoView,
        });
      } else {
        Reflect.deleteProperty(Element.prototype, "scrollIntoView");
      }
    }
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
          isSubmitting={false}
          testing
          onRemove={() => {}}
          onTest={async () => {}}
        />
      </Dialog>,
    );

    expect(screen.getByRole("button", { name: "Testing connection" })).toBeDisabled();
    expect(screen.getByRole("status", { name: "Loading" })).toHaveAttribute("data-slot", "spinner");
  });

  it("exposes connection-save progress and blocks competing actions", () => {
    render(
      <Dialog defaultOpen>
        <ConnectionFormActions
          canSubmit
          connection={connectionMetadata()}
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
