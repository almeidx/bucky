import { useStore } from "@tanstack/react-form";
import { KeyRound } from "lucide-react";
import { useEffect, useRef, type ReactElement } from "react";
import { Button } from "#components/ui/button";
import { Spinner } from "#components/ui/spinner";
import type { PresignDialogState } from "../../state/dialogState.js";
import { DescriptionList } from "../DescriptionList.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { DialogFormCancelButton } from "./DialogFormCancelButton.js";
import { DialogFormFooter } from "./DialogFormFooter.js";
import { DialogFormHeaderGroup } from "./DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "./DialogScrollableBody.js";
import { PresignDialogFields } from "./PresignDialogFields.js";
import { PresignDialogResult } from "./PresignDialogResult.js";
import { presignExpiryErrorMessage, usePresignDialogForm } from "./usePresignDialogForm.js";

export function PresignDialog({ dialog }: { dialog: PresignDialogState }): ReactElement {
	const { error, result } = dialog;
	const bucket = dialog.source.bucket;
	const objectKey = dialog.key;
	const form = usePresignDialogForm({ expires: dialog.expires, filename: dialog.filename });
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
