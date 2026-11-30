import {
	getDownloadAttempt,
	setDownloadAttempt,
	type DownloadAttemptPhase,
	type DownloadAttemptState,
} from "../../../state/requestLifecycleStore.js";

// Never reset: ids stay unique across app sessions, so an attempt that settles
// after its session ended cannot finish or advance the next session's attempt.
let nextDownloadAttemptId = 1;

export const DOWNLOAD_START_BUTTON_ID = "download-start";
export const DESTINATION_PICKER_BUTTON_IDS: Record<"directory" | "file", string> = {
	directory: "download-browse-directory",
	file: "download-save-as-file",
};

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

// The dialog disables its buttons for the length of an attempt, and a disabled
// button cannot keep focus, so the one that started the attempt is focused
// again once React has re-enabled it; the timeout runs after that render.
export function restoreDownloadAttemptFocus(elementId: string): void {
	globalThis.setTimeout(() => {
		globalThis.document?.getElementById(elementId)?.focus({ preventScroll: true });
	}, 0);
}
