/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, within } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import {
  installAppTestHooks,
  makeSnapshot,
  makeState,
  renderWithMockApi,
} from "../../test/appTestHarness.js";

describe("connection shell status flow", () => {
  installAppTestHooks();

  it("renders only active-risk warnings on the shell", async () => {
    const connection = makeSnapshot(makeState()).config.connections[0]!;
    const user = userEvent.setup();

    await renderWithMockApi({
      capabilities: {
        warnings: [
          "Desktop integration fallback active.",
          "Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
          "AWS CLI import files are unreadable or absent.",
          "rclone import file is unreadable or absent.",
        ],
      },
      config: {
        connections: [
          {
            ...connection,
            endpoint: "http://127.0.0.1:9000",
            acceptedHttpWarning: false,
            skipTlsVerify: true,
            secretStorage: "plaintext",
          },
        ],
      },
    });

    expect(await screen.findByText("Desktop integration fallback active.")).toBeInTheDocument();
    expect(
      screen.queryByText(
        "Secure credential storage is unavailable; explicit consent is required before plaintext credential storage.",
      ),
    ).toBeNull();
    expect(screen.queryByText("AWS CLI import files are unreadable or absent.")).toBeNull();
    expect(screen.queryByText("rclone import file is unreadable or absent.")).toBeNull();
    expect(
      screen.getByText("TLS verification is disabled for this connection."),
    ).toBeInTheDocument();
    expect(
      screen.getByText("This endpoint sends credentials over unencrypted HTTP."),
    ).toBeInTheDocument();
    expect(
      screen.queryByText("This connection stores its secret unencrypted in the local config file."),
    ).toBeNull();

    await user.click(
      screen.getByRole("button", {
        name: "Dismiss warning: TLS verification is disabled for this connection.",
      }),
    );

    expect(
      screen.queryByText("TLS verification is disabled for this connection."),
    ).not.toBeInTheDocument();
  });

  it("labels runtime capability status with user-facing names", async () => {
    await renderWithMockApi({
      capabilities: {
        desktopIntegration: "portal",
        keyringAvailable: false,
      },
    });

    await screen.findByText("Desktop portal");
    const sidebar = document.querySelector('[data-slot="sidebar"]');
    expect(sidebar).toBeInstanceOf(HTMLElement);
    const capabilities = within(sidebar as HTMLElement).getByRole("region", {
      name: "Runtime status",
    });
    expect(
      within(capabilities).getByRole("listitem", {
        name: "Desktop integration: Desktop portal, preferred",
      }),
    ).toHaveTextContent("Preferred");
    const storage = within(capabilities).getByRole("listitem", {
      name: "Credential storage: safeStorage unavailable, plaintext consent required",
    });
    expect(storage).toHaveTextContent("Credentials");
    expect(storage).toHaveTextContent("Consent required");
    expect(storage).toHaveTextContent("safeStorage unavailable; plaintext requires consent");
  });
});
