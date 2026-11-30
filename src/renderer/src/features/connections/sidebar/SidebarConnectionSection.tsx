import type { ReactElement } from "react";
import type { ConnectionMetadata } from "../../../../../shared/types.js";
import { Badge } from "../../../components/ui/badge.js";
import { SidebarGroup, SidebarGroupContent, SidebarGroupLabel } from "../../../components/ui/sidebar.js";
import { SidebarConnectionList } from "./SidebarConnectionList.js";
import { buildSidebarConnectionSectionModel } from "./sidebarConnectionSectionModel.js";

interface SidebarConnectionSectionProps {
	activeConnection?: ConnectionMetadata;
	connections: readonly ConnectionMetadata[];
	switchingConnectionId?: ConnectionMetadata["id"];
	testingConnectionId?: ConnectionMetadata["id"];
}

export function SidebarConnectionSection({
	activeConnection,
	connections,
	switchingConnectionId,
	testingConnectionId,
}: SidebarConnectionSectionProps): ReactElement {
	const model = buildSidebarConnectionSectionModel({
		activeConnection,
		connections,
		switchingConnectionId,
		testingConnectionId,
	});

	return (
		<SidebarGroup>
			<SidebarGroupLabel className="gap-2">
				<span>Connections</span>
				<Badge aria-label={`Connection count: ${model.countLabel}`} variant="secondary">
					{model.countLabel}
				</Badge>
			</SidebarGroupLabel>
			<SidebarGroupContent>
				<SidebarConnectionList rows={model.rows} activeConnection={activeConnection} />
			</SidebarGroupContent>
		</SidebarGroup>
	);
}
