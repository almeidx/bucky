import {
	getDownloadAttempt,
	setDownloadAttempt,
	type DownloadAttemptPhase,
	type DownloadAttemptState,
} from "../../state/requestLifecycleStore.js";

// Never reset: ids stay unique across app sessions, so an attempt that settles
// after its session ended cannot finish or advance the next session's attempt.
let nextDownloadAttemptId = 1;

export const DOWNLOAD_START_BUTTON_ID = "download-start";

export function beginDownloadAttempt(phase: DownloadAttemptPhase): DownloadAttemptState | undefined {
	if (getDownloadAttempt()) {
		return undefined;
	}
	const attempt = { phase, requestId: nextDownloadAttemptId++ };
	setDownloadAttempt(attempt);
	return attempt;
}

export function advanceDownloadAttempt(attempt: DownloadAttemptState, phase: DownloadAttemptPhase): void {
	setDownloadAttempt((current) => (current?.requestId === attempt.requestId ? { ...current, phase } : current));
}

export function finishDownloadAttempt(attempt: DownloadAttemptState): void {
	setDownloadAttempt((current) => (current?.requestId === attempt.requestId ? undefined : current));
}

export function downloadAttemptStatus(phase: DownloadAttemptPhase): string {
	switch (phase) {
		case "checking-target":
			return "Checking download location.";
		case "choosing-directory":
			return "Choosing download folder.";
		case "choosing-file":
			return "Choosing download file.";
		case "saving-preferences":
			return "Saving download preferences.";
		case "starting":
			return "Starting download.";
	}
}

export function restoreDownloadAttemptFocus(elementId: string): void {
	globalThis.setTimeout(() => {
		globalThis.document?.getElementById(elementId)?.focus({ preventScroll: true });
	}, 0);
}
