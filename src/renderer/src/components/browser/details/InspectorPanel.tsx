import type { ReactElement } from "react";
import { ScrollArea } from "#components/ui/scroll-area";
import type { ConnectionId, ObjectRow } from "../../../../../shared/types.js";
import { useInspectorDetails } from "../../../state/objectDetailsStore.js";
import { useObjectDetailsRequest } from "../../../state/requestLifecycleStore.js";
import { Inspector } from "./Inspector.js";

interface InspectorPanelProps {
	bucket?: string;
	connectionId?: ConnectionId;
	selectedRows: ObjectRow[];
}

// This is a persistent inline workspace region, not an overlay, so Sheet would change the
// interaction model. Its contents are composed from stock shadcn primitives.
export function InspectorPanel({ bucket, connectionId, selectedRows }: InspectorPanelProps): ReactElement {
	const details = useInspectorDetails();
	const request = useObjectDetailsRequest();

	return (
		<aside aria-label="Inspector" className="inspector bg-muted/50" data-object-shortcut-scope>
			<ScrollArea className="inspector-scroll-area">
				<Inspector
					bucket={bucket}
					connectionId={connectionId}
					details={details}
					request={request}
					selectedRows={selectedRows}
				/>
			</ScrollArea>
		</aside>
	);
}
