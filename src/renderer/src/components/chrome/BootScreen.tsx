import { AlertTriangle, RotateCcw } from "lucide-react";
import { useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Alert, AlertDescription, AlertTitle } from "#components/ui/alert";
import { Button } from "#components/ui/button";
import { Card, CardContent, CardDescription, CardFooter, CardHeader, CardTitle } from "#components/ui/card";
import { Spinner } from "#components/ui/spinner";
import { pathInputRef } from "../../app/focusTargets.js";
import { loadInitialSnapshot } from "../../app/startup/startup.js";
import { useStartupError } from "../../state/appUiStore.js";
import { useRendererSnapshotReady } from "../../state/rendererSnapshotStore.js";
import { BootLoadingScreen } from "./BootLoadingScreen.js";

/**
 * Shows the boot screen until the first snapshot has loaded, then `children`.
 * A failed startup is retried from here. When a retry is what brought the app
 * up, focus moves into it, because the Retry button that held focus is gone.
 */
export function BootGate({ children }: { children: ReactNode }): ReactNode {
	const ready = useRendererSnapshotReady();
	const [isRetrying, setIsRetrying] = useState(false);
	const retryInFlightRef = useRef(false);
	const recoveryFocusPendingRef = useRef(false);

	useEffect(() => {
		if (!ready || !recoveryFocusPendingRef.current) {
			return;
		}
		recoveryFocusPendingRef.current = false;
		// The first-run shell has no path input and no focus target of its own, so
		// its "New connection" button is found by label.
		const target = pathInputRef.current ?? document.querySelector<HTMLButtonElement>('[aria-label="New connection"]');
		target?.focus();
	}, [ready]);

	if (ready) {
		return children;
	}

	function retryStartup(): void {
		recoveryFocusPendingRef.current = true;
		if (retryInFlightRef.current) {
			return;
		}
		retryInFlightRef.current = true;
		setIsRetrying(true);
		void loadInitialSnapshot().finally(() => {
			retryInFlightRef.current = false;
			setIsRetrying(false);
		});
	}

	return <BootScreen isRetrying={isRetrying} onRetry={retryStartup} />;
}

interface BootScreenProps {
	isRetrying: boolean;
	onRetry: () => void;
}

export function BootScreen({ isRetrying, onRetry }: BootScreenProps): ReactElement {
	const startupError = useStartupError();
	const startupHeadingRef = useRef<HTMLHeadingElement>(null);
	const retryButtonRef = useRef<HTMLButtonElement>(null);

	useEffect(() => {
		if (!startupError) {
			return;
		}
		(isRetrying ? startupHeadingRef : retryButtonRef).current?.focus();
	}, [isRetrying, startupError]);

	if (!startupError) {
		return <BootLoadingScreen />;
	}

	return (
		<main className="boot p-6">
			<Card className="w-full max-w-[30rem]">
				<CardHeader>
					<CardTitle>
						<h1 ref={startupHeadingRef} tabIndex={-1}>
							Bucky couldn&apos;t start
						</h1>
					</CardTitle>
					<CardDescription>Your saved workspace could not be loaded.</CardDescription>
				</CardHeader>
				<CardContent>
					<Alert variant="destructive">
						<AlertTriangle />
						<AlertTitle>Startup details</AlertTitle>
						<AlertDescription className="break-words">{startupError}</AlertDescription>
					</Alert>
				</CardContent>
				<CardFooter className="justify-end">
					<Button
						ref={retryButtonRef}
						aria-busy={isRetrying}
						className="w-full sm:w-auto"
						disabled={isRetrying}
						type="button"
						onClick={onRetry}
					>
						{isRetrying ? (
							<Spinner aria-hidden="true" data-icon="inline-start" />
						) : (
							<RotateCcw data-icon="inline-start" />
						)}
						<span aria-live="polite">{isRetrying ? "Retrying…" : "Retry startup"}</span>
					</Button>
				</CardFooter>
			</Card>
		</main>
	);
}
