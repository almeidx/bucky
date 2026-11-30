import type { AppState } from "../../../../shared/types.js";
import { buckyApi } from "../../app/buckyApi.js";
import { objectTableRef } from "../../app/focusTargets.js";
import { userActionErrorMessage } from "../../app/state/appErrorState.js";
import { onAppSessionReset } from "../../state/appSession.js";
import { setObjectPage } from "../../state/objectPageStore.js";
import { applyLayoutState, getRendererLayout } from "../../state/rendererSnapshotStore.js";
import {
	rememberDiagnosticsReturnFocus,
	restoreDiagnosticsReturnFocus,
} from "../diagnostics/diagnosticsFocusTarget.js";

let diagnosticsPending = false;

onAppSessionReset(() => {
	diagnosticsPending = false;
});

export async function setInspectorOpen(inspectorOpen: boolean): Promise<void> {
	const layout = getRendererLayout();
	if (!layout || layout.inspectorOpen === inspectorOpen) {
		return;
	}
	const restoreFocus = inspectorOpen ? undefined : captureInspectorFocusHandoff();
	if (await persistLayout({ ...layout, inspectorOpen }, "Inspector layout update failed")) {
		restoreFocus?.();
	}
}

export async function toggleInspector(): Promise<void> {
	const layout = getRendererLayout();
	if (layout) {
		await setInspectorOpen(!layout.inspectorOpen);
	}
}

export async function toggleTransferDrawer(): Promise<void> {
	const layout = getRendererLayout();
	if (layout) {
		await persistLayout(
			{ ...layout, transferDrawerOpen: !layout.transferDrawerOpen },
			"Transfer drawer layout update failed",
		);
	}
}

/**
 * Opens or closes the diagnostics panel; a request made while another is being
 * saved is ignored. Resolves to the failure status when saving failed.
 */
export async function setDiagnosticsOpen(diagnosticsOpen: boolean): Promise<string | undefined> {
	const layout = getRendererLayout();
	if (!layout || layout.diagnosticsOpen === diagnosticsOpen || diagnosticsPending) {
		return undefined;
	}
	diagnosticsPending = true;
	if (diagnosticsOpen) {
		rememberDiagnosticsReturnFocus();
	}
	try {
		applyLayoutState(await buckyApi().setLayout({ ...layout, diagnosticsOpen }));
		return undefined;
	} catch (error) {
		const status = `${diagnosticsOpen ? "Open" : "Close"} diagnostics failed: ${userActionErrorMessage(error)}`;
		setObjectPage((current) => ({ ...current, status }));
		if (diagnosticsOpen) {
			restoreDiagnosticsReturnFocus();
		}
		return status;
	} finally {
		diagnosticsPending = false;
	}
}

async function persistLayout(nextLayout: AppState["layout"], failureLabel: string): Promise<boolean> {
	try {
		applyLayoutState(await buckyApi().setLayout(nextLayout));
		return true;
	} catch (error) {
		setObjectPage((current) => ({
			...current,
			status: `${failureLabel}: ${userActionErrorMessage(error)}`,
		}));
		return false;
	}
}

// Closing the inspector removes the element that holds focus. The returned
// function moves focus to the object grid once the inspector is gone, unless
// the user has moved it to another surface in the meantime.
function captureInspectorFocusHandoff(): (() => void) | undefined {
	if (!document.activeElement?.closest("aside.inspector")) {
		return undefined;
	}
	return () => {
		const currentFocus = document.activeElement;
		if (currentFocus && currentFocus !== document.body && !currentFocus.closest("aside.inspector")) {
			return;
		}
		objectTableRef.current?.querySelector<HTMLElement>("[role='grid']")?.focus({ preventScroll: true });
	};
}
