import { useForm, useStore } from "@tanstack/react-form";
import { Check } from "lucide-react";
import type { ReactElement } from "react";
import { DescriptionList } from "../../../components/DescriptionList.js";
import { Button } from "../../../components/ui/button.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../../../components/ui/dialog.js";
import { Field, FieldDescription, FieldError, FieldGroup, FieldLabel } from "../../../components/ui/field.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { Textarea } from "../../../components/ui/textarea.js";
import type { TagsDialogState } from "../../../state/dialogState.js";
import { setDialog } from "../../../state/dialogStore.js";
import { DialogFormCancelButton } from "../../dialogs/DialogFormCancelButton.js";
import { DialogFormFooter } from "../../dialogs/DialogFormFooter.js";
import { DialogFormHeaderGroup } from "../../dialogs/DialogFormHeaderGroup.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../../dialogs/DialogScrollableBody.js";
import { useDialogFormSync } from "../../dialogs/useDialogFormSync.js";
import { confirmTags } from "../objectDetailSubmit.js";
import { tagDialogHasChanges, tagDialogWarnings } from "./tagDialogState.js";

const TAGS_ERROR_ID = "object-tags-error";
const TAGS_DESCRIPTION_ID = "object-tags-description";

export function TagsDialog({ dialog }: { dialog: TagsDialogState }): ReactElement {
	const form = useTagDialogForm(dialog);
	const isSubmitting = useStore(form.store, (state) => state.isSubmitting);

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
			<DialogFormHeaderGroup error={dialog.error}>
				<DialogHeader>
					<DialogTitle>Edit tags</DialogTitle>
					<DialogDescription>Update this object&apos;s S3 tags without rewriting it.</DialogDescription>
				</DialogHeader>
			</DialogFormHeaderGroup>
			<form.Field name="tags">
				{(field) => {
					const warnings = tagDialogWarnings(field.state.value);
					const blocked = warnings.length > 0;
					const hasChanges = tagDialogHasChanges(field.state.value, dialog.original);
					return (
						<>
							<DialogScrollableBody>
								<DescriptionList
									emphasis="value"
									items={[
										{
											label: "Object",
											value: <span className="min-w-0 max-w-full break-words">{dialog.key}</span>,
										},
									]}
								/>
								<FieldGroup>
									<Field data-disabled={isSubmitting || undefined} data-invalid={blocked}>
										<FieldLabel htmlFor="object-tags">Tags</FieldLabel>
										<Textarea
											aria-describedby={blocked ? `${TAGS_DESCRIPTION_ID} ${TAGS_ERROR_ID}` : TAGS_DESCRIPTION_ID}
											aria-invalid={blocked}
											aria-label="Tags"
											disabled={isSubmitting}
											id="object-tags"
											name={field.name}
											value={field.state.value}
											onBlur={field.handleBlur}
											onChange={(event) => {
												const tags = event.currentTarget.value;
												field.handleChange(tags);
												setDialog({ ...dialog, error: undefined, tags });
											}}
										/>
										<FieldDescription id={TAGS_DESCRIPTION_ID}>
											One per line as key=value. Empty values are allowed.
										</FieldDescription>
										<FieldError errors={warnings.map((message) => ({ message }))} id={TAGS_ERROR_ID} />
									</Field>
								</FieldGroup>
							</DialogScrollableBody>
							<DialogFormFooter>
								<DialogFormCancelButton disabled={isSubmitting} />
								<form.Subscribe selector={(state) => [state.canSubmit, state.isSubmitting] as const}>
									{([canSubmit, isSubmitting]) => (
										<Button
											aria-label={isSubmitting ? "Saving tags" : "Save Tags"}
											disabled={blocked || !hasChanges || !canSubmit || isSubmitting}
											type="submit"
										>
											{isSubmitting ? <Spinner data-icon="inline-start" /> : <Check data-icon="inline-start" />}
											{isSubmitting ? "Saving" : "Save"}
										</Button>
									)}
								</form.Subscribe>
							</DialogFormFooter>
						</>
					);
				}}
			</form.Field>
		</form>
	);
}

function useTagDialogForm(dialog: TagsDialogState) {
	const form = useForm({
		defaultValues: tagDialogFormValues(dialog),
		onSubmit: async () => {
			await confirmTags();
		},
	});
	useDialogFormSync(form, dialog, tagDialogFormValues);
	return form;
}

function tagDialogFormValues(dialog: TagsDialogState) {
	return { tags: dialog.tags };
}
