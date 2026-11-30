import { AlertCircle } from "lucide-react";
import { useRef, useState, type ReactElement } from "react";
import { buckyApi } from "../../app/buckyApi.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import {
	applyVerboseLoggingSnapshot,
	useRendererConnections,
	useRendererDiagnostics,
	useRendererDiagnosticsOpen,
	useRendererVerboseLogging,
} from "../../state/rendererSnapshotStore.js";
import { setDiagnosticsOpen } from "../chrome/workspaceLayout.js";
import { takeReturnFocus } from "../dialogs/returnFocus.js";
import { Alert, AlertDescription } from "../ui/alert.js";
import { Field, FieldContent, FieldDescription, FieldTitle } from "../ui/field.js";
import { Separator } from "../ui/separator.js";
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "../ui/sheet.js";
import { Switch } from "../ui/switch.js";
import { DiagnosticsEntriesList } from "./DiagnosticsEntriesList.js";
import { resolveDiagnosticsFinalFocus } from "./diagnosticsFocusTarget.js";
import { buildDiagnosticsPanelModel } from "./diagnosticsPanelModel.js";

const VERBOSE_LOGGING_DESCRIPTION_ID = "diagnostics-verbose-logging-description";

let verboseLoggingSavePending = false;

onAppSessionReset(() => {
	verboseLoggingSavePending = false;
});

/**
 * Saves the verbose-logging setting; a change made while another is being
 * saved is ignored. Resolves to the failure message when saving failed.
 */
async function setVerboseLogging(enabled: boolean): Promise<string | undefined> {
	if (verboseLoggingSavePending) {
		return undefined;
	}
	verboseLoggingSavePending = true;
	try {
		applyVerboseLoggingSnapshot(await buckyApi().setVerboseLogging(enabled));
		return undefined;
	} catch (error) {
		return `Verbose logging update failed: ${userActionErrorMessage(error)}`;
	} finally {
		verboseLoggingSavePending = false;
	}
}

export function DiagnosticsPanel(): ReactElement {
	const diagnostics = useRendererDiagnostics();
	const connections = useRendererConnections();
	const open = useRendererDiagnosticsOpen();
	const verboseLogging = useRendererVerboseLogging();
	const [closePending, setClosePending] = useState(false);
	const [closeFailure, setCloseFailure] = useState<string>();
	const [verboseFailure, setVerboseFailure] = useState<string>();
	const [verbosePending, setVerbosePending] = useState(false);
	const contentRef = useRef<HTMLDivElement>(null);
	const returnFocusRef = useRef<HTMLElement | null>(null);
	const switchRef = useRef<HTMLButtonElement>(null);
	const verboseRequestIdRef = useRef(0);
	const model = buildDiagnosticsPanelModel(diagnostics, verboseLogging, connections);

	const handleVerboseLoggingChange = async (checked: boolean): Promise<void> => {
		if (verbosePending || checked === verboseLogging) {
			return;
		}
		const requestId = ++verboseRequestIdRef.current;
		setVerbosePending(true);
		setVerboseFailure(undefined);
		const failure = await setVerboseLogging(checked);
		setVerbosePending(false);
		if (requestId === verboseRequestIdRef.current) {
			setVerboseFailure(failure);
		}
	};

	const handleClose = async (): Promise<void> => {
		verboseRequestIdRef.current += 1;
		setVerboseFailure(undefined);
		setClosePending(true);
		setCloseFailure(undefined);
		const failure = await setDiagnosticsOpen(false);
		setClosePending(false);
		setCloseFailure(failure);
		if (failure) {
			contentRef.current?.querySelector<HTMLElement>("[data-slot='sheet-close']")?.focus();
		}
	};

	return (
		<Sheet
			open={open}
			onOpenChange={(nextOpen, eventDetails) => {
				if (nextOpen === open) {
					return;
				}
				if (!nextOpen && closePending) {
					eventDetails.cancel();
					return;
				}
				if (!nextOpen) {
					void handleClose();
				}
			}}
		>
			<SheetContent
				ref={contentRef}
				aria-busy={closePending}
				className="data-[side=right]:w-full data-[side=right]:sm:max-w-xl"
				finalFocus={() => resolveDiagnosticsFinalFocus(returnFocusRef.current)}
				initialFocus={() => {
					returnFocusRef.current = takeReturnFocus("diagnostics");
					if (
						switchRef.current &&
						switchRef.current.getAttribute("aria-disabled") !== "true" &&
						!switchRef.current.hasAttribute("data-disabled")
					) {
						return switchRef.current;
					}
					return contentRef.current?.querySelector<HTMLElement>("[data-slot='sheet-close']");
				}}
			>
				<SheetHeader>
					<SheetTitle>Diagnostics</SheetTitle>
					<SheetDescription>Inspect runtime warnings and provider request details.</SheetDescription>
				</SheetHeader>
				<Separator />
				<div className="flex min-h-0 flex-1 flex-col">
					<div className="flex flex-col gap-3 p-4 sm:p-6">
						<Field aria-busy={verbosePending} data-disabled={verbosePending || undefined} orientation="horizontal">
							<FieldContent>
								<FieldTitle id="diagnostics-verbose-logging-label">Verbose logging</FieldTitle>
								<FieldDescription id={VERBOSE_LOGGING_DESCRIPTION_ID}>
									<output aria-atomic="true" aria-live="polite">
										{verbosePending ? "Updating…" : model.verboseLoggingStatus}
									</output>
								</FieldDescription>
							</FieldContent>
							<Switch
								ref={switchRef}
								aria-labelledby="diagnostics-verbose-logging-label"
								aria-describedby={VERBOSE_LOGGING_DESCRIPTION_ID}
								checked={verboseLogging}
								disabled={verbosePending}
								onCheckedChange={(checked) => void handleVerboseLoggingChange(checked)}
							/>
						</Field>
						{(closeFailure ?? verboseFailure) && (
							<Alert variant="destructive">
								<AlertCircle />
								<AlertDescription>{closeFailure ?? verboseFailure}</AlertDescription>
							</Alert>
						)}
					</div>
					<Separator />
					<DiagnosticsEntriesList entries={model.entries} />
				</div>
			</SheetContent>
		</Sheet>
	);
}
