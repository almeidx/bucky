/* @vitest-environment jsdom */
/* oxlint-disable vitest/require-mock-type-parameters */
import "@testing-library/jest-dom/vitest";
import { screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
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
    await saveNewConnectionForm(user);
    expect(api.createConnection).not.toHaveBeenCalled();

    await user.click(screen.getByLabelText("Accept HTTP credential warning"));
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

  it("warns inline when skip TLS verification is enabled", async () => {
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

    await user.click(screen.getByLabelText("Skip TLS verification"));

    expect(
      await screen.findByText(
        "TLS certificate verification is disabled. Prefer a custom CA bundle whenever possible.",
      ),
    ).toBeInTheDocument();

    await user.click(screen.getByLabelText("Save connection"));

    await waitFor(() =>
      expect(api.createConnection).toHaveBeenCalledWith(
        expect.objectContaining({
          endpoint: "https://objects.internal.test",
          skipTlsVerify: true,
        }),
      ),
    );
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
    await user.type(screen.getByLabelText("Custom CA bundle path"), "/etc/ssl/minio-ca.pem");
    await user.type(screen.getByLabelText("Pinned buckets"), "backups\nmedia");

    expect(screen.getByLabelText("Skip TLS verification")).not.toBeChecked();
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
