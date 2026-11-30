/* @vitest-environment happy-dom */
import "@testing-library/jest-dom/vitest";
import { useForm } from "@tanstack/react-form";
import { act, cleanup, render, screen, waitFor } from "@testing-library/react";
import { userEvent } from "@testing-library/user-event";
import type { ReactElement } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { ConnectionEndpointSection } from "./ConnectionEndpointSection.js";
import {
	connectionFormDefaultValues,
	type ConnectionFormValues,
	type ProviderTemplateFieldUpdates,
} from "./connectionFormState.js";
import type { ConnectionFormApi, ConnectionFormEditor } from "./useConnectionForm.js";

describe("ConnectionCredentialsSection", () => {
	afterEach(cleanup);

	it("updates credential pair and session fields through TanStack Form", async () => {
		const user = userEvent.setup();

		renderCredentialsSection();

		const accessKeyId = screen.getByLabelText("Access key ID");
		const secretAccessKey = screen.getByLabelText("Secret access key");
		const sessionToken = screen.getByLabelText("Session token");
		const sessionExpiresAt = screen.getByLabelText("Session expires at");

		expect(accessKeyId).not.toHaveAttribute("aria-describedby");
		expect(secretAccessKey).not.toHaveAttribute("aria-describedby");
		expect(secretAccessKey).toHaveAttribute("type", "password");
		expect(sessionToken).toHaveAttribute("type", "password");
		expect(sessionToken).toHaveAccessibleDescription("Temporary credentials only.");
		expect(sessionExpiresAt).toHaveAccessibleDescription("ISO 8601.");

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

		renderCredentialsSection();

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
			<ConnectionFieldHarness>
				{(form) => {
					formApi = form;
					return <ConnectionCredentialsSection form={form} missingCredentialPair={false} requiresCredentialPair />;
				}}
			</ConnectionFieldHarness>,
		);

		act(() => {
			setSubmitError(formApi, "accessKeyId", "Access key ID is required.");
			setSubmitError(formApi, "secretAccessKey", "Secret access key is required.");
		});

		const accessKeyId = screen.getByLabelText("Access key ID");
		const secretAccessKey = screen.getByLabelText("Secret access key");
		await screen.findByText("Access key ID is required.");

		expect(accessKeyId).toHaveAttribute("aria-invalid", "true");
		expect(accessKeyId).toHaveAccessibleDescription("Access key ID is required.");
		expect(secretAccessKey).toHaveAttribute("aria-invalid", "true");
		expect(secretAccessKey).toHaveAccessibleDescription("Secret access key is required.");
	});

	it("shows the replacement warning without requiring optional session fields", () => {
		render(
			<ConnectionFieldHarness>
				{(form) => <ConnectionCredentialsSection form={form} missingCredentialPair requiresCredentialPair />}
			</ConnectionFieldHarness>,
		);

		expect(
			screen.getByText("Enter both access key ID and secret access key to replace stored credentials."),
		).toBeInTheDocument();
		expect(screen.getByLabelText("Access key ID")).toBeRequired();
		expect(screen.getByLabelText("Secret access key")).toBeRequired();
		expect(screen.getByLabelText("Session token")).not.toBeRequired();
		expect(screen.getByLabelText("Session expires at")).not.toBeRequired();
	});

	it("explains how editing preserves stored credentials", () => {
		render(
			<ConnectionFieldHarness>
				{(form) => (
					<ConnectionCredentialsSection form={form} missingCredentialPair={false} requiresCredentialPair={false} />
				)}
			</ConnectionFieldHarness>,
		);

		expect(screen.getByRole("group", { name: "Credentials" })).toHaveAccessibleDescription(
			"Leave both credential fields blank to keep stored credentials; enter both to replace them.",
		);
		expect(screen.getByLabelText("Access key ID")).not.toBeRequired();
		expect(screen.getByLabelText("Secret access key")).not.toBeRequired();
		expect(screen.getByLabelText("Access key ID")).not.toHaveAttribute("aria-describedby");
		expect(screen.getByLabelText("Secret access key")).not.toHaveAttribute("aria-describedby");
	});
});

describe("Connection endpoint fields", () => {
	afterEach(cleanup);

	it("updates identity fields and applies provider templates", async () => {
		const user = userEvent.setup();
		const applyProviderTemplate = vi.fn<(_provider: ConnectionFormValues["provider"]) => ProviderTemplateFieldUpdates>(
			() => ({}),
		);

		render(
			<ConnectionFieldHarness>
				{(form) => <ConnectionEndpointSection editor={{ form, applyProviderTemplate, markEdited: () => {} }} />}
			</ConnectionFieldHarness>,
		);

		const displayName = screen.getByLabelText("Display name");
		const provider = screen.getByLabelText("Provider");

		expect(displayName).toBeRequired();
		expect(displayName).not.toHaveAttribute("aria-describedby");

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
		const markEdited = vi.fn<ConnectionFormEditor["markEdited"]>();

		render(
			<ConnectionFieldHarness>
				{(form) => <ConnectionEndpointSection editor={{ form, applyProviderTemplate: () => ({}), markEdited }} />}
			</ConnectionFieldHarness>,
		);

		const endpoint = screen.getByLabelText("Endpoint URL");
		const region = screen.getByLabelText("Region");
		const addressing = screen.getByLabelText("Addressing style");

		expect(endpoint).toBeRequired();
		expect(endpoint).toHaveAccessibleDescription("Include http:// or https://.");
		expect(region).toBeRequired();
		expect(region).toHaveAccessibleDescription("Used to sign requests.");
		expect(addressing).toHaveAccessibleDescription("Use path-style if virtual-hosted buckets are unsupported.");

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
		expect(markEdited).toHaveBeenCalledWith("endpoint");
		expect(markEdited).toHaveBeenCalledWith("region");
		expect(markEdited).toHaveBeenCalledWith("addressing");
	});

	it("links endpoint validation errors to the invalid shadcn field", async () => {
		let formApi: ConnectionFormApi | undefined;

		render(
			<ConnectionFieldHarness>
				{(form) => {
					formApi = form;
					return (
						<ConnectionEndpointSection editor={{ form, applyProviderTemplate: () => ({}), markEdited: () => {} }} />
					);
				}}
			</ConnectionFieldHarness>,
		);

		act(() => {
			setSubmitError(formApi, "endpoint", "Endpoint URL is required.");
		});

		const endpoint = screen.getByLabelText("Endpoint URL");
		await screen.findByText("Endpoint URL is required.");

		expect(endpoint).toHaveAttribute("aria-invalid", "true");
		expect(endpoint).toHaveAccessibleDescription("Include http:// or https://. Endpoint URL is required.");
	});

	it("associates the pinned buckets field while preserving its form wiring", async () => {
		const user = userEvent.setup();

		render(<ConnectionFieldHarness>{(form) => <ConnectionBucketsSection form={form} />}</ConnectionFieldHarness>);

		const pinnedBuckets = screen.getByLabelText("Pinned buckets");
		expect(pinnedBuckets).toHaveAccessibleDescription("One name per line for buckets that discovery cannot list.");

		await user.type(pinnedBuckets, "logs\nreports");

		await waitFor(() => expect(readConnectionValues()).toMatchObject({ pinnedBuckets: "logs\nreports" }));
	});
});

function ConnectionFieldHarness({ children }: { children: (form: ConnectionFormApi) => ReactElement }): ReactElement {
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

function renderCredentialsSection(): void {
	render(
		<ConnectionFieldHarness>
			{(form) => <ConnectionCredentialsSection form={form} missingCredentialPair={false} requiresCredentialPair />}
		</ConnectionFieldHarness>,
	);
}

function setSubmitError(
	form: ConnectionFormApi | undefined,
	field: "accessKeyId" | "endpoint" | "secretAccessKey",
	message: string,
): void {
	form?.setFieldMeta(field, (meta) => ({
		...meta,
		errorMap: { ...meta.errorMap, onSubmit: message },
		errorSourceMap: { ...meta.errorSourceMap, onSubmit: "form" },
	}));
}

function readConnectionValues(): ConnectionFormValues {
	return JSON.parse(screen.getByLabelText("Connection values").textContent ?? "{}");
}
