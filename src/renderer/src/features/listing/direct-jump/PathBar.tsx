import { ArrowRight } from "lucide-react";
import { FormEvent, ReactElement, useState } from "react";
import { pathInputRef } from "../../../app/focusTargets.js";
import { Field, FieldError, FieldGroup, FieldLabel } from "../../../components/ui/field.js";
import { InputGroup, InputGroupAddon, InputGroupButton, InputGroupInput } from "../../../components/ui/input-group.js";
import { Spinner } from "../../../components/ui/spinner.js";
import { Tooltip, TooltipContent, TooltipTrigger } from "../../../components/ui/tooltip.js";
import { DIRECT_JUMP_RESOLVING_STATUS, useObjectPageFieldDirectJumpFeedback } from "../../../state/objectPageStore.js";
import { jumpPath } from "./directJump.js";

export function PathBar({ contextKey, value }: { contextKey?: string; value: string }): ReactElement {
	const [draft, setDraft] = useState(value);
	const [dismissedError, setDismissedError] = useState<string>();
	const [navigatedContextKey, setNavigatedContextKey] = useState(contextKey);
	const [navigatedValue, setNavigatedValue] = useState(value);
	const fieldFeedback = useObjectPageFieldDirectJumpFeedback();

	// Adjust during render rather than in an effect: an effect renders the stale
	// draft once before correcting it, which flashes the previous prefix.
	if (contextKey !== navigatedContextKey || value !== navigatedValue) {
		setNavigatedContextKey(contextKey);
		setNavigatedValue(value);
		setDraft(value);
		setDismissedError(undefined);
	}

	function submitPath(event: FormEvent<HTMLFormElement>): void {
		event.preventDefault();
		setDismissedError(undefined);
		void jumpPath(draft, { feedbackTarget: "field" });
	}

	const errorKey = fieldFeedback.error
		? `${fieldFeedback.submittedValue ?? ""}\u0000${fieldFeedback.error}`
		: undefined;
	const invalid = Boolean(
		errorKey && errorKey !== dismissedError && fieldFeedback.submittedValue === draft && fieldFeedback.error,
	);
	const pending = fieldFeedback.loading;

	return (
		<form aria-label="Path navigation" className="min-w-0 flex-1" onSubmit={submitPath}>
			<FieldGroup>
				<Field data-invalid={invalid || undefined}>
					<FieldLabel className="sr-only" htmlFor="workspace-path">
						Path or S3 URI
					</FieldLabel>
					<InputGroup className="h-8">
						<InputGroupInput
							aria-describedby={invalid ? "workspace-path-error" : undefined}
							aria-invalid={invalid || undefined}
							aria-label="Path or S3 URI"
							autoCapitalize="none"
							autoCorrect="off"
							id="workspace-path"
							placeholder="prefix/ or s3://bucket/key"
							ref={pathInputRef}
							spellCheck={false}
							value={draft}
							onChange={(event) => {
								const nextDraft = event.currentTarget.value;
								setDraft(nextDraft);
								if (errorKey) {
									setDismissedError(errorKey);
								}
							}}
						/>
						<InputGroupAddon align="inline-end">
							<Tooltip>
								<TooltipTrigger
									render={
										<InputGroupButton
											aria-busy={pending || undefined}
											aria-label="Go to location"
											size="sm"
											type="submit"
										/>
									}
								>
									{pending ? (
										<Spinner aria-hidden="true" data-icon="inline-start" />
									) : (
										<ArrowRight data-icon="inline-start" />
									)}
									Go
								</TooltipTrigger>
								<TooltipContent>Go to a path or S3 URI</TooltipContent>
							</Tooltip>
						</InputGroupAddon>
					</InputGroup>
					{pending && (
						<output aria-live="polite" className="sr-only">
							{DIRECT_JUMP_RESOLVING_STATUS}
						</output>
					)}
					{invalid && <FieldError id="workspace-path-error">{fieldFeedback.error}</FieldError>}
				</Field>
			</FieldGroup>
		</form>
	);
}
