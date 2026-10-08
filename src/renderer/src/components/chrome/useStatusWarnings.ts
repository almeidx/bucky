import { useRendererActiveConnection, useRendererCapabilityWarnings } from "../../state/rendererSnapshotStore.js";
import { useDismissedWarningKeys } from "../../state/transferActivityStore.js";
import { buildStatusWarningModel } from "./statusWarningModel.js";
import type { StatusWarning } from "./StatusWarningStack.js";

export function useStatusWarnings(): StatusWarning[] {
	const activeConnection = useRendererActiveConnection();
	const capabilityWarnings = useRendererCapabilityWarnings();
	const dismissedWarningKeys = useDismissedWarningKeys();
	return buildStatusWarningModel({ activeConnection, capabilityWarnings, dismissedWarningKeys });
}
