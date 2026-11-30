import { ShieldAlert, TriangleAlert, X } from "lucide-react";
import { useId, useRef, type ReactElement } from "react";
import { Alert, AlertAction, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "#components/ui/tooltip";
import type { ConnectionMetadata } from "../../../../shared/types.js";
import { useRendererActiveConnection, useRendererCapabilityWarnings } from "../../state/rendererSnapshotStore.js";
import { dismissWarning, useDismissedWarningKeys } from "../../state/transferActivityStore.js";
import { connectionHasStoredSecret, isHttpEndpoint } from "../connections/connectionHelpers.js";

export type StatusWarningKind = "http" | "runtime" | "tls";

export interface StatusWarning {
	key: string;
	kind: StatusWarningKind;
	message: string;
}

interface StatusWarningStackProps {
	warnings: readonly StatusWarning[];
}

export function StatusWarningStack({ warnings }: StatusWarningStackProps): ReactElement | undefined {
	const dismissButtons = useRef(new Map<string, HTMLButtonElement>());

	if (warnings.length === 0) {
		return undefined;
	}

	const dismissAndPreserveFocus = (key: string): void => {
		const index = warnings.findIndex((warning) => warning.key === key);
		const nextFocusKey = warnings[index + 1]?.key ?? warnings[index - 1]?.key;
		dismissWarning(key);
		if (nextFocusKey) {
			queueMicrotask(() => dismissButtons.current.get(nextFocusKey)?.focus());
		}
	};

	return (
		<section
			aria-label="Workspace warnings"
			className="warning-stack max-h-48 min-w-0 gap-1 overflow-y-auto overscroll-contain px-2 py-1.5 [scrollbar-gutter:stable]"
		>
			{warnings.map((warning) => (
				<StatusWarningItem
					dismissButtonRef={(element) => {
						if (element) {
							dismissButtons.current.set(warning.key, element);
						} else {
							dismissButtons.current.delete(warning.key);
						}
					}}
					key={warning.key}
					warning={warning}
					onDismiss={dismissAndPreserveFocus}
				/>
			))}
		</section>
	);
}

interface StatusWarningItemProps {
	dismissButtonRef: (element: HTMLButtonElement | null) => void;
	warning: StatusWarning;
	onDismiss: (key: string) => void;
}

function StatusWarningItem({ dismissButtonRef, warning, onDismiss }: StatusWarningItemProps): ReactElement {
	const descriptionId = useId();
	const titleId = useId();
	const presentation = warningPresentation[warning.kind];
	const Icon = presentation.icon;

	return (
		<Alert
			aria-describedby={descriptionId}
			aria-labelledby={titleId}
			className="min-w-0"
			data-warning-kind={warning.kind}
			variant="destructive"
		>
			<Icon />
			<AlertTitle className="min-w-0 wrap-anywhere" id={titleId}>
				{presentation.title}
			</AlertTitle>
			<AlertDescription className="min-w-0 wrap-anywhere" id={descriptionId}>
				{warning.message}
			</AlertDescription>
			<AlertAction>
				<Tooltip>
					<TooltipTrigger
						render={
							<Button
								aria-label={`Dismiss warning: ${warning.message}`}
								onClick={() => onDismiss(warning.key)}
								ref={dismissButtonRef}
								size="icon-xs"
								type="button"
								variant="ghost"
							/>
						}
					>
						<X data-icon="inline-start" />
					</TooltipTrigger>
					<TooltipContent>Dismiss warning</TooltipContent>
				</Tooltip>
			</AlertAction>
		</Alert>
	);
}

const warningPresentation: Record<StatusWarningKind, { icon: typeof ShieldAlert; title: string }> = {
	http: { icon: ShieldAlert, title: "Unencrypted credential transport" },
	runtime: { icon: TriangleAlert, title: "Runtime warning" },
	tls: { icon: ShieldAlert, title: "TLS verification disabled" },
};

/** The warnings to show above the workspace: runtime capability and active-connection risks not yet dismissed. */
export function useStatusWarnings(): StatusWarning[] {
	const activeConnection = useRendererActiveConnection();
	const capabilityWarnings = useRendererCapabilityWarnings();
	const dismissedWarningKeys = useDismissedWarningKeys();
	return buildStatusWarningModel({ activeConnection, capabilityWarnings, dismissedWarningKeys });
}

export interface StatusWarningModelOptions {
	activeConnection?: ConnectionMetadata;
	capabilityWarnings: readonly string[];
	dismissedWarningKeys: ReadonlySet<string>;
}

export function buildStatusWarningModel({
	activeConnection,
	capabilityWarnings,
	dismissedWarningKeys,
}: StatusWarningModelOptions): StatusWarning[] {
	return [
		...capabilityWarnings
			.filter((message) => !isSetupOnlyCapabilityWarning(message))
			.map((message) => ({
				key: `capability:${message}`,
				kind: "runtime" as const,
				message,
			})),
		...connectionTlsWarnings(activeConnection),
		...connectionHttpCredentialWarnings(activeConnection),
	].filter((warning) => !dismissedWarningKeys.has(warning.key));
}

function connectionTlsWarnings(connection: ConnectionMetadata | undefined): StatusWarning[] {
	if (!connection?.skipTlsVerify) {
		return [];
	}
	return [
		{
			key: `connection:${connection.id}:tls:${connection.updatedAt}`,
			kind: "tls",
			message: "TLS verification is disabled for this connection.",
		},
	];
}

function connectionHttpCredentialWarnings(connection: ConnectionMetadata | undefined): StatusWarning[] {
	if (!shouldShowHttpCredentialWarning(connection)) {
		return [];
	}
	return [
		{
			key: `connection:${connection.id}:http:${connection.updatedAt}`,
			kind: "http",
			message: "This endpoint sends credentials over unencrypted HTTP.",
		},
	];
}

function shouldShowHttpCredentialWarning(connection?: ConnectionMetadata): connection is ConnectionMetadata {
	return Boolean(
		connection &&
		isHttpEndpoint(connection.endpoint) &&
		connectionHasStoredSecret(connection) &&
		!connection.acceptedHttpWarning,
	);
}

export function isImportCapabilityWarning(message: string): boolean {
	return (
		/import/iu.test(message) &&
		/(?:aws cli|rclone|source|file)/iu.test(message) &&
		/(?:unreadable|absent|unavailable)/iu.test(message)
	);
}

export function isSecretStorageCapabilityWarning(message: string): boolean {
	return /(?:secure credential storage|secret service|keyring|plaintext fallback)/iu.test(message);
}

export function isSetupOnlyCapabilityWarning(message: string): boolean {
	return isImportCapabilityWarning(message) || isSecretStorageCapabilityWarning(message);
}
