/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { useForm } from "@tanstack/react-form";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionEndpointAddressFields } from "./ConnectionEndpointAddressFields.js";
import { ConnectionEndpointIdentityFields } from "./ConnectionEndpointIdentityFields.js";
import {
  connectionFormDefaultValues,
  type ProviderTemplateFieldUpdates,
} from "./connectionFormInitialState.js";
import type { ConnectionFormValues } from "./connectionFormTypes.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

describe("Connection endpoint fields", () => {
  afterEach(() => cleanup());

  it("updates identity fields and applies provider templates", async () => {
    const user = userEvent.setup();
    const applyProviderTemplate = vi.fn<
      (_provider: ConnectionFormValues["provider"]) => ProviderTemplateFieldUpdates
    >(() => ({}));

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

    const displayName = screen.getByLabelText("Display name");
    const provider = screen.getByLabelText("Provider");
    const displayNameLabel = screen.getByText("Display name", { selector: "label" });

    expect(displayName).toBeRequired();
    expect(displayName).not.toHaveAttribute("aria-describedby");
    expect(displayName.closest('[data-slot="field"]')).toHaveAttribute("role", "group");
    expect(displayNameLabel).toHaveAttribute("for", "connection-display-name");
    expect(displayNameLabel).toHaveClass("after:content-['*']");
    expect(provider).toBeInstanceOf(HTMLSelectElement);
    expect(provider.closest('[data-slot="native-select-wrapper"]')).toHaveClass("w-full");
    expect(screen.getByText("Provider", { selector: "label" })).toHaveAttribute(
      "for",
      "connection-provider",
    );

    await user.type(displayName, "Production");
    await user.selectOptions(provider, "cloudflare-r2");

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

    const endpoint = screen.getByLabelText("Endpoint URL");
    const region = screen.getByLabelText("Region");
    const addressing = screen.getByLabelText("Addressing style");
    const endpointLabel = screen.getByText("Endpoint URL", { selector: "label" });
    const regionLabel = screen.getByText("Region", { selector: "label" });

    expect(endpoint).toBeRequired();
    expect(endpoint.closest('[data-slot="field"]')).toHaveClass("@xl/field-group:col-span-2");
    expect(endpoint).toHaveAccessibleDescription("Include http:// or https://.");
    expect(region).toBeRequired();
    expect(region).toHaveAccessibleDescription("Used to sign requests.");
    expect(endpointLabel).toHaveAttribute("for", "connection-endpoint-url");
    expect(endpointLabel).toHaveClass("after:content-['*']");
    expect(regionLabel).toHaveClass("after:content-['*']");
    expect(addressing).toBeInstanceOf(HTMLSelectElement);
    expect(addressing.closest('[data-slot="native-select-wrapper"]')).toHaveClass("w-full");
    expect(addressing).toHaveAccessibleDescription(
      "Use path-style if virtual-hosted buckets are unsupported.",
    );
    expect(screen.getByText("Addressing style", { selector: "label" })).toHaveAttribute(
      "for",
      "connection-addressing-style",
    );

    await user.type(endpoint, "https://objects.example.test");
    await user.clear(region);
    await user.type(region, "eu-custom-1");
    await user.selectOptions(addressing, "virtual");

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

  it("links endpoint validation errors to the invalid shadcn field", async () => {
    let formApi: ConnectionFormApi | undefined;

    render(
      <EndpointFieldHarness>
        {(form) => {
          formApi = form;
          return (
            <ConnectionEndpointAddressFields
              form={form}
              markAddressingEdited={() => {}}
              markEndpointEdited={() => {}}
              markRegionEdited={() => {}}
            />
          );
        }}
      </EndpointFieldHarness>,
    );

    act(() => {
      formApi?.setFieldMeta("endpoint", (meta) => ({
        ...meta,
        errorMap: { ...meta.errorMap, onSubmit: "Endpoint URL is required." },
        errorSourceMap: { ...meta.errorSourceMap, onSubmit: "form" },
      }));
    });

    const endpoint = screen.getByLabelText("Endpoint URL");
    const error = await screen.findByText("Endpoint URL is required.");

    expect(endpoint).toHaveAttribute("aria-invalid", "true");
    expect(endpoint).toHaveAttribute(
      "aria-describedby",
      "connection-endpoint-url-description connection-endpoint-url-error",
    );
    expect(endpoint).toHaveAccessibleDescription(
      "Include http:// or https://. Endpoint URL is required.",
    );
    expect(endpoint.closest('[data-slot="field"]')).toHaveAttribute("data-invalid", "true");
    expect(error).toHaveAttribute("data-slot", "field-error");
    expect(error).toHaveAttribute("id", "connection-endpoint-url-error");
  });

  it("associates the pinned buckets field while preserving its form wiring", async () => {
    const user = userEvent.setup();

    render(
      <EndpointFieldHarness>
        {(form) => <ConnectionBucketsSection form={form} />}
      </EndpointFieldHarness>,
    );

    const pinnedBuckets = screen.getByLabelText("Pinned buckets");
    expect(screen.getByText("Pinned buckets", { selector: "label" })).toHaveAttribute(
      "for",
      "connection-pinned-buckets",
    );
    expect(pinnedBuckets.closest('[data-slot="field-group"]')).toHaveAttribute(
      "data-slot",
      "field-group",
    );
    expect(pinnedBuckets).toHaveAccessibleDescription(
      "One name per line for buckets that discovery cannot list.",
    );

    await user.type(pinnedBuckets, "logs\nreports");

    await waitFor(() =>
      expect(readConnectionValues()).toMatchObject({ pinnedBuckets: "logs\nreports" }),
    );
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
