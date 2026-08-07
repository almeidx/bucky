/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { useForm } from "@tanstack/react-form";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { connectionFormDefaultValues } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

describe("ConnectionCredentialsSection", () => {
  afterEach(cleanup);

  it("updates credential pair and session fields through TanStack Form", async () => {
    const user = userEvent.setup();

    render(
      <CredentialsFieldHarness>
        {(form) => (
          <ConnectionCredentialsSection
            form={form}
            missingCredentialPair={false}
            requiresCredentialPair
          />
        )}
      </CredentialsFieldHarness>,
    );

    const accessKeyId = screen.getByLabelText("Access key ID") as HTMLInputElement;
    const secretAccessKey = screen.getByLabelText("Secret access key") as HTMLInputElement;
    const sessionToken = screen.getByLabelText("Session token") as HTMLInputElement;
    const sessionExpiresAt = screen.getByLabelText("Session expires at") as HTMLInputElement;

    expect(accessKeyId).toHaveAttribute("id", "connection-access-key-id");
    expect(accessKeyId.labels?.[0]).toHaveTextContent("Access key ID");
    expect(secretAccessKey).toHaveAttribute("id", "connection-secret-access-key");
    expect(secretAccessKey.labels?.[0]).toHaveTextContent("Secret access key");
    expect(secretAccessKey).toHaveAttribute("type", "password");
    expect(sessionToken.labels?.[0]).toHaveTextContent("Session token");
    expect(sessionToken).toHaveAttribute("type", "password");
    expect(sessionExpiresAt.labels?.[0]).toHaveTextContent("Session expires at");

    await user.type(accessKeyId, "AKIA_TEST");
    await user.type(secretAccessKey, "secret");
    await user.type(sessionToken, "session-token");
    await user.type(sessionExpiresAt, "2026-06-30T12:00:00Z");

    await waitFor(() =>
      expect(readConnectionValues()).toMatchObject({
        accessKeyId: "AKIA_TEST",
        secretAccessKey: "secret",
        sessionExpiresAt: "2026-06-30T12:00:00Z",
        sessionToken: "session-token",
      }),
    );
    expect(screen.getByLabelText("Access key ID")).toBeRequired();
    expect(screen.getByLabelText("Secret access key")).toBeRequired();
  });

  it("links credential validation errors to their shadcn fields", async () => {
    let formApi: ConnectionFormApi | undefined;

    render(
      <CredentialsFieldHarness>
        {(form) => {
          formApi = form;
          return (
            <ConnectionCredentialsSection
              form={form}
              missingCredentialPair={false}
              requiresCredentialPair
            />
          );
        }}
      </CredentialsFieldHarness>,
    );

    act(() => {
      formApi?.setFieldMeta("accessKeyId", (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: "Access key ID is required." },
        errorSourceMap: { ...meta.errorSourceMap, onSubmit: "form" },
      }));
      formApi?.setFieldMeta("secretAccessKey", (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: "Secret access key is required." },
        errorSourceMap: { ...meta.errorSourceMap, onSubmit: "form" },
      }));
    });

    const accessKeyId = screen.getByLabelText("Access key ID");
    const secretAccessKey = screen.getByLabelText("Secret access key");
    const accessKeyError = await screen.findByText("Access key ID is required.");
    const secretAccessKeyError = screen.getByText("Secret access key is required.");

    expect(accessKeyId).toHaveAttribute("aria-invalid", "true");
    expect(accessKeyId).toHaveAttribute("aria-describedby", "connection-access-key-id-error");
    expect(accessKeyError).toHaveAttribute("id", "connection-access-key-id-error");
    expect(accessKeyId.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
    expect(secretAccessKey).toHaveAttribute("aria-invalid", "true");
    expect(secretAccessKey).toHaveAttribute(
      "aria-describedby",
      "connection-secret-access-key-error",
    );
    expect(secretAccessKeyError).toHaveAttribute("id", "connection-secret-access-key-error");
  });

  it("shows the replacement warning without requiring optional session fields", () => {
    render(
      <CredentialsFieldHarness>
        {(form) => (
          <ConnectionCredentialsSection form={form} missingCredentialPair requiresCredentialPair />
        )}
      </CredentialsFieldHarness>,
    );

    expect(
      screen.getByText(
        "Enter both access key ID and secret access key to replace stored credentials.",
      ),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("Access key ID")).toBeRequired();
    expect(screen.getByLabelText("Secret access key")).toBeRequired();
    expect(screen.getByLabelText("Session token")).not.toBeRequired();
    expect(screen.getByLabelText("Session expires at")).not.toBeRequired();
  });
});

function CredentialsFieldHarness({
  children,
}: {
  children(form: ConnectionFormApi): ReactElement;
}): ReactElement {
  const form = useForm({
    defaultValues: connectionFormDefaultValues(),
    onSubmit: async () => {},
  });

  return (
    <form>
      {children(form)}
      <form.Subscribe selector={(state) => state.values}>
        {(values) => <output aria-label="Connection values">{JSON.stringify(values)}</output>}
      </form.Subscribe>
    </form>
  );
}

function readConnectionValues(): ConnectionFormValues {
  return JSON.parse(screen.getByLabelText("Connection values").textContent ?? "{}");
}
