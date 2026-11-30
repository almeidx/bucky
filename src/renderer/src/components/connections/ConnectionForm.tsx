import { useLayoutEffect, useRef, useState, type ReactElement } from "react";
import { cn } from "#lib/utils";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { saveConnection } from "../../app/connections/connectionEditor.js";
import type { ConnectionDialogState } from "../../state/dialogState.js";
import { useRendererKeyringAvailable } from "../../state/rendererSnapshotStore.js";
import { DialogFormHeaderGroup } from "../dialogs/DialogFormHeaderGroup.js";
import type { DialogFocus } from "../dialogs/DialogFrame.js";
import { DIALOG_FORM_LAYOUT_CLASS_NAME, DialogScrollableBody } from "../dialogs/DialogScrollableBody.js";
import { DialogDescription, DialogHeader, DialogTitle } from "../ui/dialog.js";
import { FieldGroup, FieldLegend, FieldSeparator, FieldSet } from "../ui/field.js";
import { ScrollArea } from "../ui/scroll-area.js";
import { ConnectionBucketsSection } from "./ConnectionBucketsSection.js";
import { ConnectionCredentialsSection } from "./ConnectionCredentialsSection.js";
import { ConnectionEndpointSection } from "./ConnectionEndpointSection.js";
import { ConnectionFormActions } from "./ConnectionFormActions.js";
import {
	type ConnectionFormSecurityOptions,
	type ConnectionFormValues,
	connectionFormViewState,
	validateConnectionFormSubmit,
} from "./connectionFormState.js";
import { providerDisplayName } from "./connectionHelpers.js";
import { ConnectionImportDialog } from "./ConnectionImportDialog.js";
import { ConnectionImportSection } from "./ConnectionImportSection.js";
import { ConnectionSecuritySection } from "./ConnectionSecuritySection.js";
import { ConnectionValidationResult } from "./ConnectionValidationResult.js";
import { useConnectionForm } from "./useConnectionForm.js";

/* oxlint-disable jsx-a11y/no-noninteractive-tabindex, jsx-a11y/prefer-tag-over-role -- The focusable group is the keyboard scroll target inside the stock Base ScrollArea. */

/** The import view is a list to pick from and gets the narrower width. */
export function connectionDialogClassName(dialog: ConnectionDialogState): string {
	return dialog.importMode ? "sm:max-w-xl" : "sm:max-w-2xl";
}

export const connectionDialogFocus: DialogFocus<ConnectionDialogState> = {
	initial: (dialog) => {
		if (!dialog.importMode) {
			return dialog.connection ? undefined : "#connection-display-name";
		}
		if (dialog.importLoading) {
			return "#connection-import-dialog";
		}
		return dialog.importCandidates?.some(
			(candidate) => candidate.hasSecret && candidate.unavailableReason === undefined,
		)
			? "[aria-pressed='true']"
			: "#connection-import-scan";
	},
	final: (dialog, { opener }) => {
		const openerMarker = opener?.dataset.connectionDialogOpener;
		const importedDisplayName =
			dialog.importMode && dialog.importingCandidateId
				? dialog.importCandidates?.find((candidate) => candidate.id === dialog.importingCandidateId)?.displayName
				: undefined;
		if (!openerMarker && !importedDisplayName) {
			return undefined;
		}
		return () => {
			if (importedDisplayName) {
				// An import ends on the connection it added to the sidebar.
				const imported =
					Array.from(document.querySelectorAll<HTMLElement>("[data-connection-display-name]")).find(
						(element) => element.dataset.connectionDisplayName === importedDisplayName,
					) ?? document.querySelector<HTMLElement>("[data-slot='sidebar-trigger']");
				if (imported) {
					return imported;
				}
			}
			if (opener?.isConnected) {
				return opener;
			}
			// A sidebar opener may have been rendered anew while the dialog was open; its marker finds the replacement.
			return (
				(openerMarker &&
					Array.from(document.querySelectorAll<HTMLElement>("[data-connection-dialog-opener]")).find(
						(element) => element.dataset.connectionDialogOpener === openerMarker,
					)) ||
				null
			);
		};
	},
};

export function ConnectionForm({ dialog }: { dialog: ConnectionDialogState }): ReactElement {
	const { connection, plaintextConsentRequired } = dialog;
	const importMode = dialog.importMode ?? false;
	const testing = dialog.testing ?? false;
	const formElementRef = useRef<HTMLFormElement>(null);
	const previousImportModeRef = useRef(importMode);
	const [submissionPending, setSubmissionPending] = useState(false);
	const keyringAvailable = useRendererKeyringAvailable();
	const securityOptions = { keyringAvailable, forcePlaintextConsent: plaintextConsentRequired };
	const editor = useConnectionForm({
		connection,
		onSubmit: async (values) => {
			setSubmissionPending(true);
			try {
				await saveConnection(values);
			} finally {
				setSubmissionPending(false);
			}
		},
		onSubmitInvalid: (values) => {
			const formElement = formElementRef.current;
			if (formElement) {
				focusFirstInvalidConnectionControl(formElement, values, connection, securityOptions);
			}
		},
		securityOptions,
	});
	const { form } = editor;

	useLayoutEffect(() => {
		if (previousImportModeRef.current === importMode) {
			return;
		}
		previousImportModeRef.current = importMode;
		const target = document.querySelector<HTMLElement>(
			importMode ? "#connection-import-dialog" : "#connection-import-launcher",
		);
		target?.focus({ preventScroll: true });
	}, [importMode]);

	if (importMode) {
		return <ConnectionImportDialog dialog={dialog} />;
	}

	return (
		<form.Subscribe selector={(state) => [state.values, state.canSubmit, state.isSubmitting] as const}>
			{([values, canSubmit, isSubmitting]) => {
				const viewState = connectionFormViewState(values, connection, securityOptions);
				return (
					<form
						aria-busy={isSubmitting || testing}
						className={cn(DIALOG_FORM_LAYOUT_CLASS_NAME, connection && "overflow-clip")}
						noValidate
						ref={formElementRef}
						onSubmit={(event) => {
							event.preventDefault();
							if (form.state.isSubmitting) {
								return;
							}
							void form.handleSubmit();
						}}
					>
						<DialogFormHeaderGroup error={dialog.error}>
							<ConnectionFormHeader connection={connection} provider={values.provider} />
						</DialogFormHeaderGroup>
						<DialogScrollableBody viewportClassName="scroll-fade overscroll-contain">
							{!connection && <ConnectionImportSection />}
							<FieldSet disabled={submissionPending || testing}>
								<FieldLegend className="sr-only">Connection settings</FieldLegend>
								<FieldGroup>
									<ConnectionEndpointSection editor={editor} />
									<FieldSeparator />
									<ConnectionCredentialsSection
										form={form}
										missingCredentialPair={viewState.missingCredentialPair}
										requiresCredentialPair={viewState.requiresCredentialPair}
									/>
									<FieldSeparator />
									<ConnectionSecuritySection
										disabled={submissionPending || testing}
										focusPlaintextConsent={plaintextConsentRequired === true}
										form={form}
										usesPlaintextStorage={connection?.secretStorage === "plaintext"}
										values={values}
										viewState={viewState}
									/>
									<FieldSeparator />
									<ConnectionBucketsSection form={form} />
								</FieldGroup>
							</FieldSet>
						</DialogScrollableBody>
						<div className="flex min-h-0 flex-col gap-4">
							{connection && (
								<section aria-label="Connection test feedback" className="min-h-0">
									<ScrollArea className="max-h-[min(12rem,30vh)]" viewportClassName="max-h-[min(12rem,30vh)] pr-3">
										<div
											aria-label="Scrollable connection test feedback"
											className="rounded-md outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50"
											role="group"
											tabIndex={0}
										>
											<ConnectionValidationResult
												announceValidation={dialog.announceValidation}
												connection={connection}
												testing={testing}
												validation={dialog.validation}
												validationRefreshError={dialog.validationRefreshError}
											/>
										</div>
									</ScrollArea>
								</section>
							)}
							<ConnectionFormActions
								canSubmit={canSubmit}
								connection={connection}
								isSubmitting={isSubmitting}
								testing={testing}
							/>
						</div>
					</form>
				);
			}}
		</form.Subscribe>
	);
}

interface ConnectionFormHeaderProps {
	connection?: ConnectionMetadata;
	provider: ConnectionFormValues["provider"];
}

export function ConnectionFormHeader({ connection, provider }: ConnectionFormHeaderProps): ReactElement {
	return (
		<DialogHeader>
			<DialogTitle>{connection ? "Edit Connection" : "New Connection"}</DialogTitle>
			<DialogDescription className="sr-only">
				{connection ? providerDisplayName(provider) : "Configure a storage connection."}
			</DialogDescription>
		</DialogHeader>
	);
}

function focusFirstInvalidConnectionControl(
	formElement: HTMLFormElement,
	values: ConnectionFormValues,
	connection?: ConnectionMetadata,
	securityOptions?: ConnectionFormSecurityOptions,
): void {
	const submitErrors = validateConnectionFormSubmit(values, connection, securityOptions);
	if (!submitErrors) {
		return;
	}

	const invalidFieldNames = new Set(Object.keys(submitErrors.fields));
	const invalidFormControl = Array.from(formElement.elements).find(
		(control): control is HTMLElement =>
			control instanceof HTMLElement && invalidFieldNames.has(control.getAttribute("name") ?? ""),
	);
	if (!invalidFormControl) {
		return;
	}
	const invalidControl =
		invalidFormControl
			.closest('[data-slot="field"]')
			?.querySelector<HTMLElement>('[data-slot="checkbox"], input:not([type="hidden"]), select, textarea') ??
		invalidFormControl;

	invalidControl.focus({ preventScroll: true });
	const focusedControl =
		document.activeElement instanceof HTMLElement && formElement.contains(document.activeElement)
			? document.activeElement
			: invalidControl;
	scrollConnectionControlIntoView(focusedControl);
}

function scrollConnectionControlIntoView(control: HTMLElement): void {
	const viewport = control.closest<HTMLElement>("[data-slot='scroll-area-viewport']");
	if (!viewport) {
		return;
	}

	const target = control.closest<HTMLElement>("[data-slot='field']") ?? control;
	const viewportRect = viewport.getBoundingClientRect();
	const targetRect = target.getBoundingClientRect();
	const scrollPadding = 8;
	const visibleTop = viewportRect.top + scrollPadding;
	const visibleBottom = viewportRect.bottom - scrollPadding;

	if (targetRect.top < visibleTop) {
		viewport.scrollTop += targetRect.top - visibleTop;
	} else if (targetRect.bottom > visibleBottom) {
		viewport.scrollTop += targetRect.bottom - visibleBottom;
	}
}
