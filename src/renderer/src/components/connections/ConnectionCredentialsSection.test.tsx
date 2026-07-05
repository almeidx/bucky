/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { useForm } from "@tanstack/react-form";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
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

    await user.type(screen.getByLabelText("Access key ID"), "AKIA_TEST");
    await user.type(screen.getByLabelText("Secret access key"), "secret");
    await user.type(screen.getByLabelText("Session token"), "session-token");
    await user.type(screen.getByLabelText("Session expires at"), "2026-06-30T12:00:00Z");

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
