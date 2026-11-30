import { useForm, useStore } from "@tanstack/react-form";
import { Check, FolderOpen } from "lucide-react";
import { type ReactElement, useState } from "react";
import { Button } from "#components/ui/button";
import { ButtonGroup } from "#components/ui/button-group";
import { Spinner } from "#components/ui/spinner";
import { saveManualBucket } from "../../app/buckets/manualBucket.js";
import type { ManualBucketDialogState } from "../../state/dialogState.js";
import { setDialog } from "../../state/dialogStore.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../ui/field.js";
import { Input } from "../ui/input.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import type { DialogFocus } from "./DialogFrame.js";
import { manualBucketInputError, normalizeManualBucketName } from "./dialogHelpers.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { firstConnected } from "./returnFocus.js";
import { useDialogFormSync } from "./useDialogFormSync.js";

export const manualBucketDialogFocus: DialogFocus<ManualBucketDialogState> = {
	initial: "#manual-bucket-name",
	claims: (dialog) => (dialog.origin === "command-palette" ? ["command-palette"] : []),
	// Opened from the sidebar, focus returns to the sidebar's bucket actions even
	// when something else had focus; only the palette returns to where it was opened.
	final:
		(dialog, { claimed, opener }) =>
		() =>
			(dialog.origin === "command-palette" ? firstConnected([...claimed, opener]) : null) ??
			document.querySelector<HTMLElement>("[data-manual-bucket-dialog-opener]") ??
			document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']"),
};

export function ManualBucketDialog({ dialog }: { dialog: ManualBucketDialogState }): ReactElement {
	const { form, submitIntent } = useManualBucketDialogForm({ dialog, onSubmitStart: clearError });
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

	function clearError(): void {
		setDialog((current) =>
			current.kind === "manual-bucket" &&
			current.source.tabId === dialog.source.tabId &&
			current.source.connectionId === dialog.source.connectionId
				? { ...current, error: undefined }
				: current,
		);
	}

	function updateBucket(bucket: string): void {
		setDialog((current) =>
			current.kind === "manual-bucket" &&
			current.source.tabId === dialog.source.tabId &&
			current.source.connectionId === dialog.source.connectionId
				? { ...current, bucket, error: undefined }
				: current,
		);
	}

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
				if (!normalizeManualBucketName(form.state.values.bucket)) {
					form.setFieldMeta("bucket", (meta) => ({ ...meta, isTouched: true }));
					event.currentTarget.querySelector<HTMLInputElement>("#manual-bucket-name")?.focus();
					return;
				}
				void form.handleSubmit();
			}}
		>
			<DialogFormHeaderGroup error={dialog.error}>
				<DialogHeader>
					<DialogTitle>Manual Bucket</DialogTitle>
					<DialogDescription>Pin a bucket when bucket discovery is blocked or incomplete.</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<DialogScrollableBody>
				<FieldGroup>
					<ManualBucketDialogField disabled={isSubmitting} form={form} onBucketChange={updateBucket} />
				</FieldGroup>
			</DialogScrollableBody>
			<ManualBucketDialogActions form={form} submitIntent={submitIntent} />
		</form>
	);
}

interface ManualBucketDialogFieldProps {
	disabled?: boolean;
	form: ManualBucketDialogFormApi;
	onBucketChange: (bucket: string) => void;
}

const MANUAL_BUCKET_DESCRIPTION_ID = "manual-bucket-name-description";
const MANUAL_BUCKET_ERROR_ID = "manual-bucket-name-error";

function ManualBucketDialogField({
	disabled = false,
	form,
	onBucketChange,
}: ManualBucketDialogFieldProps): ReactElement {
	return (
		<form.Field name="bucket">
			{(field) => {
				const error = manualBucketInputError(field.state.value);
				const invalid = field.state.meta.isTouched && Boolean(error);

				return (
					<Field data-disabled={disabled || undefined} data-invalid={invalid}>
						<FieldLabel htmlFor="manual-bucket-name">Bucket name</FieldLabel>
						<Input
							aria-describedby={
								invalid ? `${MANUAL_BUCKET_DESCRIPTION_ID} ${MANUAL_BUCKET_ERROR_ID}` : MANUAL_BUCKET_DESCRIPTION_ID
							}
							aria-invalid={invalid}
							disabled={disabled}
							id="manual-bucket-name"
							name={field.name}
							value={field.state.value}
							onBlur={field.handleBlur}
							onChange={(event) => {
								const bucket = event.currentTarget.value;
								field.handleChange(bucket);
								onBucketChange(bucket);
							}}
							placeholder="bucket-name"
						/>
						<FieldDescription id={MANUAL_BUCKET_DESCRIPTION_ID}>
							Enter a bucket name or s3://bucket/path; only the bucket is pinned.
						</FieldDescription>
						{invalid && <FieldError id={MANUAL_BUCKET_ERROR_ID}>{error}</FieldError>}
					</Field>
				);
			}}
		</form.Field>
	);
}

interface ManualBucketDialogActionsProps {
	form: ManualBucketDialogFormApi;
	submitIntent?: ManualBucketSubmitIntent;
}

function ManualBucketDialogActions({ form, submitIntent }: ManualBucketDialogActionsProps): ReactElement {
	return (
		<form.Subscribe selector={(state) => [state.values.bucket, state.canSubmit, state.isSubmitting] as const}>
			{([bucket, canSubmit, isSubmitting]) => {
				const hasValidBucketName = Boolean(normalizeManualBucketName(bucket));
				const savePending = isSubmitting && submitIntent === "save";
				const saveAndOpenPending = isSubmitting && submitIntent === "save-and-open";
				return (
					<DialogFormFooter>
						<DialogFormCancelButton disabled={isSubmitting} />
						<ButtonGroup aria-label="Save manual bucket options" className="w-full sm:w-fit">
							<Button
								aria-label={savePending ? "Saving manual bucket" : "Save manual bucket"}
								className="min-w-0 flex-1 sm:flex-none"
								disabled={!canSubmit || !hasValidBucketName || isSubmitting}
								onClick={() => {
									if (!form.state.isSubmitting) {
										void form.handleSubmit({ openAfterSave: false });
									}
								}}
								type="button"
								variant="secondary"
							>
								{savePending ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
								{savePending ? "Saving" : "Save"}
							</Button>
							<Button
								aria-label={saveAndOpenPending ? "Saving and opening manual bucket" : "Save and open manual bucket"}
								className="min-w-0 flex-1 sm:flex-none"
								disabled={!canSubmit || !hasValidBucketName || isSubmitting}
								type="submit"
							>
								{saveAndOpenPending ? <Spinner data-icon="inline-start" /> : <FolderOpen data-icon="inline-start" />}
								{saveAndOpenPending ? "Saving and Opening" : "Save and Open"}
							</Button>
						</ButtonGroup>
					</DialogFormFooter>
				);
			}}
		</form.Subscribe>
	);
}

interface ManualBucketSubmitMeta {
	openAfterSave: boolean;
}

type ManualBucketSubmitIntent = "save" | "save-and-open";

interface UseManualBucketDialogFormOptions {
	dialog: ManualBucketDialogState;
	onSubmitStart?: () => void;
}

const DEFAULT_MANUAL_BUCKET_SUBMIT_META: ManualBucketSubmitMeta = {
	openAfterSave: true,
};

function useManualBucketDialogForm({ dialog, onSubmitStart }: UseManualBucketDialogFormOptions) {
	const [submitIntent, setSubmitIntent] = useState<ManualBucketSubmitIntent>();
	const form = useForm({
		defaultValues: manualBucketDialogFormValues(dialog),
		onSubmitMeta: DEFAULT_MANUAL_BUCKET_SUBMIT_META,
		onSubmit: async ({ meta }) => {
			setSubmitIntent(meta.openAfterSave ? "save-and-open" : "save");
			onSubmitStart?.();
			try {
				await saveManualBucket(meta.openAfterSave);
			} finally {
				setSubmitIntent(undefined);
			}
		},
	});
	useDialogFormSync(form, dialog, manualBucketDialogFormValues);
	return { form, submitIntent };
}

type ManualBucketDialogFormApi = ReturnType<typeof useManualBucketDialogForm>["form"];

function manualBucketDialogFormValues(dialog: ManualBucketDialogState) {
	return { bucket: dialog.bucket };
}
