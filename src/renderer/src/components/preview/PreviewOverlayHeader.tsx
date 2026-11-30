import { ChevronDown, ChevronUp, ListFilter } from "lucide-react";
import type { KeyboardEvent, ReactElement, RefObject } from "react";
import { DialogDescription, DialogHeader, DialogTitle } from "#components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "#components/ui/field";
import {
	InputGroup,
	InputGroupAddon,
	InputGroupButton,
	InputGroupInput,
	InputGroupText,
} from "#components/ui/input-group";
import { cn } from "#lib/utils";
import type { PreviewOverlayHeaderModel } from "./previewOverlayModel.js";

interface PreviewOverlayHeaderProps {
	findInputRef: RefObject<HTMLInputElement | null>;
	findQuery: string;
	model: PreviewOverlayHeaderModel;
	onNextMatch: () => void;
	onPreviousMatch: () => void;
	setFindQuery: (value: string) => void;
}

export function PreviewOverlayHeader({
	findInputRef,
	findQuery,
	model,
	onNextMatch,
	onPreviousMatch,
	setFindQuery,
}: PreviewOverlayHeaderProps): ReactElement {
	function handleFindKeyDown(event: KeyboardEvent<HTMLInputElement>): void {
		if (event.key !== "Enter") {
			return;
		}
		event.preventDefault();
		if (event.shiftKey) {
			onPreviousMatch();
		} else {
			onNextMatch();
		}
	}

	return (
		<DialogHeader className="min-w-0 pr-8">
			<DialogTitle className="line-clamp-3 break-words [overflow-wrap:anywhere]" title={model.title}>
				{model.title}
			</DialogTitle>
			<DialogDescription className={cn(model.subtitleHidden && "sr-only")}>{model.subtitle}</DialogDescription>
			{model.showFind && (
				<FieldGroup className="mt-2 max-w-md">
					<Field>
						<FieldLabel className="sr-only" htmlFor="preview-find-input">
							Find in preview
						</FieldLabel>
						<InputGroup>
							<InputGroupInput
								aria-label="Find in preview"
								id="preview-find-input"
								ref={findInputRef}
								value={findQuery}
								onChange={(event) => setFindQuery(event.currentTarget.value)}
								onKeyDown={handleFindKeyDown}
								placeholder="Find in preview"
							/>
							<InputGroupAddon align="inline-start">
								<ListFilter data-icon="inline-start" />
							</InputGroupAddon>
							<InputGroupAddon align="inline-end">
								<InputGroupText aria-live="polite">{model.findCountLabel}</InputGroupText>
								<InputGroupButton
									aria-label="Previous match"
									disabled={!model.hasFindMatches}
									onClick={onPreviousMatch}
									size="icon-xs"
								>
									<ChevronUp data-icon="inline-start" />
								</InputGroupButton>
								<InputGroupButton
									aria-label="Next match"
									disabled={!model.hasFindMatches}
									onClick={onNextMatch}
									size="icon-xs"
								>
									<ChevronDown data-icon="inline-start" />
								</InputGroupButton>
							</InputGroupAddon>
						</InputGroup>
					</Field>
				</FieldGroup>
			)}
		</DialogHeader>
	);
}
