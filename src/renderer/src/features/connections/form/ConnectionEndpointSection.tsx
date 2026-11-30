import { CheckCircle2Icon, InfoIcon } from "lucide-react";
import { useState, type ReactElement } from "react";
import { PROVIDER_TEMPLATES, getProviderTemplate } from "../../../../../shared/providerTemplates.js";
import { Alert, AlertDescription } from "../../../components/ui/alert.js";
import {
	Field,
	FieldDescription,
	FieldGroup,
	FieldLabel,
	FieldLegend,
	FieldSet,
} from "../../../components/ui/field.js";
import { Input } from "../../../components/ui/input.js";
import { NativeSelect, NativeSelectOption } from "../../../components/ui/native-select.js";
import { cn } from "../../../lib/utils.js";
import { ConnectionFieldError, connectionFieldHasError } from "./ConnectionFieldError.js";
import type { ConnectionFormValues, ProviderTemplateFieldUpdates } from "./connectionFormState.js";
import type { ConnectionFormEditor } from "./useConnectionForm.js";

interface ConnectionEditorProps {
	editor: ConnectionFormEditor;
}

export function ConnectionEndpointSection({ editor }: ConnectionEditorProps): ReactElement {
	return (
		<FieldSet>
			<FieldLegend>Endpoint</FieldLegend>
			<FieldGroup className="grid grid-cols-1 gap-4 @xl/field-group:grid-cols-2">
				<ConnectionDisplayNameField editor={editor} />
				<ConnectionProviderField editor={editor} />
				<ConnectionEndpointUrlField editor={editor} />
				<ConnectionRegionField editor={editor} />
				<ConnectionAddressingField editor={editor} />
			</FieldGroup>
		</FieldSet>
	);
}

function ConnectionDisplayNameField({ editor: { form } }: ConnectionEditorProps): ReactElement {
	return (
		<form.Field name="displayName">
			{(field) => {
				const errorId = "connection-display-name-error";
				const invalid = connectionFieldHasError(field.state.meta.errors);
				return (
					<Field data-invalid={invalid || undefined}>
						<FieldLabel
							className="after:ml-0.5 after:text-destructive after:content-['*']"
							htmlFor="connection-display-name"
						>
							Display name
						</FieldLabel>
						<Input
							aria-describedby={invalid ? errorId : undefined}
							aria-invalid={invalid || undefined}
							id="connection-display-name"
							name={field.name}
							placeholder="Production backups"
							required
							value={field.state.value}
							onChange={(event) => field.handleChange(event.currentTarget.value)}
						/>
						<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
					</Field>
				);
			}}
		</form.Field>
	);
}

function ConnectionProviderField({ editor: { form, applyProviderTemplate } }: ConnectionEditorProps): ReactElement {
	const [templateUpdates, setTemplateUpdates] = useState<ProviderTemplateFieldUpdates>();

	return (
		<form.Field name="provider">
			{(field) => {
				const template = getProviderTemplate(field.state.value);
				return (
					<>
						<Field>
							<FieldLabel htmlFor="connection-provider">Provider</FieldLabel>
							<NativeSelect
								aria-describedby="connection-provider-description"
								className="w-full"
								id="connection-provider"
								name={field.name}
								value={field.state.value}
								onChange={(event) => {
									const nextProvider = event.currentTarget.value as ConnectionFormValues["provider"];
									field.handleChange(nextProvider);
									setTemplateUpdates(applyProviderTemplate(nextProvider));
								}}
							>
								{PROVIDER_TEMPLATES.map((providerTemplate) => (
									<NativeSelectOption key={providerTemplate.id} value={providerTemplate.id}>
										{providerTemplate.name}
									</NativeSelectOption>
								))}
							</NativeSelect>
							<FieldDescription id="connection-provider-description">
								{template.notes} Switching updates only untouched endpoint fields.
							</FieldDescription>
						</Field>
						<ConnectionProviderTemplateFeedback provider={field.state.value} updates={templateUpdates} />
					</>
				);
			}}
		</form.Field>
	);
}

interface ConnectionProviderTemplateFeedbackProps {
	provider: ConnectionFormValues["provider"];
	updates?: ProviderTemplateFieldUpdates;
}

const TEMPLATE_FIELDS = [
	["endpoint", "Endpoint URL"],
	["region", "Region"],
	["addressing", "Addressing style"],
] as const satisfies ReadonlyArray<readonly [keyof ProviderTemplateFieldUpdates, string]>;

function ConnectionProviderTemplateFeedback({
	provider,
	updates,
}: ConnectionProviderTemplateFeedbackProps): ReactElement {
	const template = getProviderTemplate(provider);
	const updatedFields = updates
		? TEMPLATE_FIELDS.filter(([field]) => updates[field] !== undefined).map(([, label]) => label)
		: [];
	const preservedFields = updates
		? TEMPLATE_FIELDS.filter(([field]) => updates[field] === undefined).map(([, label]) => label)
		: [];
	const endpointPlaceholder = updates ? template.endpointHint.match(/<[^>]+>/u)?.[0] : undefined;

	return (
		<output
			aria-atomic="true"
			aria-label="Template application feedback"
			aria-live="polite"
			className={cn("@xl/field-group:col-span-2", !updates && "sr-only")}
			id="connection-provider-template-feedback"
		>
			{updates && (
				<Alert role="none">
					{updatedFields.length > 0 ? <CheckCircle2Icon /> : <InfoIcon />}
					<AlertDescription>
						{updatedFields.length > 0 && <>Updated {formatFieldList(updatedFields)}. </>}
						{preservedFields.length > 0 && <>Kept {formatFieldList(preservedFields)}. </>}
						{endpointPlaceholder && updates.endpoint !== undefined && (
							<>Replace {endpointPlaceholder} in Endpoint URL before saving.</>
						)}
					</AlertDescription>
				</Alert>
			)}
		</output>
	);
}

function formatFieldList(fields: string[]): string {
	if (fields.length < 2) {
		return fields[0] ?? "";
	}
	if (fields.length === 2) {
		return fields.join(" and ");
	}
	return `${fields.slice(0, -1).join(", ")}, and ${fields.at(-1)}`;
}

function ConnectionEndpointUrlField({ editor: { form, markEdited } }: ConnectionEditorProps): ReactElement {
	return (
		<form.Field name="endpoint">
			{(field) => {
				const descriptionId = "connection-endpoint-url-description";
				const errorId = "connection-endpoint-url-error";
				const invalid = connectionFieldHasError(field.state.meta.errors);
				return (
					<Field className="@xl/field-group:col-span-2" data-invalid={invalid || undefined}>
						<FieldLabel
							className="after:ml-0.5 after:text-destructive after:content-['*']"
							htmlFor="connection-endpoint-url"
						>
							Endpoint URL
						</FieldLabel>
						<Input
							aria-describedby={`${descriptionId}${invalid ? ` ${errorId}` : ""}`}
							aria-invalid={invalid || undefined}
							autoCapitalize="none"
							autoCorrect="off"
							id="connection-endpoint-url"
							inputMode="url"
							name={field.name}
							placeholder="https://s3.example.com"
							required
							spellCheck={false}
							value={field.state.value}
							onChange={(event) => {
								markEdited("endpoint");
								field.handleChange(event.currentTarget.value);
							}}
						/>
						<FieldDescription id={descriptionId}>Include http:// or https://.</FieldDescription>
						<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
					</Field>
				);
			}}
		</form.Field>
	);
}

function ConnectionRegionField({ editor: { form, markEdited } }: ConnectionEditorProps): ReactElement {
	return (
		<form.Field name="region">
			{(field) => {
				const descriptionId = "connection-region-description";
				const errorId = "connection-region-error";
				const invalid = connectionFieldHasError(field.state.meta.errors);
				return (
					<Field data-invalid={invalid || undefined}>
						<FieldLabel className="after:ml-0.5 after:text-destructive after:content-['*']" htmlFor="connection-region">
							Region
						</FieldLabel>
						<Input
							aria-describedby={`${descriptionId}${invalid ? ` ${errorId}` : ""}`}
							aria-invalid={invalid || undefined}
							autoCapitalize="none"
							autoCorrect="off"
							id="connection-region"
							name={field.name}
							placeholder="us-east-1"
							required
							spellCheck={false}
							value={field.state.value}
							onChange={(event) => {
								markEdited("region");
								field.handleChange(event.currentTarget.value);
							}}
						/>
						<FieldDescription id={descriptionId}>Used to sign requests.</FieldDescription>
						<ConnectionFieldError errors={field.state.meta.errors} id={errorId} />
					</Field>
				);
			}}
		</form.Field>
	);
}

function ConnectionAddressingField({ editor: { form, markEdited } }: ConnectionEditorProps): ReactElement {
	return (
		<form.Field name="addressing">
			{(field) => (
				<Field>
					<FieldLabel htmlFor="connection-addressing-style">Addressing style</FieldLabel>
					<NativeSelect
						aria-describedby="connection-addressing-style-description"
						className="w-full"
						id="connection-addressing-style"
						name={field.name}
						value={field.state.value}
						onChange={(event) => {
							markEdited("addressing");
							field.handleChange(event.currentTarget.value as ConnectionFormValues["addressing"]);
						}}
					>
						<NativeSelectOption value="path">Path-style</NativeSelectOption>
						<NativeSelectOption value="virtual">Virtual-hosted</NativeSelectOption>
					</NativeSelect>
					<FieldDescription id="connection-addressing-style-description">
						Use path-style if virtual-hosted buckets are unsupported.
					</FieldDescription>
				</Field>
			)}
		</form.Field>
	);
}
