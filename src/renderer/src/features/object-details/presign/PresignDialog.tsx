import { useForm, useStore } from "@tanstack/react-form";
import { KeyRound, Link } from "lucide-react";
import { type ReactElement, useEffect, useRef } from "react";
import { DescriptionList } from "#components/DescriptionList";
import { Alert, AlertDescription } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import { MAX_SIGV4_PRESIGN_SECONDS } from "../../../../../shared/constants.js";
import { formatCount } from "../../../../../shared/modelFormatting.js";
import type { PresignResult } from "../../../../../shared/types.js";
import { copyText } from "../../../app/clipboard.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../../../components/ui/field.js";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupTextarea,
} from "../../../components/ui/input-group.js";
import { Input } from "../../../components/ui/input.js";
import { isSameDialogSource } from "../../../state/dialogSources.js";
import type { PresignDialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { DialogFormCancelButton } from "../../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../../dialogs/DialogFormFooter.js";
import { DialogFormHeaderGroup } from "../../dialogs/DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../../dialogs/DialogScrollableBody.js";
import { useDialogFormSync } from "../../dialogs/useDialogFormSync.js";
import { confirmPresign } from "../objectDetailSubmit.js";

export function PresignDialog({ dialog }: { dialog: PresignDialogState }): ReactElement {
	const { error, result } = dialog;
	const bucket = dialog.source.bucket;
	const objectKey = dialog.key;
	const form = usePresignDialogForm(dialog);
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);
	const submitButtonRef = useRef<HTMLButtonElement>(null);
	const wasSubmitting = useRef(false);

	useEffect(() => {
		if (wasSubmitting.current && !isSubmitting && result) {
			submitButtonRef.current?.focus({ preventScroll: true });
		}
		wasSubmitting.current = isSubmitting;
	}, [isSubmitting, result]);

	return (
		<form
			aria-busy={isSubmitting}
			className={DIALOG_FORM_LAYOUT_CLASS_NAME}
			noValidate
			onSubmit={(event) => {
				event.preventDefault();
				if (form.state.isSubmitting) {
					return;
				}
				void form.handleSubmit();
			}}
		>
			<DialogFormHeaderGroup error={error}>
				<DialogHeader>
					<DialogTitle>Presigned GET</DialogTitle>
					<DialogDescription>
						Create a time-limited download URL. Anyone with the URL can download this object until it expires.
					</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<DialogScrollableBody>
				<DescriptionList
					emphasis="value"
					items={[
						{ label: "Bucket", value: bucket },
						{
							label: "Object",
							value: <span className="min-w-0 max-w-full break-words">{objectKey}</span>,
						},
					]}
				/>
				<PresignDialogResult announcementKey={dialog.requestRevision} result={result} />
				<PresignDialogFields disabled={isSubmitting} dialog={dialog} form={form} />
			</DialogScrollableBody>
			<DialogFormFooter>
				<DialogFormCancelButton disabled={isSubmitting} />
				<form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting, state.values.expires] as const}>
					{([canSubmit, isSubmitting, currentExpires]) => (
						<Button
							ref={submitButtonRef}
							aria-label={
								isSubmitting
									? "Generating presigned URL"
									: result
										? "Regenerate presigned URL"
										: "Generate presigned URL"
							}
							disabled={!canSubmit || isSubmitting || presignExpiryErrorMessage(currentExpires) !== undefined}
							type="submit"
						>
							{isSubmitting ? <Spinner data-icon="inline-start" /> : <KeyRound data-icon="inline-start" />}
							{isSubmitting ? "Generating" : result ? "Regenerate" : "Generate"}
						</Button>
					)}
				</form.Subscribe>
			</DialogFormFooter>
		</form>
	);
}

const PRESIGN_EXPIRY_DESCRIPTION_ID = "presign-expiration-seconds-description";
const PRESIGN_EXPIRY_ERROR_ID = "presign-expiration-seconds-error";

interface PresignDialogFieldsProps {
	disabled: boolean;
	dialog: PresignDialogState;
	form: PresignDialogFormApi;
}

function PresignDialogFields({ disabled, dialog, form }: PresignDialogFieldsProps): ReactElement {
	function updateField(patch: Pick<PresignDialogState, "expires"> | Pick<PresignDialogState, "filename">): void {
		setDialog((current) =>
			current.kind === "presign" && isSameDialogSource(current.source, dialog.source) && current.key === dialog.key
				? { ...current, ...patch, error: undefined, requestRevision: undefined, result: undefined }
				: current,
		);
	}

	return (
		<FieldGroup>
			<form.Field name="expires">
				{(field) => {
					const error = presignExpiryErrorMessage(field.state.value);
					return (
						<Field data-disabled={disabled || undefined} data-invalid={Boolean(error)}>
							<FieldLabel htmlFor="presign-expiration-seconds">Expiration seconds</FieldLabel>
							<Input
								aria-describedby={
									error ? `${PRESIGN_EXPIRY_DESCRIPTION_ID} ${PRESIGN_EXPIRY_ERROR_ID}` : PRESIGN_EXPIRY_DESCRIPTION_ID
								}
								aria-invalid={Boolean(error)}
								aria-label="Expiration seconds"
								disabled={disabled}
								id="presign-expiration-seconds"
								max={MAX_SIGV4_PRESIGN_SECONDS}
								min={1}
								name={field.name}
								step={1}
								type="number"
								value={field.state.value}
								onBlur={field.handleBlur}
								onChange={(event) => {
									const value = presignExpiryFieldValue(event.currentTarget.value);
									field.handleChange(value);
									updateField({ expires: presignExpiryDialogValue(value) });
								}}
							/>
							<FieldDescription id={PRESIGN_EXPIRY_DESCRIPTION_ID}>
								Whole seconds from 1 to {formatCount(MAX_SIGV4_PRESIGN_SECONDS)} (7 days).
							</FieldDescription>
							{error && <FieldError id={PRESIGN_EXPIRY_ERROR_ID}>{error}</FieldError>}
						</Field>
					);
				}}
			</form.Field>
			<form.Field name="filename">
				{(field) => (
					<Field data-disabled={disabled || undefined}>
						<FieldLabel htmlFor="presign-download-filename">Download filename</FieldLabel>
						<Input
							aria-label="Download filename"
							disabled={disabled}
							id="presign-download-filename"
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const value = event.currentTarget.value;
								field.handleChange(value);
								updateField({ filename: value });
							}}
						/>
					</Field>
				)}
			</form.Field>
		</FieldGroup>
	);
}

interface PresignDialogResultProps {
	announcementKey?: number;
	result?: PresignResult;
}

export function PresignDialogResult({ announcementKey, result }: PresignDialogResultProps): ReactElement {
	return (
		<>
			<output
				key={announcementKey}
				aria-atomic="true"
				aria-label="Presigned URL status"
				aria-live="polite"
				className="sr-only"
			>
				{result && <span>Presigned URL generated.</span>}
			</output>
			{result && (
				<>
					<DescriptionList
						items={[
							{
								label: "Effective expiry",
								value: formatEffectivePresignExpiry(result.expiresInSeconds),
							},
						]}
					/>
					<FieldGroup>
						<Field>
							<FieldLabel htmlFor="presigned-url">Presigned URL</FieldLabel>
							<InputGroup>
								<InputGroupTextarea aria-label="Presigned URL" id="presigned-url" readOnly value={result.url} />
								<InputGroupAddon align="block-end">
									<InputGroupButton
										aria-label="Copy presigned URL"
										onClick={() => void copyText("Copy presigned URL", result.url)}
										type="button"
									>
										<Link data-icon="inline-start" />
										Copy URL
									</InputGroupButton>
								</InputGroupAddon>
							</InputGroup>
						</Field>
					</FieldGroup>
					{result.warnings.map((warning) => (
						<Alert key={warning}>
							<AlertDescription>{warning}</AlertDescription>
						</Alert>
					))}
				</>
			)}
		</>
	);
}

function formatEffectivePresignExpiry(seconds: number): string {
	const units = [
		{ label: "day", seconds: 86_400 },
		{ label: "hour", seconds: 3_600 },
		{ label: "minute", seconds: 60 },
		{ label: "second", seconds: 1 },
	] as const;
	let remainder = seconds;
	const parts: string[] = [];
	for (const unit of units) {
		const count = Math.floor(remainder / unit.seconds);
		if (count > 0) {
			parts.push(`${formatCount(count)} ${unit.label}${count === 1 ? "" : "s"}`);
			remainder %= unit.seconds;
		}
	}
	const humanDuration = parts.length > 0 ? parts.join(", ") : "0 seconds";
	return `${humanDuration} (${formatCount(seconds)} seconds)`;
}

interface PresignDialogFormValues {
	expires: number | "";
	filename: string;
}

function usePresignDialogForm(dialog: PresignDialogState) {
	const form = useForm({
		defaultValues: presignDialogFormValues(dialog),
		onSubmit: async () => {
			if (presignExpiryErrorMessage(form.state.values.expires) === undefined) {
				await confirmPresign();
			}
		},
	});
	useDialogFormSync(form, dialog, presignDialogFormValues);
	return form;
}

type PresignDialogFormApi = ReturnType<typeof usePresignDialogForm>;

export function presignDialogFormValues({
	expires,
	filename,
}: Pick<PresignDialogState, "expires" | "filename">): PresignDialogFormValues {
	return {
		expires: Number.isFinite(expires) ? expires : "",
		filename,
	};
}

export function presignExpiryFieldValue(value: string): PresignDialogFormValues["expires"] {
	return value === "" ? "" : Number(value);
}

export function presignExpiryDialogValue(value: PresignDialogFormValues["expires"]): number {
	return value === "" ? Number.NaN : value;
}

function presignExpiryErrorMessage(value: PresignDialogFormValues["expires"]): string | undefined {
	if (value === "" || !Number.isFinite(value)) {
		return "Enter an expiration in whole seconds.";
	}
	if (!Number.isInteger(value)) {
		return "Enter a whole number of seconds.";
	}
	if (value < 1 || value > MAX_SIGV4_PRESIGN_SECONDS) {
		return `Enter a value from 1 to ${formatCount(MAX_SIGV4_PRESIGN_SECONDS)} seconds.`;
	}
	return undefined;
}
