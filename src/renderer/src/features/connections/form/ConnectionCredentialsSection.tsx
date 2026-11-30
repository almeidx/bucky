import { Eye, EyeOff, ShieldAlert } from "lucide-react";
import { useState, type ComponentProps, type ReactElement } from "react";
import { Alert, AlertDescription } from "../../../components/ui/alert.js";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "../../../components/ui/field.js";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../../../components/ui/input-group.js";
import { Input } from "../../../components/ui/input.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormApi } from "./useConnectionForm.js";

interface ConnectionCredentialsSectionProps {
	form: ConnectionFormApi;
	missingCredentialPair: boolean;
	requiresCredentialPair: boolean;
}

export function ConnectionCredentialsSection({
	form,
	missingCredentialPair,
	requiresCredentialPair,
}: ConnectionCredentialsSectionProps): ReactElement {
	return (
		<FieldSet aria-describedby="connection-credentials-description">
			<FieldLegend>Credentials</FieldLegend>
			<FieldDescription id="connection-credentials-description">
				{requiresCredentialPair
					? "Session credentials are optional."
					: "Leave both credential fields blank to keep stored credentials; enter both to replace them."}
			</FieldDescription>
			<ConnectionCredentialPairFields form={form} requiresCredentialPair={requiresCredentialPair} />
			{missingCredentialPair && (
				<Alert>
					<ShieldAlert data-icon="inline-start" />
					<AlertDescription>
						Enter both access key ID and secret access key to replace stored credentials.
					</AlertDescription>
				</Alert>
			)}
			<ConnectionSessionCredentialFields form={form} />
		</FieldSet>
	);
}

interface ConnectionCredentialPairFieldsProps {
	form: ConnectionFormApi;
	requiresCredentialPair: boolean;
}

function ConnectionCredentialPairFields({
	form,
	requiresCredentialPair,
}: ConnectionCredentialPairFieldsProps): ReactElement {
	return (
		<FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
			<form.Field name="accessKeyId">
				{(field) => {
					const errorId = "connection-access-key-id-error";
					const invalid = connectionFieldHasError(field.state.meta.errors);
					return (
						<Field data-invalid={invalid || undefined}>
							<FieldLabel
								className={
									requiresCredentialPair ? "after:ml-0.5 after:text-destructive after:content-['*']" : undefined
								}
								htmlFor="connection-access-key-id"
							>
								Access key ID
							</FieldLabel>
							<Input
								aria-describedby={invalid ? errorId : undefined}
								aria-invalid={invalid || undefined}
								autoCapitalize="none"
								autoComplete="off"
								autoCorrect="off"
								id="connection-access-key-id"
								name={field.name}
								placeholder="Access key ID"
								required={requiresCredentialPair}
								spellCheck={false}
								value={field.state.value}
								onChange={(event) => field.handleChange(event.currentTarget.value)}
							/>
							<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
						</Field>
					);
				}}
			</form.Field>
			<form.Field name="secretAccessKey">
				{(field) => {
					const errorId = "connection-secret-access-key-error";
					const invalid = connectionFieldHasError(field.state.meta.errors);
					return (
						<Field data-invalid={invalid || undefined}>
							<FieldLabel
								className={
									requiresCredentialPair ? "after:ml-0.5 after:text-destructive after:content-['*']" : undefined
								}
								htmlFor="connection-secret-access-key"
							>
								Secret access key
							</FieldLabel>
							<ConnectionSensitiveInput
								aria-describedby={invalid ? errorId : undefined}
								aria-invalid={invalid || undefined}
								autoComplete="off"
								id="connection-secret-access-key"
								name={field.name}
								placeholder="Secret access key"
								required={requiresCredentialPair}
								value={field.state.value}
								visibilityLabel="secret access key"
								onChange={(event) => field.handleChange(event.currentTarget.value)}
							/>
							<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
						</Field>
					);
				}}
			</form.Field>
		</FieldGroup>
	);
}

interface ConnectionSessionCredentialFieldsProps {
	form: ConnectionFormApi;
}

function ConnectionSessionCredentialFields({ form }: ConnectionSessionCredentialFieldsProps): ReactElement {
	return (
		<FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
			<form.Field name="sessionToken">
				{(field) => (
					<Field>
						<FieldLabel htmlFor="connection-session-token">Session token</FieldLabel>
						<ConnectionSensitiveInput
							aria-describedby="connection-session-token-description"
							autoComplete="off"
							id="connection-session-token"
							name={field.name}
							placeholder="Session token"
							value={field.state.value}
							visibilityLabel="session token"
							onChange={(event) => field.handleChange(event.currentTarget.value)}
						/>
						<FieldDescription id="connection-session-token-description">Temporary credentials only.</FieldDescription>
					</Field>
				)}
			</form.Field>
			<form.Field name="sessionExpiresAt">
				{(field) => (
					<Field>
						<FieldLabel htmlFor="connection-session-expires-at">Session expires at</FieldLabel>
						<Input
							aria-describedby="connection-session-expires-at-description"
							autoCapitalize="none"
							autoCorrect="off"
							id="connection-session-expires-at"
							name={field.name}
							placeholder="ISO 8601 timestamp"
							spellCheck={false}
							value={field.state.value}
							onChange={(event) => field.handleChange(event.currentTarget.value)}
						/>
						<FieldDescription id="connection-session-expires-at-description">ISO 8601.</FieldDescription>
					</Field>
				)}
			</form.Field>
		</FieldGroup>
	);
}

interface ConnectionSensitiveInputProps extends Omit<ComponentProps<"input">, "id" | "type"> {
	id: string;
	visibilityLabel: string;
}

function ConnectionSensitiveInput({
	autoCapitalize = "none",
	autoComplete = "off",
	autoCorrect = "off",
	spellCheck = false,
	visibilityLabel,
	...props
}: ConnectionSensitiveInputProps): ReactElement {
	const [visible, setVisible] = useState(false);
	const VisibilityIcon = visible ? EyeOff : Eye;

	return (
		<InputGroup>
			<InputGroupInput
				autoCapitalize={autoCapitalize}
				autoComplete={autoComplete}
				autoCorrect={autoCorrect}
				spellCheck={spellCheck}
				type={visible ? "text" : "password"}
				{...props}
			/>
			<InputGroupAddon align="inline-end">
				<InputGroupButton
					aria-controls={props.id}
					aria-label={`${visible ? "Hide" : "Show"} ${visibilityLabel}`}
					aria-pressed={visible}
					size="icon-xs"
					onClick={() => setVisible((current) => !current)}
				>
					<VisibilityIcon aria-hidden="true" />
				</InputGroupButton>
			</InputGroupAddon>
		</InputGroup>
	);
}
