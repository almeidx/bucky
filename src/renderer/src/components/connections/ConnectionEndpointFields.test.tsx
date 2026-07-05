/* @vitest-environment jsdom */
import "@testing-library/jest-dom/vitest";
import { useForm } from "@tanstack/react-form";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionEndpointAddressFields } from "./ConnectionEndpointAddressFields.js";
import { ConnectionEndpointIdentityFields } from "./ConnectionEndpointIdentityFields.js";
import { connectionFormDefaultValues } from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

describe("Connection endpoint fields", () => {
  afterEach(() => cleanup());

  it("updates identity fields and applies provider templates", async () => {
    const user = userEvent.setup();
    const applyProviderTemplate = vi.fn<(provider: ConnectionFormValues["provider"]) => void>();

    render(
      <EndpointFieldHarness>
        {(form) => (
          <ConnectionEndpointIdentityFields
            form={form}
            applyProviderTemplate={applyProviderTemplate}
          />
        )}
      </EndpointFieldHarness>,
    );

    await user.type(screen.getByLabelText("Display name"), "Production");
    await user.selectOptions(screen.getByLabelText("Provider"), "cloudflare-r2");

    await waitFor(() =>
      expect(readConnectionValues()).toMatchObject({
        displayName: "Production",
        provider: "cloudflare-r2",
      }),
    );
    expect(applyProviderTemplate).toHaveBeenCalledWith("cloudflare-r2");
  });

  it("updates endpoint fields and marks edited template-managed values", async () => {
    const user = userEvent.setup();
    const markAddressingEdited = vi.fn<() => void>();
    const markEndpointEdited = vi.fn<() => void>();
    const markRegionEdited = vi.fn<() => void>();

    render(
      <EndpointFieldHarness>
        {(form) => (
          <ConnectionEndpointAddressFields
            form={form}
            markAddressingEdited={markAddressingEdited}
            markEndpointEdited={markEndpointEdited}
            markRegionEdited={markRegionEdited}
          />
        )}
      </EndpointFieldHarness>,
    );

    await user.type(screen.getByLabelText("Endpoint URL"), "https://objects.example.test");
    await user.clear(screen.getByLabelText("Region"));
    await user.type(screen.getByLabelText("Region"), "eu-custom-1");
    await user.selectOptions(screen.getByLabelText("Addressing style"), "virtual");

    await waitFor(() =>
      expect(readConnectionValues()).toMatchObject({
        addressing: "virtual",
        endpoint: "https://objects.example.test",
        region: "eu-custom-1",
      }),
    );
    expect(markEndpointEdited).toHaveBeenCalled();
    expect(markRegionEdited).toHaveBeenCalled();
    expect(markAddressingEdited).toHaveBeenCalled();
  });
});

function EndpointFieldHarness({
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
