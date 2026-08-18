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
    expect(accessKeyId.labels?.[0]).toHaveClass("after:content-['*']");
    expect(accessKeyId).not.toHaveAttribute("aria-describedby");
    expect(secretAccessKey).toHaveAttribute("id", "connection-secret-access-key");
    expect(secretAccessKey.labels?.[0]).toHaveTextContent("Secret access key");
    expect(secretAccessKey.labels?.[0]).toHaveClass("after:content-['*']");
    expect(secretAccessKey).not.toHaveAttribute("aria-describedby");
    expect(secretAccessKey).toHaveAttribute("type", "password");
    expect(sessionToken.labels?.[0]).toHaveTextContent("Session token");
    expect(sessionToken).toHaveAttribute("type", "password");
    expect(sessionToken).toHaveAccessibleDescription("Required when an expiration is entered.");
    expect(sessionExpiresAt.labels?.[0]).toHaveTextContent("Session expires at");
    expect(sessionExpiresAt).toHaveAttribute(
      "aria-describedby",
      "connection-session-expires-at-description",
    );
    expect(sessionExpiresAt).toHaveAccessibleDescription(
      "ISO 8601; caps presigned URL expiry at the session lifetime.",
    );
    expect(
      screen.getByText("ISO 8601; caps presigned URL expiry at the session lifetime."),
    ).not.toHaveClass("sr-only");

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

  it("reveals each secret independently without changing its value", async () => {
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

    const secretAccessKey = screen.getByLabelText("Secret access key");
    const sessionToken = screen.getByLabelText("Session token");
    await user.type(secretAccessKey, "fake-secret");
    await user.type(sessionToken, "fake-session-token");

    const showSecret = screen.getByRole("button", { name: "Show secret access key" });
    const showSession = screen.getByRole("button", { name: "Show session token" });
    await user.click(showSecret);

    expect(secretAccessKey).toHaveAttribute("type", "text");
    expect(secretAccessKey).toHaveValue("fake-secret");
    expect(sessionToken).toHaveAttribute("type", "password");
    expect(showSecret).toHaveFocus();
    expect(showSecret).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "Hide secret access key" })).toBe(showSecret);

    await user.click(showSession);

    expect(sessionToken).toHaveAttribute("type", "text");
    expect(sessionToken).toHaveValue("fake-session-token");
    expect(showSession).toHaveAttribute("aria-pressed", "true");
    expect(secretAccessKey).toHaveAttribute("type", "text");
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
          <ConnectionCredentialsSection
            editingConnection
            form={form}
            missingCredentialPair
            replacingCredentials
            requiresCredentialPair
          />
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
    expect(screen.getByRole("group", { name: "Credentials" })).toHaveAccessibleDescription(
      "Saving replaces the stored key pair; blank session fields clear stored session values.",
    );
  });

  it("explains how editing preserves stored credentials", () => {
    render(
      <CredentialsFieldHarness>
        {(form) => (
          <ConnectionCredentialsSection
            editingConnection
            form={form}
            missingCredentialPair={false}
            requiresCredentialPair={false}
          />
        )}
      </CredentialsFieldHarness>,
    );

    expect(screen.getByRole("group", { name: "Credentials" })).toHaveAccessibleDescription(
      "Leave all credential fields blank to keep the stored set; enter both keys to replace it.",
    );
    expect(screen.getByLabelText("Access key ID")).not.toBeRequired();
    expect(screen.getByLabelText("Secret access key")).not.toBeRequired();
    expect(screen.getByText("Access key ID", { selector: "label" })).not.toHaveClass(
      "after:content-['*']",
    );
    expect(screen.getByText("Secret access key", { selector: "label" })).not.toHaveClass(
      "after:content-['*']",
    );
    expect(screen.getByLabelText("Access key ID")).not.toHaveAttribute("aria-describedby");
    expect(screen.getByLabelText("Secret access key")).not.toHaveAttribute("aria-describedby");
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
