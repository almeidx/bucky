/* @vitest-environment happy-dom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { PLAINTEXT_CONSENT_REQUIRED_ERROR } from "../../../../shared/constants.js";
import { installAppTestHooks, renderWithMockApi } from "../../test/appTestHarness.js";
import {
  fillNewConnectionForm,
  openNewConnectionForm,
  saveNewConnectionForm,
} from "./connectionFormCreateSaveFlowTestHelpers.js";

describe("connection form security flow", () => {
  installAppTestHooks();

  it("requires HTTP warning acceptance when creating credentialed HTTP connections", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Local MinIO",
      endpoint: "HTTP://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
    });

    expect(
      await screen.findByText("Credentials will be sent over unencrypted HTTP."),
    ).toBeInTheDocument();
    const acceptHttpWarning = screen.getByRole("checkbox", {
      name: "Accept HTTP credential warning",
    });
    expect(acceptHttpWarning).toHaveAttribute("data-slot", "checkbox");
    expect(acceptHttpWarning).toHaveAttribute("aria-required", "true");
    expect(
      screen.getByText("Accept HTTP credential warning", { selector: "label" }),
    ).toHaveAttribute("for", "connection-accept-http-warning");
    const acceptHttpWarningInput = document.querySelector("input#connection-accept-http-warning");
    expect(acceptHttpWarningInput).toBeInstanceOf(HTMLInputElement);
    expect(acceptHttpWarningInput).toHaveAttribute("name", "acceptedHttpWarning");
    expect(acceptHttpWarningInput).toBeRequired();
    await saveNewConnectionForm(user);
    expect(api.createConnection).not.toHaveBeenCalled();
    const acceptHttpWarningError = await screen.findByText(
      "Accept the HTTP credential warning to save this connection.",
    );
    expect(acceptHttpWarning).toHaveAttribute("aria-invalid", "true");
    expect(acceptHttpWarning).toHaveAttribute(
      "aria-describedby",
      "connection-accept-http-warning-error",
    );
    expect(acceptHttpWarningError).toHaveAttribute("id", "connection-accept-http-warning-error");
    expect(acceptHttpWarning.closest('[data-slot="field"]')).toHaveAttribute(
      "data-invalid",
      "true",
    );

    await user.click(acceptHttpWarning);
    await saveNewConnectionForm(user);

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "Local MinIO",
          endpoint: "HTTP://127.0.0.1:9000",
          region: "us-east-1",
          acceptedHttpWarning: true,
          secret: expect.objectContaining({
            accessKeyId: "minioadmin",
            secretAccessKey: "minioadmin",
          }),
        }),
      ),
    );
  });

  it("requires TLS warning acceptance when skip TLS verification is enabled", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "Internal endpoint");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.internal.test");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "us-east-1");
    await user.type(screen.getByLabelText("Access key ID"), "access-key");
    await user.type(screen.getByLabelText("Secret access key"), "secret-key");

    expect(
      screen.queryByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).not.toBeInTheDocument();

    const skipTlsVerify = screen.getByRole("checkbox", { name: "Skip TLS verification" });
    expect(skipTlsVerify).toHaveAttribute("data-slot", "checkbox");
    expect(screen.getByText("Skip TLS verification", { selector: "label" })).toHaveAttribute(
      "for",
      "connection-skip-tls-verify",
    );
    expect(document.querySelector("input#connection-skip-tls-verify")).toHaveAttribute(
      "name",
      "skipTlsVerify",
    );

    await user.click(skipTlsVerify);

    expect(
      await screen.findByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).toBeInTheDocument();

    const acceptTlsWarning = screen.getByRole("checkbox", {
      name: "Accept TLS verification warning",
    });
    expect(acceptTlsWarning).toHaveAttribute("aria-required", "true");
    expect(
      screen.getByText("Accept TLS verification warning", { selector: "label" }),
    ).toHaveAttribute("for", "connection-accept-tls-warning");
    const acceptTlsWarningInput = document.querySelector("input#connection-accept-tls-warning");
    expect(acceptTlsWarningInput).toBeInstanceOf(HTMLInputElement);
    expect(acceptTlsWarningInput).toHaveAttribute("name", "acceptedTlsWarning");
    expect(acceptTlsWarningInput).toBeRequired();

    await user.click(screen.getByLabelText("Save connection"));
    expect(api.createConnection).not.toHaveBeenCalled();
    const acceptTlsWarningError = await screen.findByText(
      "Accept the TLS verification warning to save this connection.",
    );
    expect(acceptTlsWarning).toHaveAttribute("aria-invalid", "true");
    expect(acceptTlsWarning).toHaveAttribute(
      "aria-describedby",
      "connection-accept-tls-warning-error",
    );
    expect(acceptTlsWarningError).toHaveAttribute("id", "connection-accept-tls-warning-error");

    await user.click(acceptTlsWarning);
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          acceptedTlsWarning: true,
          endpoint: "https://objects.internal.test",
          skipTlsVerify: true,
        }),
      ),
    );
  });

  it("requires plaintext storage consent when the keyring capability is unavailable", async () => {
    const { api } = await renderWithMockApi({ capabilities: { keyringAvailable: false } });
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Local MinIO",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "minioadmin",
      secretAccessKey: "minioadmin",
    });

    const acceptance = screen.getByRole("checkbox", {
      name: "Store credentials in the plaintext config file",
    });
    await saveNewConnectionForm(user);
    expect(api.createConnection).not.toHaveBeenCalled();
    expect(
      await screen.findByText("Accept plaintext credential storage to save this connection."),
    ).toBeInTheDocument();

    await user.click(acceptance);
    await saveNewConnectionForm(user);
    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({ acceptPlaintextStorage: true }),
      ),
    );
  });

  it("preserves entered credentials after a reactive plaintext-consent rejection", async () => {
    const { api } = await renderWithMockApi();
    vi.mocked(api.createConnection).mockRejectedValueOnce(
      new Error(`Error invoking remote method: ${PLAINTEXT_CONSENT_REQUIRED_ERROR}`),
    );
    const user = userEvent.setup();

    await openNewConnectionForm(user);
    await fillNewConnectionForm(user, {
      displayName: "Reactive consent",
      endpoint: "https://127.0.0.1:9000",
      region: "us-east-1",
      accessKeyId: "AKIA_REACTIVE",
      secretAccessKey: "reactive-secret",
    });
    await saveNewConnectionForm(user);

    const acceptance = await screen.findByRole("checkbox", {
      name: "Store credentials in the plaintext config file",
    });
    expect(screen.getByLabelText("Access key ID")).toHaveValue("AKIA_REACTIVE");
    expect(screen.getByLabelText("Secret access key")).toHaveValue("reactive-secret");
    expect(
      await screen.findByText("Accept plaintext credential storage to save this connection."),
    ).toBeInTheDocument();

    await user.click(acceptance);
    expect(
      screen.queryByText("Accept plaintext credential storage to save this connection."),
    ).not.toBeInTheDocument();
  });

  it("saves custom CA bundle paths while leaving skip TLS verification off", async () => {
    const { api } = await renderWithMockApi();
    const user = userEvent.setup();

    await user.click(await screen.findByRole("button", { name: "New connection" }));
    await user.selectOptions(screen.getByLabelText("Provider"), "minio");
    await user.clear(screen.getByLabelText("Display name"));
    await user.type(screen.getByLabelText("Display name"), "MinIO Lab");
    await user.clear(screen.getByLabelText("Endpoint URL"));
    await user.type(screen.getByLabelText("Endpoint URL"), "https://minio.internal.test");
    await user.type(screen.getByLabelText("Access key ID"), "MINIO_ACCESS");
    await user.type(screen.getByLabelText("Secret access key"), "MINIO_SECRET");
    const customCaBundlePath = screen.getByLabelText("Custom CA bundle path") as HTMLInputElement;
    expect(customCaBundlePath).toHaveAttribute("id", "connection-custom-ca-bundle-path");
    expect(customCaBundlePath.labels?.[0]).toHaveTextContent("Custom CA bundle path");
    await user.type(customCaBundlePath, "/etc/ssl/minio-ca.pem");
    await user.type(screen.getByLabelText("Pinned buckets"), "backups\nmedia");

    expect(screen.getByRole("checkbox", { name: "Skip TLS verification" })).not.toBeChecked();
    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          displayName: "MinIO Lab",
          provider: "minio",
          endpoint: "https://minio.internal.test",
          region: "us-east-1",
          addressing: "path",
          customCaBundlePath: "/etc/ssl/minio-ca.pem",
          skipTlsVerify: false,
          pinnedBuckets: ["backups", "media"],
          secret: expect.objectContaining({
            accessKeyId: "MINIO_ACCESS",
            secretAccessKey: "MINIO_SECRET",
          }),
        }),
      ),
    );
  });
});
