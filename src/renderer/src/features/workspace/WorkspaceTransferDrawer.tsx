import { useEffect, useLayoutEffect, useMemo, useRef, type ReactElement } from "react";
import { useRendererConnections, useRendererTransferDrawerOpen } from "../../state/rendererSnapshotStore.js";
import { useTransferReports, useTransfers } from "../../state/transferActivityStore.js";
import { TransferActivityAnnouncer } from "../transfers/drawer/TransferActivityAnnouncer.js";
import { TRANSFER_DRAWER_REGION_ID, TransferDrawer } from "../transfers/drawer/TransferDrawer.js";

export function WorkspaceTransferDrawer(): ReactElement | null {
	const open = useRendererTransferDrawerOpen();
	const connections = useRendererConnections();
	const transfers = useTransfers();
	const reports = useTransferReports();
	const focusWasInDrawerRef = useRef(false);
	const previousOpenRef = useRef(open);
	const connectionDisplayNames = useMemo(
		() => new Map(connections.map((connection) => [connection.id, connection.displayName])),
		[connections],
	);

	useLayoutEffect(() => {
		const wasOpen = previousOpenRef.current;
		previousOpenRef.current = open;
		if (wasOpen && !open && focusWasInDrawerRef.current) {
			document.querySelector<HTMLElement>("[data-workspace-activity-control]")?.focus();
		}
		if (!open) {
			focusWasInDrawerRef.current = false;
		}
	}, [open]);

	useEffect(() => {
		if (!open) {
			return;
		}
		const updateFocusLocation = (): void => {
			focusWasInDrawerRef.current = Boolean(
				document.getElementById(TRANSFER_DRAWER_REGION_ID)?.contains(document.activeElement),
			);
		};
		updateFocusLocation();
		document.addEventListener("focusin", updateFocusLocation);
		return () => document.removeEventListener("focusin", updateFocusLocation);
	}, [open]);

	return (
		<>
			<TransferActivityAnnouncer reports={reports} transfers={transfers} />
			<TransferDrawer
				connectionDisplayNames={connectionDisplayNames}
				open={open}
				transfers={transfers}
				reports={reports}
			/>
		</>
	);
}
