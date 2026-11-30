import { useEffect, useLayoutEffect, useRef, type ReactElement } from "react";
import { Checkbox } from "#components/ui/checkbox";
import {
	Field,
	FieldContent,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "../../../components/ui/field.js";
import { Input } from "../../../components/ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormValues, ConnectionFormViewState } from "./connectionFormState.js";
import {
	CONNECTION_HTTP_WARNING_DESCRIPTION_ID,
	CONNECTION_PLAINTEXT_WARNING_DESCRIPTION_ID,
	CONNECTION_TLS_WARNING_DESCRIPTION_ID,
	ConnectionSecurityWarnings,
} from "./ConnectionSecurityWarnings.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

const SKIP_TLS_DESCRIPTION_ID = "connection-skip-tls-verify-description";

interface ConnectionSecuritySectionProps {
	disabled: boolean;
	/** Whether saving was refused for want of plaintext consent, which then takes focus. */
	focusPlaintextConsent: boolean;
	form: ConnectionFormApi;
	usesPlaintextStorage: boolean;
	values: ConnectionFormValues;
	viewState: ConnectionFormViewState;
}

export function ConnectionSecuritySection({
	disabled,
	focusPlaintextConsent,
	form,
	usesPlaintextStorage,
	values,
	viewState,
}: ConnectionSecuritySectionProps): ReactElement {
	const { acceptedHttpWarning, acceptedTlsWarning, acceptPlaintextStorage, customCaBundlePath, skipTlsVerify } = values;
	const { requiresHttpWarning, requiresPlaintextConsent, requiresTlsWarning } = viewState;
	const focusConsent = focusPlaintextConsent && !acceptPlaintextStorage;
	const plaintextConsentRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!requiresHttpWarning && acceptedHttpWarning) {
			form.setFieldValue("acceptedHttpWarning", false);
		}
		if (!requiresTlsWarning && acceptedTlsWarning) {
			form.setFieldValue("acceptedTlsWarning", false);
		}
	}, [acceptedHttpWarning, acceptedTlsWarning, form, requiresHttpWarning, requiresTlsWarning]);

	useLayoutEffect(() => {
		const control = plaintextConsentRef.current;
		if (!focusConsent || !requiresPlaintextConsent || acceptPlaintextStorage || !control) {
			return;
		}
		control.focus({ preventScroll: true });
		control.scrollIntoView({ block: "nearest" });
	}, [acceptPlaintextStorage, focusConsent, requiresPlaintextConsent]);

	const tlsAcceptance = requiresTlsWarning ? (
		<form.Field name="acceptedTlsWarning">
			{(field) => {
				const errorId = "connection-accept-tls-warning-error";
				const invalid = connectionFieldHasError(field.state.meta.errors);
				return (
					<Field data-disabled={disabled || undefined} data-invalid={invalid || undefined} orientation="horizontal">
						<Checkbox
							aria-describedby={describedBy(CONNECTION_TLS_WARNING_DESCRIPTION_ID, invalid, errorId)}
							aria-invalid={invalid || undefined}
							aria-label="I understand and accept the TLS verification risk"
							checked={field.state.value}
							disabled={disabled}
							id="connection-accept-tls-warning"
							name={field.name}
							required
							onCheckedChange={(checked) => field.handleChange(checked)}
						/>
						<FieldContent>
							<FieldLabel htmlFor="connection-accept-tls-warning">
								I understand and accept the TLS verification risk
							</FieldLabel>
							<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
						</FieldContent>
					</Field>
				);
			}}
		</form.Field>
	) : undefined;

	const httpAcceptance = requiresHttpWarning ? (
		<form.Field name="acceptedHttpWarning">
			{(field) => {
				const errorId = "connection-accept-http-warning-error";
				const invalid = connectionFieldHasError(field.state.meta.errors);
				return (
					<Field data-disabled={disabled || undefined} data-invalid={invalid || undefined} orientation="horizontal">
						<Checkbox
							aria-describedby={describedBy(CONNECTION_HTTP_WARNING_DESCRIPTION_ID, invalid, errorId)}
							aria-invalid={invalid || undefined}
							aria-label="I understand and accept sending credentials over HTTP"
							checked={field.state.value}
							disabled={disabled}
							id="connection-accept-http-warning"
							name={field.name}
							required
							onCheckedChange={(checked) => field.handleChange(checked)}
						/>
						<FieldContent>
							<FieldLabel htmlFor="connection-accept-http-warning">
								I understand and accept sending credentials over HTTP
							</FieldLabel>
							<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
						</FieldContent>
					</Field>
				);
			}}
		</form.Field>
	) : undefined;

	const plaintextAcceptance = requiresPlaintextConsent ? (
		<form.Field name="acceptPlaintextStorage">
			{(field) => {
				const errorId = "connection-accept-plaintext-storage-error";
				const invalid = connectionFieldHasError(field.state.meta.errors);
				return (
					<Field data-disabled={disabled || undefined} data-invalid={invalid || undefined} orientation="horizontal">
						<Checkbox
							ref={plaintextConsentRef}
							aria-describedby={describedBy(CONNECTION_PLAINTEXT_WARNING_DESCRIPTION_ID, invalid, errorId)}
							aria-invalid={invalid || undefined}
							aria-label="I understand and accept plaintext credential storage"
							checked={field.state.value}
							disabled={disabled}
							id="connection-accept-plaintext-storage"
							name={field.name}
							required
							onCheckedChange={(checked) => field.handleChange(checked)}
						/>
						<FieldContent>
							<FieldLabel htmlFor="connection-accept-plaintext-storage">
								I understand and accept plaintext credential storage
							</FieldLabel>
							<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
						</FieldContent>
					</Field>
				);
			}}
		</form.Field>
	) : undefined;

	return (
		<FieldSet>
			<FieldLegend>Security</FieldLegend>
			<FieldGroup>
				<ConnectionCustomCaBundleField form={form} />
				<form.Field name="skipTlsVerify">
					{(field) => (
						<Field data-disabled={disabled || undefined} orientation="horizontal">
							<Checkbox
								aria-describedby={SKIP_TLS_DESCRIPTION_ID}
								aria-label="Skip TLS verification"
								checked={field.state.value}
								disabled={disabled}
								id="connection-skip-tls-verify"
								name={field.name}
								onCheckedChange={(checked) => field.handleChange(checked)}
							/>
							<FieldContent>
								<FieldLabel htmlFor="connection-skip-tls-verify">Skip TLS verification</FieldLabel>
								<FieldDescription id={SKIP_TLS_DESCRIPTION_ID}>
									Disables certificate checks; use only for temporary troubleshooting.
								</FieldDescription>
							</FieldContent>
						</Field>
					)}
				</form.Field>
				<ConnectionSecurityWarnings
					acceptPlaintextStorage={acceptPlaintextStorage}
					acceptedHttpWarning={acceptedHttpWarning}
					acceptedTlsWarning={acceptedTlsWarning}
					customCaBundlePath={customCaBundlePath}
					httpAcceptance={httpAcceptance}
					plaintextAcceptance={plaintextAcceptance}
					reactivePlaintextConsent={focusConsent}
					requiresHttpWarning={requiresHttpWarning}
					requiresPlaintextConsent={requiresPlaintextConsent}
					requiresTlsWarning={requiresTlsWarning}
					skipTlsVerify={skipTlsVerify}
					tlsAcceptance={tlsAcceptance}
					usesPlaintextStorage={usesPlaintextStorage}
				/>
			</FieldGroup>
		</FieldSet>
	);
}

function describedBy(descriptionId: string, invalid: boolean, errorId: string): string {
	return invalid ? `${descriptionId} ${errorId}` : descriptionId;
}

const CUSTOM_CA_DESCRIPTION_ID = "connection-custom-ca-bundle-path-description";

interface ConnectionCustomCaBundleFieldProps {
	form: ConnectionFormApi;
}

function ConnectionCustomCaBundleField({ form }: ConnectionCustomCaBundleFieldProps): ReactElement {
	return (
		<form.Field name="customCaBundlePath">
			{(field) => (
				<Field>
					<FieldLabel htmlFor="connection-custom-ca-bundle-path">Custom CA bundle path</FieldLabel>
					<Input
						aria-describedby={CUSTOM_CA_DESCRIPTION_ID}
						aria-label="Custom CA bundle path"
						id="connection-custom-ca-bundle-path"
						name={field.name}
						placeholder="/etc/ssl/object-store-ca.pem"
						value={field.state.value}
						onChange={(event) => field.handleChange(event.currentTarget.value)}
					/>
					<FieldDescription id={CUSTOM_CA_DESCRIPTION_ID}>
						PEM bundle for this HTTPS endpoint; blank uses the system trust store.
					</FieldDescription>
				</Field>
			)}
		</form.Field>
	);
}
